import { createHash, randomBytes } from "crypto";
import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { requireUser, type UserAuthResult } from "@/lib/server-auth";
import {
  DOCUMENT_LINK_DAYS,
  DOCUMENT_LINK_EXPIRED,
  memberCanSeeDocument,
} from "@/lib/documents";
import {
  convertHeicIfNeeded,
  readUploadFile,
} from "@/lib/service-log-server";
import { isTestMode } from "@/lib/test-mode";
import type { HomeDocument, SharedAccessMember } from "@/lib/types";

export const HOME_DOCUMENTS_BUCKET = "home-documents";
export const SIGNED_URL_SECONDS = 15 * 60;

const PRIVATE_ERROR = "Documents are private to the household.";

export type DocumentAuthSuccess = Extract<UserAuthResult, { ok: true }>;
export type DocumentAuthFailure = { ok: false; status: 401 | 403; error: string };
export type DocumentAuthResult = DocumentAuthSuccess | DocumentAuthFailure;

export type DocumentLinkRow = {
  id: string;
  document_id: string;
  home_id: string;
  created_by: string | null;
  sent_to: string | null;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
};

export async function requireDocumentHousehold(request: Request): Promise<DocumentAuthResult> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth;
  if (auth.profile.role === "agent" || auth.profile.role === "lender") {
    return { ok: false, status: 403, error: PRIVATE_ERROR };
  }
  return auth;
}

export function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export function hashDocumentToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createDocumentToken(): string {
  return randomBytes(32).toString("base64url");
}

export function documentSharePath(token: string): string {
  return `/shared-doc/${encodeURIComponent(token)}`;
}

export function documentApiSharePath(token: string): string {
  return `/api/documents/shared/${encodeURIComponent(token)}`;
}

