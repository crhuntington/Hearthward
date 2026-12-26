import {
  SERVICE_FILE_ACCEPT,
  SERVICE_FILE_MAX_BYTES,
  fileBadge,
  fileExtension,
  isAllowedServiceFile,
} from "@/lib/service-log";
import type { HomeDocument, SharedAccessMember } from "@/lib/types";

export const DOCUMENT_FILE_MAX_BYTES = SERVICE_FILE_MAX_BYTES;
export const DOCUMENT_FILE_ACCEPT = SERVICE_FILE_ACCEPT;
export const DOCUMENT_LINK_DAYS = 7;
export const DOCUMENT_LINK_EXPIRED = "This link has expired or is no longer available.";
export const STANDARD_VAULT_SLOTS = [
  "Home Inspection Report",
  "Closing Disclosure",
  "Homeowners Insurance",
  "Warranty",
] as const;

export function isAllowedDocumentFile(file: { name: string; type?: string | null; size: number }): string | null {
  return isAllowedServiceFile(file);
}

export function documentBadge(doc: Pick<HomeDocument, "file_name" | "mime_type">): string {
  return fileBadge({ file_name: doc.file_name || "", mime_type: doc.mime_type });
}

export function formatDocumentSize(doc: Pick<HomeDocument, "file_size" | "size_bytes">): string | null {
  if (doc.size_bytes != null && Number.isFinite(doc.size_bytes) && doc.size_bytes > 0) {
    if (doc.size_bytes >= 1024 * 1024) {
      const mb = doc.size_bytes / (1024 * 1024);
      return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1).replace(/\.0$/, "")} MB`;
    }
    return `${Math.max(1, Math.round(doc.size_bytes / 1024))} KB`;
  }
  return doc.file_size || null;
}

export function formatDocumentDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function documentSubtitle(doc: HomeDocument): string {
  if (!doc.file_name && !doc.file_data && !doc.storage_path) return "Not uploaded yet";
  const size = formatDocumentSize(doc);
  const noteDate = doc.notes && doc.notes !== "Just uploaded" && doc.notes !== "Not uploaded yet" ? doc.notes : null;
  const date = noteDate || formatDocumentDate(doc.uploaded_at || doc.updated_at || doc.created_at);
  if (size && date) return `${size} · ${date}`;
  return size || date || "Uploaded";
}

export function documentHasFile(doc: HomeDocument): boolean {
  return Boolean(doc.file_name || doc.file_data || doc.storage_path);
}

export function isStandardVaultSlot(name: string): boolean {
  return STANDARD_VAULT_SLOTS.some((slot) => slot === name);
}

export function categoryForDocumentName(name: string): string {
  const value = name.toLowerCase();
  if (value.includes("inspect")) return "Inspection";
  if (value.includes("clos")) return "Closing";
  if (value.includes("insur")) return "Insurance";
  if (value.includes("warrant")) return "Warranty";
  return "Other";
}

export function memberCanSeeDocument(
  member: Pick<SharedAccessMember, "doc_inspection" | "doc_closing" | "doc_insurance"> | null | undefined,
  doc: Pick<HomeDocument, "name" | "category">,
): boolean {
  if (!member) return true;
  const label = `${doc.category ?? ""} ${doc.name}`.toLowerCase();
  if (label.includes("inspect")) return member.doc_inspection;
  if (label.includes("clos")) return member.doc_closing;
  if (label.includes("insur")) return member.doc_insurance;
  return true;
}

export function isValidShareEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function documentPreviewKind(doc: Pick<HomeDocument, "mime_type" | "file_name" | "file_data">): "image" | "pdf" | "other" {
  const mime = (doc.mime_type || "").toLowerCase();
  if (mime.startsWith("image/") || doc.file_data?.startsWith("data:image/")) return "image";
  if (mime.includes("pdf") || doc.file_data?.startsWith("data:application/pdf") || fileExtension(doc.file_name || "") === "pdf") {
    return "pdf";
  }
  return "other";
}

export { fileExtension };
