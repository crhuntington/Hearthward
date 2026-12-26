import type { ServiceEntryType, ServiceFile, ServiceKind, ServiceLog } from "@/lib/types";

export const SERVICE_KINDS: ServiceKind[] = ["DIY", "Pro service", "Repair", "Inspection"];

export const SERVICE_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const SERVICE_FILE_MAX_COUNT = 10;
export const SERVICE_FILE_ACCEPT = "image/*,.pdf,.doc,.docx";

export const SERVICE_FILE_HINT =
  "Photos, PDF or Word. Up to 10 files, 10 MB each. Only people in your household can see these.";

const KIND_TO_TYPE: Record<ServiceKind, ServiceEntryType> = {
  DIY: "diy",
  "Pro service": "pro",
  Repair: "repair",
  Inspection: "inspection",
};

const TYPE_TO_KIND: Record<ServiceEntryType, ServiceKind> = {
  diy: "DIY",
  pro: "Pro service",
  repair: "Repair",
  inspection: "Inspection",
};

const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "pdf", "doc", "docx"]);

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export function kindToType(kind: ServiceKind | string | null | undefined): ServiceEntryType {
  if (kind === "Pro service" || kind === "pro") return "pro";
  if (kind === "Repair" || kind === "repair") return "repair";
  if (kind === "Inspection" || kind === "inspection") return "inspection";
  return "diy";
}

export function typeToKind(type: ServiceEntryType | string | null | undefined): ServiceKind {
  if (type && type in TYPE_TO_KIND) return TYPE_TO_KIND[type as ServiceEntryType];
  if (type === "Pro service" || type === "Repair" || type === "Inspection" || type === "DIY") return type;
  return "DIY";
}

export function serviceKindFromLog(log: Pick<ServiceLog, "kind" | "type">): ServiceKind {
  if (log.kind) return log.kind;
  return typeToKind(log.type);
}

export function costCentsFromLog(log: Pick<ServiceLog, "cost" | "cost_cents">): number | null {
  if (log.cost_cents != null) return log.cost_cents;
  if (log.cost == null) return null;
  return Math.round(Number(log.cost) * 100);
}

export function dollarsFromCents(cents: number | null | undefined): number | null {
  if (cents == null) return null;
  return cents / 100;
}

export function formatCostCents(cents: number | null | undefined): string {
  if (cents == null) return "";
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function formatCostInput(cents: number | null | undefined): string {
  if (cents == null) return "";
  return (cents / 100).toFixed(2).replace(/\.00$/, "");
}

export function parseCostInput(raw: string): { ok: true; cents: number | null } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, cents: null };
  const normalized = trimmed.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return { ok: false, error: "Enter the cost as a number, like 149.00." };
  }
  const dollars = Number(normalized);
  if (!Number.isFinite(dollars) || dollars < 0) {
    return { ok: false, error: "Enter the cost as a number, like 149.00." };
  }
  return { ok: true, cents: Math.round(dollars * 100) };
}

export function fileExtension(name: string): string {
  const parts = name.toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() || "" : "";
}

export function isAllowedServiceFile(file: { name: string; type?: string | null; size: number }): string | null {
  const ext = fileExtension(file.name);
  const mime = (file.type || "").toLowerCase();
  const mimeOk = !mime || mime === "application/octet-stream" || ALLOWED_MIME.has(mime);
  if (!ALLOWED_EXTENSIONS.has(ext) || !mimeOk) {
    return `${file.name} is not a photo, PDF or Word file.`;
  }
  if (file.size > SERVICE_FILE_MAX_BYTES) {
    return `${file.name} is over 10 MB.`;
  }
  return null;
}

export function isImageServiceFile(file: Pick<ServiceFile, "mime_type" | "file_name">): boolean {
  const mime = (file.mime_type || "").toLowerCase();
  if (mime.startsWith("image/")) return true;
  return ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "svg"].includes(fileExtension(file.file_name));
}

export function fileBadge(file: Pick<ServiceFile, "file_name" | "mime_type">): string {
  const ext = fileExtension(file.file_name).toUpperCase();
  if (ext) return ext;
  if ((file.mime_type || "").includes("pdf")) return "PDF";
  return "FILE";
}

export function filePreviewUrl(file: ServiceFile): string | null {
  return file.signed_url || file.file_data || null;
}

export function sortServiceLogs(logs: ServiceLog[]): ServiceLog[] {
  return [...logs].sort((a, b) => {
    const date = (b.service_date ?? "").localeCompare(a.service_date ?? "");
    if (date) return date;
    return (b.created_at ?? "").localeCompare(a.created_at ?? "");
  });
}

export function logsForSystem(logs: ServiceLog[], system: { id: string; system_key: string; home_id: string }): ServiceLog[] {
  return sortServiceLogs(
    logs.filter((log) => {
      if (log.home_id !== system.home_id) return false;
      if (log.custom_appliance_id) return false;
      if (log.system_id && log.system_id === system.id) return true;
      return Boolean(log.system_key && log.system_key === system.system_key);
    }),
  );
}

export function logsForAppliance(logs: ServiceLog[], appliance: { id: string; home_id: string }): ServiceLog[] {
  return sortServiceLogs(
    logs.filter((log) => {
      if (log.home_id !== appliance.home_id) return false;
      if (log.custom_appliance_id && log.custom_appliance_id === appliance.id) return true;
      return log.system_id === appliance.id;
    }),
  );
}

export function serviceTotals(logs: ServiceLog[], year?: number | null) {
  const filtered = year
    ? logs.filter((log) => (log.service_date ?? "").startsWith(String(year)))
    : logs;
  const totalCents = filtered.reduce((sum, log) => sum + (costCentsFromLog(log) ?? 0), 0);
  return { totalCents, count: filtered.length };
}

export function yearsWithEntries(logs: ServiceLog[]): number[] {
  const years = new Set<number>();
  for (const log of logs) {
    const year = Number((log.service_date ?? "").slice(0, 4));
    if (year) years.add(year);
  }
  return [...years].sort((a, b) => b - a);
}

export function normalizeServiceLog(row: Partial<ServiceLog> & { id: string; home_id: string; title: string }): ServiceLog {
  const type = kindToType(row.type ?? row.kind);
  const cents = row.cost_cents !== undefined ? row.cost_cents : row.cost == null ? null : Math.round(Number(row.cost) * 100);
  return {
    id: row.id,
    home_id: row.home_id,
    system_id: row.system_id ?? row.custom_appliance_id ?? row.system_key ?? "",
    system_key: row.system_key ?? null,
    custom_appliance_id: row.custom_appliance_id ?? null,
    title: row.title,
    notes: row.notes ?? null,
    service_date: row.service_date ?? null,
    cost: dollarsFromCents(cents),
    cost_cents: cents ?? null,
    provider: row.provider ?? null,
    kind: typeToKind(type),
    type,
    files: row.files ?? [],
    created_at: row.created_at ?? new Date().toISOString(),
    updated_at: row.updated_at,
  };
}

export { KIND_TO_TYPE };
