import { canCallHomeownerApi } from "@/lib/agent-api";
import { isDemoSession, mutateDemo, newDemoId, readDemoState } from "@/lib/demo-store";
import {
  DOCUMENT_LINK_DAYS,
  categoryForDocumentName,
  isAllowedDocumentFile,
} from "@/lib/documents";
import { getLiveAppUrl } from "@/lib/app-url";
import type { DemoDocumentLink, HomeDocument } from "@/lib/types";

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function sizeLabel(file: File): string {
  if (file.size >= 1024 * 1024) {
    const mb = file.size / (1024 * 1024);
    return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1).replace(/\.0$/, "")} MB`;
  }
  return `${Math.max(1, Math.round(file.size / 1024))} KB`;
}

async function parseError(response: Response, fallback: string): Promise<string> {
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  return payload.error || fallback;
}

export async function fetchHomeDocuments(homeId: string): Promise<HomeDocument[] | null> {
  if (!canCallHomeownerApi()) return null;
  const response = await fetch(`/api/homeowner/documents?home_id=${encodeURIComponent(homeId)}`, { credentials: "include" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(payload.documents)) return null;
  return payload.documents as HomeDocument[];
}

export async function uploadHomeDocuments(input: {
  homeId: string;
  files: File[];
  name?: string;
}): Promise<HomeDocument[]> {
  for (const file of input.files) {
    const problem = isAllowedDocumentFile(file);
    if (problem) throw new Error(problem);
  }

  if (isDemoSession() || !canCallHomeownerApi()) {
    const uploaded: HomeDocument[] = [];
    for (const file of input.files) {
      const now = new Date().toISOString();
      const useSlot = Boolean(input.name) && uploaded.length === 0;
      const name = useSlot ? input.name! : file.name.replace(/\.[^.]+$/, "");
      if (useSlot) {
        const existing = readDemoState()?.documents.find((doc) => doc.home_id === input.homeId && doc.name === input.name);
        if (existing) {
          const replaced = await replaceHomeDocument(existing.id, file);
          if (replaced) uploaded.push({ ...replaced, name: input.name! });
          continue;
        }
      }
      const doc: HomeDocument = {
        id: newDemoId(),
        home_id: input.homeId,
        name: name || "Document",
        category: categoryForDocumentName(input.name || name),
        file_name: file.name,
        file_size: sizeLabel(file),
        mime_type: file.type || "application/octet-stream",
        size_bytes: file.size,
        uploaded_at: now,
        updated_at: now,
        notes: "Just uploaded",
        created_at: now,
        file_data: await readFileAsDataUrl(file),
      };
      uploaded.push(doc);
    }
    if (isDemoSession()) {
      mutateDemo((state) => {
        const ids = new Set(uploaded.map((doc) => doc.id));
        const rest = (state.documents ?? []).filter((doc) => !ids.has(doc.id));
        return { ...state, documents: [...uploaded, ...rest] };
      });
    }
    return uploaded;
  }

  const form = new FormData();
  form.set("home_id", input.homeId);
  if (input.name) form.set("name", input.name);
  for (const file of input.files) form.append("files", file);
  const response = await fetch("/api/homeowner/documents", { method: "POST", body: form, credentials: "include" });
  if (!response.ok) throw new Error(await parseError(response, "Unable to upload the document."));
  const payload = (await response.json()) as { uploaded?: HomeDocument[]; documents?: HomeDocument[] };
  return payload.uploaded ?? payload.documents ?? [];
}

export async function renameHomeDocument(id: string, name: string): Promise<HomeDocument | null> {
  if (isDemoSession() || !canCallHomeownerApi()) {
    let updated: HomeDocument | null = null;
    if (isDemoSession()) {
      mutateDemo((state) => ({
        ...state,
        documents: (state.documents ?? []).map((doc) => {
          if (doc.id !== id) return doc;
          updated = { ...doc, name, category: categoryForDocumentName(name), updated_at: new Date().toISOString() };
          return updated;
        }),
      }));
    }
    return updated;
  }
  const response = await fetch(`/api/homeowner/documents/${encodeURIComponent(id)}`, {
    method: "PATCH",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(await parseError(response, "Unable to rename the document."));
  const payload = (await response.json()) as { document?: HomeDocument };
  return payload.document ?? null;
}

export async function replaceHomeDocument(id: string, file: File): Promise<HomeDocument | null> {
  const problem = isAllowedDocumentFile(file);
  if (problem) throw new Error(problem);

  if (isDemoSession() || !canCallHomeownerApi()) {
    let updated: HomeDocument | null = null;
    const dataUrl = await readFileAsDataUrl(file);
    if (isDemoSession()) {
      const now = new Date().toISOString();
      mutateDemo((state) => ({
        ...state,
        documents: (state.documents ?? []).map((doc) => {
          if (doc.id !== id) return doc;
          updated = {
            ...doc,
            file_name: file.name,
            file_size: sizeLabel(file),
            mime_type: file.type || "application/octet-stream",
            size_bytes: file.size,
            file_data: dataUrl,
            uploaded_at: now,
            updated_at: now,
            notes: "Just uploaded",
          };
          return updated;
        }),
        documentLinks: (state.documentLinks ?? []).map((link) =>
          link.document_id === id && !link.revoked_at ? { ...link, revoked_at: now } : link,
        ),
      }));
    }
    return updated;
  }

  const form = new FormData();
  form.set("file", file);
  const response = await fetch(`/api/homeowner/documents/${encodeURIComponent(id)}`, {
    method: "PATCH",
    credentials: "include",
    body: form,
  });
  if (!response.ok) throw new Error(await parseError(response, `${file.name} could not be saved.`));
  const payload = (await response.json()) as { document?: HomeDocument };
  return payload.document ?? null;
}

export async function deleteHomeDocument(id: string): Promise<void> {
  if (isDemoSession() || !canCallHomeownerApi()) {
    if (isDemoSession()) {
      const now = new Date().toISOString();
      mutateDemo((state) => ({
        ...state,
        documents: (state.documents ?? []).filter((doc) => doc.id !== id),
        documentLinks: (state.documentLinks ?? []).map((link) =>
          link.document_id === id && !link.revoked_at ? { ...link, revoked_at: now } : link,
        ),
      }));
    }
    return;
  }
  const response = await fetch(`/api/homeowner/documents/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!response.ok) throw new Error(await parseError(response, "Unable to delete the document."));
}

