"use client";

import { useEffect, useState } from "react";
import { AGENT_REQUEST_CONSENT, type AgentRequest } from "@/lib/coverage";
import {
  canCallCoverageApi,
  createHomeownerAgentRequest,
  fetchHomeownerAgentRequest,
  patchAgentRequest,
} from "@/lib/coverage-client";
import type { HomeownerBundle } from "@/lib/types";

export function RequestAgentCard({
  bundle,
  onReload,
  onInviteInstead,
}: {
  bundle: HomeownerBundle;
  onReload: () => Promise<void>;
  onInviteInstead?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [request, setRequest] = useState<AgentRequest | null>(null);

  async function reloadRequest() {
    try {
      setRequest(await fetchHomeownerAgentRequest());
    } catch {
      setRequest(null);
    }
  }

  useEffect(() => {
    void reloadRequest();
  }, [bundle.agentConnected, bundle.home?.id]);

  if (bundle.agentConnected) return null;

  return (
    <div className="card card-pad request-agent-card" data-testid="request-agent-card">
      <div style={{ fontSize: 14, fontWeight: 600, color: "#22303E" }}>No agent? Get Toft free</div>
      <div style={{ fontSize: 12, color: "#8C8478", margin: "4px 0 12px", lineHeight: 1.5 }}>
        Request a local agent. When you connect, their Toft plan covers yours.
      </div>
      {request && request.status !== "cancelled" && request.status !== "connected" ? (
        <RequestStatus
          request={request}
          onChanged={async () => {
            await reloadRequest();
            await onReload();
          }}
        />
      ) : (
        <button type="button" className="login-btn" data-testid="request-agent-open" onClick={() => setOpen(true)}>
          Request an agent
        </button>
      )}
      {open ? (
        <RequestAgentForm
          bundle={bundle}
          onClose={() => setOpen(false)}
          onInviteInstead={onInviteInstead}
          onSent={async () => {
            setOpen(false);
            await reloadRequest();
            await onReload();
          }}
        />
      ) : null}
    </div>
  );
}

export function RequestStatus({
  request,
  onChanged,
}: {
  request: AgentRequest;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const agent = request.agent_name || "Your agent";
  const method = request.contact_method.toLowerCase();

  async function act(action: string) {
    setBusy(true);
    setError(null);
    try {
      await patchAgentRequest(request.id, action);
      if (action === "accept" && !canCallCoverageApi()) {
        const { setAgentConnected } = await import("@/lib/data");
        await setAgentConnected(true, "HW-AGT-4821");
      }
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid={`request-status-${request.status}`}>
      {request.status === "new" ? (
        <p style={{ fontSize: 13, color: "#3D4B5C", lineHeight: 1.5 }}>We&apos;re matching you with a local agent. We&apos;ll let you know who it is.</p>
      ) : null}
      {request.status === "matched" ? (
        <p style={{ fontSize: 13, color: "#3D4B5C", lineHeight: 1.5 }}>
          {agent} has your request and will contact you by {method}.
        </p>
      ) : null}
      {request.status === "invited" ? (
        <p style={{ fontSize: 13, color: "#3D4B5C", lineHeight: 1.5 }}>{agent} wants to connect</p>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
        {request.status === "invited" ? (
          <>
            <button type="button" className="login-btn" data-testid="request-accept" disabled={busy} onClick={() => void act("accept")}>
              Connect and get Toft free
            </button>
            <button type="button" className="login-demo-btn" data-testid="request-decline" disabled={busy} onClick={() => void act("decline")}>
              Not this agent
            </button>
          </>
        ) : null}
        {request.status === "new" || request.status === "matched" ? (
          <button type="button" className="login-demo-btn" data-testid="request-cancel" disabled={busy} onClick={() => void act("cancel")}>
            Cancel request
          </button>
        ) : null}
      </div>
      {error ? <p style={{ color: "#993C1D", fontSize: 12, marginTop: 8 }}>{error}</p> : null}
    </div>
  );
}

export function RequestAgentForm({
  bundle,
  onClose,
  onSent,
  onInviteInstead,
}: {
  bundle: HomeownerBundle;
  onClose: () => void;
  onSent: () => Promise<void>;
  onInviteInstead?: () => void;
}) {
  const home = bundle.home;
  const areaDefault = [home?.city, home?.state].filter(Boolean).join(", ") || home?.zip || "";
  const [name, setName] = useState(bundle.profile.full_name || "");
  const [phone, setPhone] = useState(bundle.profile.phone || "");
  const [email, setEmail] = useState(bundle.profile.email || "");
  const [area, setArea] = useState(areaDefault);
  const [contact, setContact] = useState<"Text" | "Call" | "Email">("Text");
  const [bestTime, setBestTime] = useState("");
  const [reason, setReason] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="install-modal" onClick={onClose}>
      <div className="install-card" data-testid="request-agent-form" onClick={(event) => event.stopPropagation()} style={{ maxWidth: 420, textAlign: "left" }}>
        <h2 style={{ fontSize: 18, color: "#22303E", marginBottom: 8 }}>Request an agent</h2>
        <label className="admin-settings-label">Name<input className="admin-settings-input" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="admin-settings-label">Phone<input className="admin-settings-input" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="admin-settings-label">Email<input className="admin-settings-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="admin-settings-label">City or ZIP<input className="admin-settings-input" value={area} onChange={(e) => setArea(e.target.value)} /></label>
        <div className="admin-settings-label">
          Best way to reach you
          <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
            {(["Text", "Call", "Email"] as const).map((item) => (
              <button key={item} type="button" className={`pill-btn ${contact === item ? "pill-btn-primary" : ""}`} onClick={() => setContact(item)}>
                {item}
              </button>
            ))}
          </div>
        </div>
        <label className="admin-settings-label">Best time<input className="admin-settings-input" value={bestTime} onChange={(e) => setBestTime(e.target.value)} /></label>
        <label className="admin-settings-label">What do you want help with?<textarea className="admin-settings-input" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} /></label>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12, color: "#3D4B5C", lineHeight: 1.45, margin: "10px 0" }}>
          <input
            type="checkbox"
            data-testid="request-agent-consent"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            style={{ marginTop: 2 }}
          />
          <span>{AGENT_REQUEST_CONSENT}</span>
        </label>
        {error ? <p style={{ color: "#993C1D", fontSize: 12 }}>{error}</p> : null}
        <button
          type="button"
          className="login-btn"
          data-testid="request-agent-submit"
          disabled={busy}
          onClick={async () => {
            if (!consent) {
              setError("Please agree before sending your request.");
              return;
            }
            setBusy(true);
            setError(null);
            try {
              await createHomeownerAgentRequest({
                name,
                phone,
                email,
                area,
                contact_method: contact,
                best_time: bestTime,
                reason,
                consent,
                home_id: home?.id,
              });
              await onSent();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Unable to send your request.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Send request
        </button>
        <button
          type="button"
          className="login-demo-btn"
          style={{ marginTop: 8 }}
          onClick={() => {
            onClose();
            onInviteInstead?.();
          }}
        >
          Already have an agent? Invite them instead
        </button>
      </div>
    </div>
  );
}
