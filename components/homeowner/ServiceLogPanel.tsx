"use client";

import { useEffect, useMemo, useState } from "react";
import { addServiceLog, deleteServiceFile, deleteServiceLog, updateServiceLog, uploadServiceFile } from "@/lib/data";
import { formatDisplayDate, todayISO } from "@/lib/dates";
import {
  SERVICE_FILE_ACCEPT,
  SERVICE_FILE_HINT,
  SERVICE_FILE_MAX_COUNT,
  SERVICE_KINDS,
  costCentsFromLog,
  fileBadge,
  filePreviewUrl,
  formatCostCents,
  formatCostInput,
  isAllowedServiceFile,
  isImageServiceFile,
  parseCostInput,
  serviceKindFromLog,
  serviceTotals,
  sortServiceLogs,
} from "@/lib/service-log";
import { ConfirmModal, Toast } from "@/components/portal/shared";
import type { ServiceFile, ServiceKind, ServiceLog } from "@/lib/types";

type PendingFile = { key: string; file: File; preview: string | null };

export function ServiceLogPanel({
  homeId,
  systemId,
  systemKey,
  customApplianceId,
  logs,
  onReload,
}: {
  homeId: string;
  systemId: string;
  systemKey?: string | null;
  customApplianceId?: string | null;
  logs: ServiceLog[];
  onReload: () => Promise<void>;
}) {
  const entries = useMemo(() => sortServiceLogs(logs), [logs]);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ServiceFile | null>(null);
  const totals = serviceTotals(entries);
  const yearTotals = serviceTotals(entries, new Date().getFullYear());

  return (
    <>
      <div className="asl">Service log</div>
      {entries.length ? (
        <div className="slog-summary">
          <div>
            <span>Total spent</span>
            <b>{formatCostCents(totals.totalCents) || "$0"}</b>
          </div>
          <div>
            <span>This year</span>
            <b>{formatCostCents(yearTotals.totalCents) || "$0"}</b>
          </div>
          <div>
            <span>Services</span>
            <b>{totals.count}</b>
          </div>
        </div>
      ) : null}
      <div className="afc" style={{ overflow: "visible" }}>
        {entries.length === 0 && !adding ? (
          <div className="slog-empty">No services logged yet. Add one to keep the receipt and cost in one place.</div>
        ) : null}
        {entries.map((log) => (
          <div key={log.id} className="slog-entry slog-entry-rich">
            <div className="slog-content">
              <div className="slog-entry-top">
                <div className="slog-date">{formatDisplayDate(log.service_date)}</div>
                <span className={`slog-badge ${badgeClass(serviceKindFromLog(log))}`}>{serviceKindFromLog(log)}</span>
              </div>
              <div className="slog-title-row">
                <div className="slog-title">{log.title}</div>
                <div className="slog-cost">{formatCostCents(costCentsFromLog(log))}</div>
              </div>
              {log.provider ? <div className="slog-provider">{log.provider}</div> : null}
              {log.notes ? <div className="slog-note">{log.notes}</div> : null}
              <FileChips files={log.files ?? []} onOpen={setViewer} />
              {editing === log.id ? (
                <ServiceLogForm
                  homeId={homeId}
                  systemId={systemId}
                  systemKey={systemKey}
                  customApplianceId={customApplianceId}
                  log={log}
                  onCancel={() => setEditing(null)}
                  onSaved={async () => {
                    setEditing(null);
                    await onReload();
                  }}
                  onDeleted={async () => {
                    setEditing(null);
                    await onReload();
                    setToast("Entry deleted");
                  }}
                />
              ) : (
                <button type="button" className="slog-edit-text" onClick={() => setEditing(log.id)}>
                  Edit
                </button>
              )}
            </div>
          </div>
        ))}
        <button type="button" className="slog-toggle" onClick={() => setAdding((value) => !value)} style={{ width: "100%", border: "none" }}>
          <span className="slog-toggle-label">+ Add service entry</span>
        </button>
        {adding ? (
          <ServiceLogForm
            homeId={homeId}
            systemId={systemId}
            systemKey={systemKey}
            customApplianceId={customApplianceId}
            onCancel={() => setAdding(false)}
            onSaved={async () => {
              setAdding(false);
              await onReload();
            }}
          />
        ) : null}
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
      <FileLightbox file={viewer} onClose={() => setViewer(null)} />
    </>
  );
}

