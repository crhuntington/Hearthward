"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmModal } from "@/components/portal/shared";
import {
  createHomeDocumentLink,
  deleteHomeDocument,
  downloadHomeDocument,
  renameHomeDocument,
  replaceHomeDocument,
  uploadHomeDocuments,
} from "@/lib/documents-client";
import {
  DOCUMENT_FILE_ACCEPT,
  STANDARD_VAULT_SLOTS,
  documentBadge,
  documentHasFile,
  documentPreviewKind,
  documentSubtitle,
  isAllowedDocumentFile,
  isValidShareEmail,
} from "@/lib/documents";
import type { Home, HomeDocument, HomeownerBundle } from "@/lib/types";

type VaultRow = HomeDocument & { placeholder?: boolean };

export function DocumentVault({
  home,
  documents,
  onReload,
  onOpen,
}: {
  home: Home | null;
  documents: HomeDocument[];
  onReload: () => Promise<void>;
  onOpen: (doc: HomeDocument) => void;
}) {
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [slotName, setSlotName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => {
    const extras: VaultRow[] = documents.filter((doc) => !STANDARD_VAULT_SLOTS.includes(doc.name as (typeof STANDARD_VAULT_SLOTS)[number]));
    const slots: VaultRow[] = STANDARD_VAULT_SLOTS.map((name) => {
      const existing = documents.find((doc) => doc.name === name);
      if (existing) return existing;
      return {
        id: `missing-${name}`,
        home_id: home?.id ?? "",
        name,
        category: name,
        file_name: null,
        file_size: null,
        mime_type: null,
        uploaded_at: "",
        notes: "Not uploaded yet",
        created_at: "",
        placeholder: true,
      };
    });
    const combined: VaultRow[] = [...slots, ...extras];
    return combined;
  }, [documents, home?.id]);

  function startUpload(name?: string) {
    setError(null);
    setSlotName(name ?? null);
    fileRef.current?.click();
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length || !home) return;
    const files = Array.from(list);
    for (const file of files) {
      const problem = isAllowedDocumentFile(file);
      if (problem) {
        setError(problem);
        return;
      }
    }
    try {
      await uploadHomeDocuments({
        homeId: home.id,
        files,
        name: slotName ?? undefined,
      });
      setSlotName(null);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload the document.");
    }
  }

  return (
    <>
      <div className="sl">Document vault</div>
      <div className="section-card" id="profile-document-vault" data-testid="document-vault">
        <button
          type="button"
          className="section-toggle"
          onClick={() => setOpen((value) => !value)}
          style={{ width: "100%", background: "transparent", border: "none" }}
          aria-expanded={open}
          aria-controls="profile-document-vault-body"
        >
          <div className="section-toggle-title">Document vault</div>
          <span className="section-edit-label">{open ? "Hide" : "View"}</span>
        </button>
        <div id="profile-document-vault-body" className={`section-body ${open ? "open" : ""}`} style={{ padding: 0 }}>
          {rows.map((doc) => {
            const uploaded = documentHasFile(doc) && !doc.placeholder && !doc.id.startsWith("missing-");
            return (
              <button
                key={doc.id}
                type="button"
                className="doc-row doc-row-btn"
                data-testid={`vault-row-${doc.name}`}
                onClick={() => {
                  if (uploaded) onOpen(doc);
                  else startUpload(doc.name);
                }}
              >
                <span className="pdf-badge">{uploaded ? documentBadge(doc) : "PDF"}</span>
                <span className="doc-info">
                  <span className="doc-name">{doc.name}</span>
                  <span className="doc-meta">{uploaded ? documentSubtitle(doc) : "Not uploaded yet"}</span>
                </span>
                {uploaded ? (
                  <span className="doc-chevron" aria-hidden="true">
                    ›
                  </span>
                ) : (
                  <span className="doc-add-label">Add</span>
                )}
              </button>
            );
          })}
          <div style={{ padding: "10px 14px" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#22303E", marginBottom: 6 }}>Other Documents</div>
            <div style={{ fontSize: 11, color: "#8C8478", marginBottom: 8 }}>Receipts, permits, appraisals, tax docs, or anything else.</div>
            <button type="button" className="add-btn-dashed" data-testid="vault-upload" onClick={() => startUpload()}>
              Upload a document
            </button>
            {error ? (
              <p className="slog-error" data-testid="vault-upload-error" style={{ marginTop: 8 }}>
                {error}
              </p>
            ) : null}
          </div>
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        hidden
        multiple
        accept={DOCUMENT_FILE_ACCEPT}
        data-testid="vault-file-input"
        onChange={(event) => {
          void onFiles(event.target.files);
          event.target.value = "";
        }}
      />
    </>
  );
}

export function DocumentViewer({
  doc,
  home,
  bundle,
  onClose,
  onReload,
}: {
  doc: HomeDocument;
  home: Home | null;
  bundle: HomeownerBundle;
  onClose: () => void;
  onReload: () => Promise<void>;
}) {
  const [current, setCurrent] = useState(doc);
  const [shareOpen, setShareOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setCurrent(doc);
  }, [doc]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div className="pdf-viewer open" id="pdf-viewer" data-testid="document-viewer" style={{ display: "flex" }}>
      <div className="pdf-viewer-header">
        <button type="button" className="pdf-viewer-back" onClick={onClose} aria-label="Close">
          ←
        </button>
        <div className="pdf-viewer-title">{current.name}</div>
      </div>
      <div className="pdf-viewer-scroll">
        <div className="pdf-page">
          <div className="pdf-page-header">
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#22303E" }}>{current.name}</div>
              <div style={{ fontSize: 11, color: "#8C8478" }}>
                {home?.address}, {home?.city} {home?.state}
              </div>
            </div>
            <div className="pdf-page-num">{documentSubtitle(current)}</div>
          </div>
          <DocumentPreview doc={current} />
        </div>
      </div>
      <div className="doc-action-bar" data-testid="document-action-bar">
        <button type="button" data-testid="doc-action-share" onClick={() => setShareOpen(true)}>
          <span>Share</span>
        </button>
        <button type="button" data-testid="doc-action-email" onClick={() => setEmailOpen(true)}>
          <span>Email</span>
        </button>
        <button
          type="button"
          data-testid="doc-action-download"
          onClick={() => {
            downloadHomeDocument(current);
          }}
        >
          <span>Download</span>
        </button>
        <button type="button" data-testid="doc-action-edit" onClick={() => setEditOpen(true)}>
          <span>Edit</span>
        </button>
      </div>
      {shareOpen ? (
        <ShareDocumentModal
          doc={current}
          bundle={bundle}
          onClose={() => setShareOpen(false)}
          onEmailSomeone={() => {
            setShareOpen(false);
            setEmailOpen(true);
          }}
          onToast={setToast}
        />
      ) : null}
      {emailOpen ? <EmailDocumentModal doc={current} onClose={() => setEmailOpen(false)} onToast={setToast} /> : null}
      {editOpen ? (
        <EditDocumentModal
          doc={current}
          onClose={() => setEditOpen(false)}
          onRenamed={(next) => {
            setCurrent(next);
            void onReload();
          }}
          onReplaced={(next) => {
            setCurrent(next);
            void onReload();
          }}
          onDeleted={async () => {
            setEditOpen(false);
            await onReload();
            onClose();
          }}
        />
      ) : null}
      {toast ? (
        <button type="button" className="doc-toast" onClick={() => setToast(null)}>
          {toast}
        </button>
      ) : null}
    </div>
  );
}