export async function createHomeDocumentLink(input: {
  documentId: string;
  channel?: "link" | "email" | "agent" | "lender" | "copy" | "more";
  to?: string;
  message?: string;
}): Promise<{ url: string; expires_at: string; test_mode: boolean }> {
  if (isDemoSession() || !canCallHomeownerApi()) {
    const demo = readDemoState();
    const doc = demo?.documents.find((item) => item.id === input.documentId);
    if (!doc) throw new Error("Document not found.");
    const token = `demo-${newDemoId()}`;
    const now = new Date();
    const expires = new Date(now.getTime() + DOCUMENT_LINK_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const link: DemoDocumentLink = {
      id: newDemoId(),
      document_id: doc.id,
      home_id: doc.home_id,
      token,
      sent_to: input.to ?? null,
      expires_at: expires,
      revoked_at: null,
      created_at: now.toISOString(),
    };
    mutateDemo((state) => ({ ...state, documentLinks: [link, ...(state.documentLinks ?? [])] }));
    return { url: `${getLiveAppUrl()}/shared-doc/${encodeURIComponent(token)}`, expires_at: expires, test_mode: true };
  }

  const response = await fetch(`/api/homeowner/documents/${encodeURIComponent(input.documentId)}/links`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      channel: input.channel ?? "link",
      to: input.to,
      message: input.message,
    }),
  });
  if (!response.ok) throw new Error(await parseError(response, "Unable to create a private link."));
  const payload = (await response.json()) as { url?: string; expires_at?: string; email?: { test_mode?: boolean } };
  if (!payload.url) throw new Error("Unable to create a private link.");
  return { url: payload.url, expires_at: payload.expires_at || "", test_mode: payload.email?.test_mode !== false };
}

export function downloadHomeDocument(doc: HomeDocument) {
  const href = doc.signed_url || doc.file_data;
  const link = document.createElement("a");
  if (href) {
    link.href = href;
  } else {
    const blob = new Blob([`${doc.name}\n${doc.notes ?? ""}`], { type: "text/plain" });
    link.href = URL.createObjectURL(blob);
  }
  link.download = doc.file_name || `${doc.name}.pdf`;
  link.target = "_blank";
  link.rel = "noopener";
  link.click();
}