export function ServiceDraftFields({
  title,
  date,
  cost,
  provider,
  notes,
  kind,
  pending,
  existingCount = 0,
  error,
  onTitle,
  onDate,
  onCost,
  onProvider,
  onNotes,
  onKind,
  onAddFiles,
  onRemovePending,
}: {
  title: string;
  date: string;
  cost: string;
  provider: string;
  notes: string;
  kind: ServiceKind;
  pending: PendingFile[];
  existingCount?: number;
  error: string | null;
  onTitle: (value: string) => void;
  onDate: (value: string) => void;
  onCost: (value: string) => void;
  onProvider: (value: string) => void;
  onNotes: (value: string) => void;
  onKind: (value: ServiceKind) => void;
  onAddFiles: (files: FileList | null) => void;
  onRemovePending: (key: string) => void;
}) {
  return (
    <>
      <label className="slog-label">What was done?</label>
      <input className="slog-input" value={title} onChange={(e) => onTitle(e.target.value)} placeholder="What was done?" />
      <label className="slog-label">Date</label>
      <input className="slog-input" type="date" value={date} onChange={(e) => onDate(e.target.value)} />
      <label className="slog-label">Cost (optional)</label>
      <input className="slog-input" inputMode="decimal" value={cost} onChange={(e) => onCost(e.target.value)} placeholder="149.00" />
      <label className="slog-label">Who did it?</label>
      <input className="slog-input" value={provider} onChange={(e) => onProvider(e.target.value)} placeholder="Who did it?" />
      <div className="slog-type-row">
        {SERVICE_KINDS.map((item) => (
          <button key={item} type="button" className={`slog-type-btn ${kind === item ? "sel" : ""}`} onClick={() => onKind(item)}>
            {item}
          </button>
        ))}
      </div>
      <label className="slog-label">Notes</label>
      <textarea className="slog-textarea" value={notes} onChange={(e) => onNotes(e.target.value)} placeholder="Notes" />
      <label className="slog-label">Receipts, documents and photos</label>
      <label className="slog-file-add">
        + Add photo or document
        <input
          type="file"
          multiple
          accept={SERVICE_FILE_ACCEPT}
          hidden
          onChange={(event) => {
            onAddFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </label>
      <div className="slog-file-hint">{SERVICE_FILE_HINT}</div>
      {pending.length ? (
        <div className="slog-file-chips">
          {pending.map((item) => (
            <span key={item.key} className="slog-file-chip">
              {item.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.preview} alt="" />
              ) : (
                <span className="slog-file-ext">{fileBadge({ file_name: item.file.name, mime_type: item.file.type })}</span>
              )}
              <span className="slog-file-name">{item.file.name}</span>
              <button type="button" className="slog-file-remove" onClick={() => onRemovePending(item.key)} aria-label={`Remove ${item.file.name}`}>
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
      {existingCount + pending.length >= SERVICE_FILE_MAX_COUNT ? <div className="slog-file-hint">10 files is the limit.</div> : null}
      {error ? <div className="slog-error">{error}</div> : null}
    </>
  );
}

export function collectPendingFiles(
  incoming: FileList | null,
  current: PendingFile[],
  existingCount: number,
): { next: PendingFile[]; error: string | null } {
  if (!incoming?.length) return { next: current, error: null };
  const next = [...current];
  for (const file of Array.from(incoming)) {
    if (existingCount + next.length >= SERVICE_FILE_MAX_COUNT) {
      return { next, error: `${file.name} was not added: 10 files is the limit.` };
    }
    const problem = isAllowedServiceFile(file);
    if (problem) return { next, error: problem };
    next.push({
      key: `${file.name}-${file.size}-${file.lastModified}-${next.length}`,
      file,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
    });
  }
  return { next, error: null };
}

function ServiceLogForm({
  homeId,
  systemId,
  systemKey,
  customApplianceId,
  log,
  onCancel,
  onSaved,
  onDeleted,
}: {
  homeId: string;
  systemId: string;
  systemKey?: string | null;
  customApplianceId?: string | null;
  log?: ServiceLog;
  onCancel?: () => void;
  onSaved: () => Promise<void>;
  onDeleted?: () => Promise<void>;
}) {
  const [title, setTitle] = useState(log?.title ?? "");
  const [date, setDate] = useState(log?.service_date ?? todayISO());
  const [cost, setCost] = useState(formatCostInput(log ? costCentsFromLog(log) : null));
  const [provider, setProvider] = useState(log?.provider ?? "");
  const [notes, setNotes] = useState(log?.notes ?? "");
  const [kind, setKind] = useState<ServiceKind>(log ? serviceKindFromLog(log) : "DIY");
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [files, setFiles] = useState<ServiceFile[]>(log?.files ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function save() {
    if (!title.trim()) {
      setError("Add what was done.");
      return;
    }
    if (!date) {
      setError("Add the date.");
      return;
    }
    const parsed = parseCostInput(cost);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let entryId = log?.id;
      if (log) {
        await updateServiceLog(log.id, {
          title: title.trim(),
          service_date: date,
          notes: notes.trim() || null,
          provider: provider.trim() || null,
          kind,
          cost_cents: parsed.cents,
          cost: parsed.cents == null ? null : parsed.cents / 100,
        });
      } else {
        const created = await addServiceLog({
          homeId,
          systemId,
          systemKey: customApplianceId ? null : systemKey,
          customApplianceId: customApplianceId ?? null,
          title: title.trim(),
          notes: notes.trim() || undefined,
          serviceDate: date,
          costCents: parsed.cents,
          provider: provider.trim() || null,
          kind,
        });
        entryId = created.id;
      }
      if (entryId) {
        for (const item of pending) {
          try {
            const saved = await uploadServiceFile(entryId, item.file);
            setFiles((current) => [...current, saved]);
          } catch (uploadError) {
            setError(uploadError instanceof Error ? uploadError.message : `${item.file.name} could not be uploaded.`);
            setBusy(false);
            return;
          }
        }
      }
      await onSaved();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save the service entry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="slog-add-form">
      <ServiceDraftFields
        title={title}
        date={date}
        cost={cost}
        provider={provider}
        notes={notes}
        kind={kind}
        pending={pending}
        existingCount={files.length}
        error={error}
        onTitle={setTitle}
        onDate={setDate}
        onCost={setCost}
        onProvider={setProvider}
        onNotes={setNotes}
        onKind={setKind}
        onAddFiles={(list) => {
          const result = collectPendingFiles(list, pending, files.length);
          setPending(result.next);
          setError(result.error);
        }}
        onRemovePending={(key) => setPending((current) => current.filter((item) => item.key !== key))}
      />
      {files.length ? (
        <FileChips
          files={files}
          removable
          onRemove={async (file) => {
            await deleteServiceFile(file.id, log?.id);
            setFiles((current) => current.filter((item) => item.id !== file.id));
          }}
        />
      ) : null}
      <button type="button" className="slog-save-btn" disabled={busy} onClick={() => void save()}>
        {log ? "Save" : "Save entry"}
      </button>
      {log ? (
        <div className="slog-edit-actions" style={{ marginTop: 8 }}>
          {onCancel ? (
            <button type="button" className="slog-edit-cancel" onClick={onCancel}>
              Cancel
            </button>
          ) : null}
          <button type="button" className="slog-edit-delete" onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        </div>
      ) : onCancel ? (
        <button type="button" className="slog-edit-cancel" style={{ width: "100%", marginTop: 8 }} onClick={onCancel}>
          Cancel
        </button>
      ) : null}
      <ConfirmModal
        open={confirmDelete}
        title="Delete this service entry?"
        body="Its cost, photos and documents are deleted too."
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          if (!log || !onDeleted) return;
          void deleteServiceLog(log.id).then(() => onDeleted());
        }}
      />
    </div>
  );
}

function FileChips({
  files,
  onOpen,
  removable,
  onRemove,
}: {
  files: ServiceFile[];
  onOpen?: (file: ServiceFile) => void;
  removable?: boolean;
  onRemove?: (file: ServiceFile) => Promise<void>;
}) {
  if (!files.length) return null;
  return (
    <div className="slog-file-chips">
      {files.map((file) => {
        const preview = filePreviewUrl(file);
        const image = isImageServiceFile(file);
        return (
          <span key={file.id} className="slog-file-chip">
            <button
              type="button"
              className="slog-file-open"
              onClick={() => {
                if (image && preview) onOpen?.(file);
                else if (preview) window.open(preview, "_blank", "noopener,noreferrer");
              }}
            >
              {image && preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" />
              ) : (
                <span className="slog-file-ext">{fileBadge(file)}</span>
              )}
              <span className="slog-file-name">{file.file_name}</span>
            </button>
            {removable ? (
              <button type="button" className="slog-file-remove" onClick={() => void onRemove?.(file)} aria-label={`Remove ${file.file_name}`}>
                ×
              </button>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

export function FileLightbox({ file, onClose }: { file: ServiceFile | null; onClose: () => void }) {
  useEffect(() => {
    if (!file) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [file, onClose]);

  if (!file) return null;
  const preview = filePreviewUrl(file);
  const image = isImageServiceFile(file);
  return (
    <div className="slog-lightbox" onClick={onClose} role="dialog" aria-modal="true">
      <button type="button" className="slog-lightbox-close" onClick={onClose} aria-label="Close">
        ×
      </button>
      <div className="slog-lightbox-body" onClick={(event) => event.stopPropagation()}>
        {image && preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={file.file_name} />
        ) : (
          <a href={preview ?? "#"} target="_blank" rel="noreferrer" className="slog-lightbox-link">
            Open {file.file_name}
          </a>
        )}
      </div>
    </div>
  );
}

function badgeClass(kind: ServiceKind) {
  if (kind === "DIY") return "slog-diy";
  if (kind === "Repair") return "slog-repair";
  if (kind === "Inspection") return "slog-inspect";
  return "slog-pro";
}

export type { PendingFile };