function ShareDocumentModal({
  doc,
  bundle,
  onClose,
  onEmailSomeone,
  onToast,
}: {
  doc: HomeDocument;
  bundle: HomeownerBundle;
  onClose: () => void;
  onEmailSomeone: () => void;
  onToast: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const agentEmail = bundle.agentConnected ? bundle.agent?.email : null;
  const lenderEmail = bundle.lenderConnected ? bundle.lender?.email : null;

  async function share(channel: "agent" | "lender" | "copy" | "more", to?: string | null) {
    setBusy(true);
    setError(null);
    try {
      const created = await createHomeDocumentLink({ documentId: doc.id, channel, to: to ?? undefined });
      if (channel === "copy") {
        await navigator.clipboard.writeText(created.url);
        onToast("Private link copied. It stops working after 7 days.");
      } else if (channel === "more" && navigator.share) {
        await navigator.share({ title: doc.name, text: `${doc.name} private link`, url: created.url });
      } else {
        onToast(
          created.test_mode
            ? "Private link created. Test mode is on, so no email was sent."
            : "Private link created. The file is never attached.",
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to share this document.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" data-testid="share-document-modal" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>Share document</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>
          <p style={{ fontSize: 13, color: "#3D4B5C", marginTop: 0 }}>{doc.name}. Links stop working after 7 days.</p>
          <div className="doc-modal-actions">
            {agentEmail ? (
              <button type="button" className="login-btn" disabled={busy} data-testid="share-to-agent" onClick={() => void share("agent", agentEmail)}>
                Send to connected agent
              </button>
            ) : null}
            {lenderEmail ? (
              <button type="button" className="login-btn" disabled={busy} data-testid="share-to-lender" onClick={() => void share("lender", lenderEmail)}>
                Send to connected lender
              </button>
            ) : null}
            <button type="button" className="login-demo-btn" data-testid="share-email-someone" onClick={onEmailSomeone}>
              Email to someone else
            </button>
            <button type="button" className="login-demo-btn" data-testid="share-copy-link" onClick={() => void share("copy")}>
              Copy a private link
            </button>
            {canNativeShare ? (
              <button type="button" className="login-demo-btn" data-testid="share-more-apps" onClick={() => void share("more")}>
                More apps
              </button>
            ) : null}
          </div>
          {error ? <p style={{ color: "#993C1D", fontSize: 12 }}>{error}</p> : null}
        </div>
      </div>
    </div>
  );
}

function EmailDocumentModal({
  doc,
  onClose,
  onToast,
}: {
  doc: HomeDocument;
  onClose: () => void;
  onToast: (message: string) => void;
}) {
  const [to, setTo] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" data-testid="email-document-modal" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>Email document</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>
          <p style={{ fontSize: 13, color: "#3D4B5C", marginTop: 0 }}>{doc.name} goes as a private link that stops working after 7 days.</p>
          <label className="input-label">To</label>
          <input
            className="login-input"
            data-testid="email-document-to"
            type="email"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder="name@email.com"
          />
          <label className="input-label" style={{ marginTop: 8 }}>
            Message (optional)
          </label>
          <textarea
            className="login-input"
            data-testid="email-document-message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            rows={3}
          />
          {error ? <p style={{ color: "#993C1D", fontSize: 12 }}>{error}</p> : null}
          <button
            type="button"
            className="login-btn"
            data-testid="email-document-send"
            disabled={busy}
            onClick={async () => {
              if (!isValidShareEmail(to)) {
                setError("Enter a valid email address.");
                return;
              }
              setBusy(true);
              setError(null);
              try {
                const created = await createHomeDocumentLink({
                  documentId: doc.id,
                  channel: "email",
                  to: to.trim(),
                  message,
                });
                onToast(
                  created.test_mode
                    ? "Private link created. Test mode is on, so no email was sent."
                    : "Private link created. The file is never attached.",
                );
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to send the email.");
              } finally {
                setBusy(false);
              }
            }}
          >
            Send email
          </button>
        </div>
      </div>
    </div>
  );
}

function EditDocumentModal({
  doc,
  onClose,
  onRenamed,
  onReplaced,
  onDeleted,
}: {
  doc: HomeDocument;
  onClose: () => void;
  onRenamed: (doc: HomeDocument) => void;
  onReplaced: (doc: HomeDocument) => void;
  onDeleted: () => Promise<void>;
}) {
  const [name, setName] = useState(doc.name);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const replaceRef = useRef<HTMLInputElement>(null);

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" data-testid="edit-document-modal" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>Edit document</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>
          <label className="input-label">Name</label>
          <input className="login-input" data-testid="edit-document-name" value={name} onChange={(event) => setName(event.target.value)} />
          <button
            type="button"
            className="login-btn"
            data-testid="edit-document-save-name"
            onClick={async () => {
              if (!name.trim()) {
                setError("Add a document name.");
                return;
              }
              try {
                const next = await renameHomeDocument(doc.id, name.trim());
                onRenamed(next ?? { ...doc, name: name.trim() });
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : "Unable to rename the document.");
              }
            }}
          >
            Save name
          </button>
          <div className="doc-modal-actions" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="login-demo-btn"
            data-testid="edit-document-replace"
            onClick={() => replaceRef.current?.click()}
          >
            Replace with a new file
          </button>
          <input
            ref={replaceRef}
            type="file"
            hidden
            accept={DOCUMENT_FILE_ACCEPT}
            data-testid="edit-document-replace-input"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const problem = isAllowedDocumentFile(file);
              if (problem) {
                setError(problem);
                return;
              }
              try {
                const next = await replaceHomeDocument(doc.id, file);
                onReplaced(
                  next ?? {
                    ...doc,
                    file_name: file.name,
                    mime_type: file.type,
                    notes: "Just uploaded",
                  },
                );
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : `${file.name} could not be saved.`);
              }
            }}
          />
          <button
            type="button"
            className="login-demo-btn"
            data-testid="edit-document-delete"
            style={{ color: "#993C1D" }}
            onClick={() => setConfirmDelete(true)}
          >
            Delete document
          </button>
          </div>
          {error ? <p style={{ color: "#993C1D", fontSize: 12 }}>{error}</p> : null}
        </div>
      </div>
      <ConfirmModal
        open={confirmDelete}
        title={`Delete ${doc.name}?`}
        body="It comes out of your vault, and any links you shared stop working."
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteHomeDocument(doc.id);
          await onDeleted();
        }}
      />
    </div>
  );
}

function DocumentPreview({ doc }: { doc: HomeDocument }) {
  const src = doc.signed_url || doc.file_data || null;
  const kind = documentPreviewKind(doc);
  if (src && kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={doc.name} style={{ width: "100%", borderRadius: 8 }} />
    );
  }
  if (src && kind === "pdf") {
    return <iframe title={doc.name} src={src} style={{ width: "100%", height: 360, border: "none" }} />;
  }
  return (
    <p style={{ fontSize: 12, color: "#3D4B5C", lineHeight: 1.6 }}>
      {src || documentHasFile(doc)
        ? `${doc.file_name ?? doc.name} is ready to download.`
        : `${doc.name} preview. Upload a file to see the real document here.`}
    </p>
  );
}