export async function assertHomeDocumentAccess(auth: DocumentAuthSuccess, homeId: string): Promise<boolean> {
  const { data, error } = await auth.supabase.rpc("can_access_home_documents", { target_home_id: homeId });
  if (!error && data === true) return true;

  const fallback = await auth.supabase.rpc("can_access_home_service_data", { target_home_id: homeId });
  if (!fallback.error && fallback.data === true) return true;

  const { data: owned } = await auth.supabase.from("homes").select("id, owner_id, agent_id").eq("id", homeId).maybeSingle();
  if (owned?.owner_id === auth.user.id) return true;
  if (owned?.agent_id === auth.user.id) return false;

  const { data: membership } = await auth.supabase
    .from("household_memberships")
    .select("id")
    .eq("home_id", homeId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (membership) return true;

  if (auth.profile.email) {
    const { data: shared } = await auth.supabase
      .from("shared_access_members")
      .select("id, status, access_expires, email")
      .eq("home_id", homeId)
      .eq("status", "joined");
    const email = auth.profile.email.toLowerCase();
    const match = (shared ?? []).find((row) => String(row.email ?? "").toLowerCase() === email);
    if (match && (!match.access_expires || match.access_expires >= new Date().toISOString().slice(0, 10))) {
      return true;
    }
  }

  return false;
}

export async function loadSharedMemberForHome(
  auth: DocumentAuthSuccess,
  homeId: string,
): Promise<SharedAccessMember | null> {
  const { data: owned } = await auth.supabase.from("homes").select("id, owner_id").eq("id", homeId).maybeSingle();
  if (owned?.owner_id === auth.user.id) return null;
  if (!auth.profile.email) return null;

  const { data } = await auth.supabase
    .from("shared_access_members")
    .select("*")
    .eq("home_id", homeId)
    .eq("status", "joined");
  const email = auth.profile.email.toLowerCase();
  const match = ((data ?? []) as SharedAccessMember[]).find((row) => String(row.email ?? "").toLowerCase() === email);
  if (!match) return null;
  if (match.access_expires && match.access_expires < new Date().toISOString().slice(0, 10)) return null;
  return match;
}

export function filterDocumentsForMember(documents: HomeDocument[], member: SharedAccessMember | null): HomeDocument[] {
  if (!member) return documents;
  return documents.filter((doc) => memberCanSeeDocument(member, doc));
}

export async function signedDocumentUrl(path: string, auth?: DocumentAuthSuccess): Promise<string | null> {
  if (auth) {
    const { data, error } = await auth.supabase.storage.from(HOME_DOCUMENTS_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
    if (!error && data?.signedUrl) return data.signedUrl;
  }
  const service = createServiceSupabase();
  if (!service) return null;
  const fallback = await service.storage.from(HOME_DOCUMENTS_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  return fallback.data?.signedUrl ?? null;
}

export async function withDocumentUrls(auth: DocumentAuthSuccess, documents: HomeDocument[]): Promise<HomeDocument[]> {
  const result: HomeDocument[] = [];
  for (const doc of documents) {
    const signed = doc.storage_path ? await signedDocumentUrl(doc.storage_path, auth) : null;
    result.push({
      ...doc,
      signed_url: signed,
    });
  }
  return result;
}

export async function loadHomeDocuments(auth: DocumentAuthSuccess, homeId: string): Promise<HomeDocument[]> {
  const { data, error } = await auth.supabase
    .from("home_documents")
    .select("*")
    .eq("home_id", homeId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const member = await loadSharedMemberForHome(auth, homeId);
  const visible = filterDocumentsForMember((data ?? []) as HomeDocument[], member);
  return withDocumentUrls(auth, visible);
}

export async function loadDocumentForUser(auth: DocumentAuthSuccess, id: string): Promise<HomeDocument | null> {
  const { data, error } = await auth.supabase.from("home_documents").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  const doc = data as HomeDocument;
  const allowed = await assertHomeDocumentAccess(auth, doc.home_id);
  if (!allowed) return null;
  const member = await loadSharedMemberForHome(auth, doc.home_id);
  if (!memberCanSeeDocument(member, doc)) return null;
  const [withUrl] = await withDocumentUrls(auth, [doc]);
  return withUrl;
}

export async function revokeDocumentLinks(documentId: string, auth?: DocumentAuthSuccess): Promise<void> {
  const now = new Date().toISOString();
  if (auth) {
    await auth.supabase.from("document_links").update({ revoked_at: now }).eq("document_id", documentId).is("revoked_at", null);
  }
  const service = createServiceSupabase();
  if (service) {
    await service.from("document_links").update({ revoked_at: now }).eq("document_id", documentId).is("revoked_at", null);
  }
}

export async function deleteStoragePath(path: string | null | undefined, auth?: DocumentAuthSuccess): Promise<void> {
  if (!path) return;
  if (auth) {
    const { error } = await auth.supabase.storage.from(HOME_DOCUMENTS_BUCKET).remove([path]);
    if (!error) return;
  }
  const service = createServiceSupabase();
  if (service) await service.storage.from(HOME_DOCUMENTS_BUCKET).remove([path]);
}

export async function storeDocumentFile(
  auth: DocumentAuthSuccess,
  homeId: string,
  documentId: string,
  file: File,
): Promise<{ storagePath: string; fileName: string; mime: string; size: number } | { error: string }> {
  const uploaded = await readUploadFile(file);
  if (uploaded.error) return { error: uploaded.error };

  let converted;
  try {
    converted = await convertHeicIfNeeded(file, uploaded.bytes);
  } catch (error) {
    return { error: error instanceof Error ? error.message : `${file.name} could not be converted from HEIC. Try a JPEG or PNG instead.` };
  }

  const storagePath = `${homeId}/${documentId}/${crypto.randomUUID()}.${converted.ext || "bin"}`;
  const { error: uploadError } = await auth.supabase.storage.from(HOME_DOCUMENTS_BUCKET).upload(storagePath, converted.bytes, {
    contentType: converted.mime,
    upsert: false,
  });
  if (uploadError) {
    const service = createServiceSupabase();
    if (!service) return { error: `${file.name} could not be uploaded.` };
    const retry = await service.storage.from(HOME_DOCUMENTS_BUCKET).upload(storagePath, converted.bytes, {
      contentType: converted.mime,
      upsert: false,
    });
    if (retry.error) return { error: `${file.name} could not be uploaded.` };
  }

  return {
    storagePath,
    fileName: converted.fileName,
    mime: converted.mime,
    size: converted.bytes.length,
  };
}

export function formatSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1).replace(/\.0$/, "")} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function resolveSharedDocument(token: string): Promise<
  | { ok: true; document: HomeDocument; signedUrl: string | null }
  | { ok: false; status: 404 | 410; error: string }
> {
  const raw = token.trim();
  if (!raw) return { ok: false, status: 404, error: DOCUMENT_LINK_EXPIRED };

  const service = createServiceSupabase();
  if (!service) return { ok: false, status: 404, error: DOCUMENT_LINK_EXPIRED };

  const tokenHash = hashDocumentToken(raw);
  const { data: link } = await service.from("document_links").select("*").eq("token_hash", tokenHash).maybeSingle();
  if (!link) return { ok: false, status: 404, error: DOCUMENT_LINK_EXPIRED };

  const row = link as DocumentLinkRow;
  const expired = new Date(row.expires_at).getTime() <= Date.now();
  if (row.revoked_at || expired) {
    return { ok: false, status: 410, error: DOCUMENT_LINK_EXPIRED };
  }

  const { data: document } = await service.from("home_documents").select("*").eq("id", row.document_id).maybeSingle();
  if (!document) return { ok: false, status: 410, error: DOCUMENT_LINK_EXPIRED };

  const doc = document as HomeDocument;
  const signedUrl = doc.storage_path ? await signedDocumentUrl(doc.storage_path) : null;
  return { ok: true, document: { ...doc, signed_url: signedUrl }, signedUrl };
}

export function queueDocumentEmailNotice(input: {
  to: string;
  documentName: string;
  url: string;
  message?: string | null;
}): { sent: boolean; queued: boolean; test_mode: boolean } {
  // Test mode stays on unless explicitly disabled. Never send real homeowner email.
  if (isTestMode()) {
    return { sent: false, queued: true, test_mode: true };
  }
  // No outbound mailer is configured. Keep the private link and do not attach the file.
  void input;
  return { sent: false, queued: true, test_mode: false };
}

export function linkExpiryIso(): string {
  return new Date(Date.now() + DOCUMENT_LINK_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

export { PRIVATE_ERROR, DOCUMENT_LINK_EXPIRED };
