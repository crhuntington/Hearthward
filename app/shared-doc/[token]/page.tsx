"use client";

import { useEffect, useState } from "react";
import { DOCUMENT_LINK_EXPIRED, documentPreviewKind } from "@/lib/documents";
import { isDemoSession, readDemoState } from "@/lib/demo-store";
import type { HomeDocument } from "@/lib/types";

type SharedPayload = {
  document: Pick<HomeDocument, "id" | "name" | "file_name" | "mime_type" | "file_size" | "size_bytes" | "file_data">;
  signed_url: string | null;
  file_data?: string | null;
};

export default function SharedDocumentPage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState<string | null>(null);
  const [payload, setPayload] = useState<SharedPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void params.then((value) => setToken(value.token));
  }, [params]);

  useEffect(() => {
    if (!token) return;
    const currentToken = token;
    let cancelled = false;

    async function load() {
      if (typeof window !== "undefined" && isDemoSession()) {
        const demo = readDemoState();
        const link = (demo?.documentLinks ?? []).find((item) => item.token === currentToken);
        const expired = !link || Boolean(link.revoked_at) || new Date(link.expires_at).getTime() <= Date.now();
        const doc = demo?.documents.find((item) => item.id === link?.document_id);
        if (expired || !doc) {
          if (!cancelled) setError(DOCUMENT_LINK_EXPIRED);
          return;
        }
        if (!cancelled) {
          setPayload({
            document: doc,
            signed_url: doc.signed_url ?? doc.file_data ?? null,
            file_data: doc.file_data ?? null,
          });
        }
        return;
      }

      const response = await fetch(`/api/documents/shared/${encodeURIComponent(currentToken)}?format=json`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const body = (await response.json().catch(() => ({}))) as SharedPayload & { error?: string };
      if (!response.ok) {
        if (!cancelled) setError(body.error || DOCUMENT_LINK_EXPIRED);
        return;
      }
      if (!cancelled) setPayload(body);
    }

    void load().catch(() => {
      if (!cancelled) setError(DOCUMENT_LINK_EXPIRED);
    });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const src = payload?.signed_url || payload?.file_data || payload?.document.file_data || null;
  const kind = payload ? documentPreviewKind({ ...payload.document, file_data: src }) : "other";

  return (
    <main className="shared-doc-page">
      <div className="shared-doc-card">
        {error ? (
          <>
            <h1>Link unavailable</h1>
            <p data-testid="shared-doc-expired">{error}</p>
          </>
        ) : !payload ? (
          <p>Opening document…</p>
        ) : (
          <>
            <h1>{payload.document.name}</h1>
            <p className="shared-doc-meta">
              {[payload.document.file_name, payload.document.file_size].filter(Boolean).join(" · ") || "Private document"}
            </p>
            {src && kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={src} alt={payload.document.name} className="shared-doc-preview" />
            ) : src && kind === "pdf" ? (
              <iframe title={payload.document.name} src={src} className="shared-doc-frame" />
            ) : src ? (
              <p>
                <a href={src} download={payload.document.file_name || payload.document.name}>
                  Download {payload.document.file_name || payload.document.name}
                </a>
              </p>
            ) : (
              <p>This document is ready to download from the original file.</p>
            )}
            <p className="shared-doc-note">This private link stops working after 7 days.</p>
          </>
        )}
      </div>
    </main>
  );
}
