import { NextResponse } from "next/server";
import convert from "heic-convert";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { requireUser, type UserAuthResult } from "@/lib/server-auth";
import {
  SERVICE_FILE_MAX_BYTES,
  SERVICE_FILE_MAX_COUNT,
  fileExtension,
  isAllowedServiceFile,
  kindToType,
  parseCostInput,
} from "@/lib/service-log";
import type { ServiceEntryType, ServiceFile, ServiceLog } from "@/lib/types";

export const SERVICE_FILES_BUCKET = "service-files";
export const SIGNED_URL_SECONDS = 15 * 60;

const PRIVATE_ERROR = "Service logs are private to the household.";

export type ServiceAuthSuccess = Extract<UserAuthResult, { ok: true }>;
export type ServiceAuthFailure = { ok: false; status: 401 | 403; error: string };
export type ServiceAuthResult = ServiceAuthSuccess | ServiceAuthFailure;

type EntryRow = {
  id: string;
  home_id: string;
  system_key: string | null;
  custom_appliance_id: string | null;
  title: string;
  service_date: string;
  cost_cents: number | null;
  provider: string | null;
  notes: string | null;
  type: ServiceEntryType;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type FileRow = {
  id: string;
  entry_id: string;
  home_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number;
  created_at: string;
};

export async function requireServiceHousehold(request: Request): Promise<ServiceAuthResult> {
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

export async function assertHomeServiceAccess(auth: ServiceAuthSuccess, homeId: string): Promise<boolean> {
  const { data, error } = await auth.supabase.rpc("can_access_home_service_data", { target_home_id: homeId });
  if (!error && data === true) return true;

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

export async function accessibleHomeIds(auth: ServiceAuthSuccess): Promise<string[]> {
  const ids = new Set<string>();
  const { data: owned } = await auth.supabase.from("homes").select("id").eq("owner_id", auth.user.id);
  for (const row of owned ?? []) ids.add(row.id as string);

  const { data: memberships } = await auth.supabase.from("household_memberships").select("home_id").eq("user_id", auth.user.id);
  for (const row of memberships ?? []) ids.add(row.home_id as string);

  if (auth.profile.email) {
    const { data: shared } = await auth.supabase
      .from("shared_access_members")
      .select("home_id, status, access_expires, email")
      .eq("status", "joined");
    const email = auth.profile.email.toLowerCase();
    for (const row of shared ?? []) {
      if (String(row.email ?? "").toLowerCase() !== email) continue;
      if (row.access_expires && row.access_expires < new Date().toISOString().slice(0, 10)) continue;
      ids.add(row.home_id as string);
    }
  }

  return [...ids];
}

async function signedUrlFor(path: string, auth: ServiceAuthSuccess): Promise<string | null> {
  const { data, error } = await auth.supabase.storage.from(SERVICE_FILES_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (!error && data?.signedUrl) return data.signedUrl;
  const service = createServiceSupabase();
  if (!service) return null;
  const fallback = await service.storage.from(SERVICE_FILES_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  return fallback.data?.signedUrl ?? null;
}

export async function withSignedFiles(auth: ServiceAuthSuccess, files: FileRow[]): Promise<ServiceFile[]> {
  const result: ServiceFile[] = [];
  for (const file of files) {
    result.push({
      ...file,
      signed_url: await signedUrlFor(file.storage_path, auth),
    });
  }
  return result;
}

export function mapEntry(row: EntryRow, files: ServiceFile[], systemId?: string | null): ServiceLog {
  const kind =
    row.type === "pro" ? "Pro service" : row.type === "repair" ? "Repair" : row.type === "inspection" ? "Inspection" : "DIY";
  return {
    id: row.id,
    home_id: row.home_id,
    system_id: systemId ?? row.custom_appliance_id ?? row.system_key ?? "",
    system_key: row.system_key,
    custom_appliance_id: row.custom_appliance_id,
    title: row.title,
    notes: row.notes,
    service_date: row.service_date,
    cost: row.cost_cents == null ? null : row.cost_cents / 100,
    cost_cents: row.cost_cents,
    provider: row.provider,
    kind,
    type: row.type,
    files,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function loadEntriesForHomes(auth: ServiceAuthSuccess, homeIds: string[]): Promise<ServiceLog[]> {
  if (!homeIds.length) return [];
  const { data: entries, error } = await auth.supabase
    .from("service_entries")
    .select("*")
    .in("home_id", homeIds)
    .order("service_date", { ascending: false });
  if (error) throw new Error(error.message);

  const rows = (entries ?? []) as EntryRow[];
  const entryIds = rows.map((row) => row.id);
  let files: FileRow[] = [];
  if (entryIds.length) {
    const fileResult = await auth.supabase.from("service_files").select("*").in("entry_id", entryIds);
    if (fileResult.error) throw new Error(fileResult.error.message);
    files = (fileResult.data ?? []) as FileRow[];
  }

  const { data: systems } = await auth.supabase.from("home_systems").select("id, home_id, system_key").in("home_id", homeIds);
  const systemByKey = new Map((systems ?? []).map((row) => [`${row.home_id}:${row.system_key}`, row.id as string]));

  const signed = await withSignedFiles(auth, files);
  const filesByEntry = new Map<string, ServiceFile[]>();
  for (const file of signed) {
    const list = filesByEntry.get(file.entry_id) ?? [];
    list.push(file);
    filesByEntry.set(file.entry_id, list);
  }

  return rows.map((row) => {
    const systemId = row.custom_appliance_id
      ? row.custom_appliance_id
      : row.system_key
        ? systemByKey.get(`${row.home_id}:${row.system_key}`) ?? row.system_key
        : "";
    return mapEntry(row, filesByEntry.get(row.id) ?? [], systemId);
  });
}

export function parseEntryInput(body: Record<string, unknown>, partial = false) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const serviceDate = typeof body.service_date === "string" ? body.service_date.trim() : typeof body.serviceDate === "string" ? body.serviceDate.trim() : "";
  if (!partial || body.title !== undefined) {
    if (!title) return { ok: false as const, error: "Add what was done." };
  }
  if (!partial || body.service_date !== undefined || body.serviceDate !== undefined) {
    if (!serviceDate) return { ok: false as const, error: "Add the date." };
  }

  let costCents: number | null | undefined;
  if (body.cost_cents !== undefined) {
    if (body.cost_cents === null || body.cost_cents === "") costCents = null;
    else if (typeof body.cost_cents === "number" && Number.isInteger(body.cost_cents) && body.cost_cents >= 0) costCents = body.cost_cents;
    else return { ok: false as const, error: "Enter the cost as a number, like 149.00." };
  } else if (body.cost !== undefined) {
    if (body.cost === null || body.cost === "") costCents = null;
    else {
      const parsed = parseCostInput(String(body.cost));
      if (!parsed.ok) return parsed;
      costCents = parsed.cents;
    }
  } else if (!partial) {
    costCents = null;
  }

  const typeRaw = typeof body.type === "string" ? body.type : typeof body.kind === "string" ? body.kind : partial ? undefined : "diy";
  const type = typeRaw === undefined ? undefined : kindToType(typeRaw);

  return {
    ok: true as const,
    value: {
      title: title || undefined,
      service_date: serviceDate || undefined,
      cost_cents: costCents,
      provider: body.provider === undefined ? undefined : typeof body.provider === "string" ? body.provider.trim() || null : null,
      notes: body.notes === undefined ? undefined : typeof body.notes === "string" ? body.notes : null,
      type,
      system_key: body.system_key === undefined ? undefined : typeof body.system_key === "string" ? body.system_key : null,
      custom_appliance_id:
        body.custom_appliance_id === undefined ? undefined : typeof body.custom_appliance_id === "string" ? body.custom_appliance_id : null,
      home_id: typeof body.home_id === "string" ? body.home_id : typeof body.homeId === "string" ? body.homeId : undefined,
    },
  };
}

export async function convertHeicIfNeeded(file: File, bytes: Buffer): Promise<{ bytes: Buffer; mime: string; ext: string; fileName: string }> {
  const ext = fileExtension(file.name);
  const mime = (file.type || "").toLowerCase();
  const isHeic = ext === "heic" || ext === "heif" || mime.includes("heic") || mime.includes("heif");
  if (!isHeic) {
    return {
      bytes,
      mime: mime || guessMime(ext),
      ext: ext === "jpeg" ? "jpg" : ext,
      fileName: file.name,
    };
  }

  try {
    const output = await convert({
      buffer: bytes,
      format: "JPEG",
      quality: 0.9,
    });
    const jpeg = Buffer.from(output);
    const nextName = file.name.replace(/\.(heic|heif)$/i, ".jpg");
    return { bytes: jpeg, mime: "image/jpeg", ext: "jpg", fileName: nextName.endsWith(".jpg") ? nextName : `${file.name}.jpg` };
  } catch {
    throw new Error(`${file.name} could not be converted from HEIC. Try a JPEG or PNG instead.`);
  }
}

function guessMime(ext: string): string {
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "pdf") return "application/pdf";
  if (ext === "doc") return "application/msword";
  if (ext === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return "application/octet-stream";
}

export async function readUploadFile(file: File): Promise<{ bytes: Buffer; error?: string }> {
  const check = isAllowedServiceFile({ name: file.name, type: file.type, size: file.size });
  if (check) return { bytes: Buffer.alloc(0), error: check };
  if (file.size > SERVICE_FILE_MAX_BYTES) return { bytes: Buffer.alloc(0), error: `${file.name} is over 10 MB.` };
  const bytes = Buffer.from(await file.arrayBuffer());
  return { bytes };
}

export async function countEntryFiles(auth: ServiceAuthSuccess, entryId: string): Promise<number> {
  const { count } = await auth.supabase.from("service_files").select("id", { count: "exact", head: true }).eq("entry_id", entryId);
  return count ?? 0;
}

export { SERVICE_FILE_MAX_COUNT };

export async function deleteStoragePaths(auth: ServiceAuthSuccess, paths: string[]) {
  if (!paths.length) return;
  const { error } = await auth.supabase.storage.from(SERVICE_FILES_BUCKET).remove(paths);
  if (!error) return;
  const service = createServiceSupabase();
  if (service) await service.storage.from(SERVICE_FILES_BUCKET).remove(paths);
}
