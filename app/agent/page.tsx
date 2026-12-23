"use client";

import { FormEvent, useEffect, useState } from "react";
import { Field, inputClass } from "@/components/Field";
import { PageHeader } from "@/components/PageHeader";
import { createAgentInvite, loadAgentBundle } from "@/lib/data";
import type { AgentBundle, AgentInvite } from "@/lib/types";

export default function AgentPage() {
  const [bundle, setBundle] = useState<AgentBundle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  async function reload() {
    try {
      setBundle(await loadAgentBundle());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load the agent portal.");
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  async function copyInvite(invite: AgentInvite) {
    const url = `${window.location.origin}/signup?invite=${invite.invite_token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(invite.id);
    } catch {
      window.prompt("Copy this invite link", url);
      setCopied(invite.id);
    }
  }

  if (error) return <p className="p-5 text-sm text-[#993C1D]">{error}</p>;
  if (!bundle) return <p className="p-5 text-sm text-muted">Loading clients…</p>;

  return (
    <div>
      <PageHeader
        title="Agent Portal"
        subtitle={bundle.profile.company || bundle.profile.full_name || "Your clients"}
        action={
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="min-h-11 rounded-lg bg-white/10 px-3 text-xs font-semibold"
          >
            Add client
          </button>
        }
      />

      <div className="px-5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-muted">
        Connected homeowners
      </div>
      <div className="space-y-2 px-3.5">
        {bundle.clients.map((client) => (
          <article key={client.home.id} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="text-sm font-semibold text-slate">{client.owner?.full_name ?? "Homeowner"}</div>
            <div className="text-[12px] text-muted">
              {[client.home.address, client.home.city, client.home.state].filter(Boolean).join(", ")}
            </div>
            <div className="mt-1 text-[11px] text-muted">{client.owner?.email}</div>
          </article>
        ))}
        {bundle.clients.length === 0 ? (
          <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-muted">
            No connected homeowners yet. Send an invite to get started.
          </p>
        ) : null}
      </div>

      <div className="px-5 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wide text-muted">Invites</div>
      <div className="space-y-2 px-3.5 pb-6">
        {bundle.invites.map((invite) => (
          <article key={invite.id} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-slate">{invite.homeowner_name || "New client"}</div>
                <div className="text-[12px] text-muted">{invite.homeowner_email}</div>
                <div className="text-[11px] text-muted">{invite.home_address}</div>
              </div>
              <span className="rounded-full bg-offwhite px-2 py-0.5 text-[11px] font-medium capitalize text-slate">
                {invite.status}
              </span>
            </div>
            <button
              type="button"
              onClick={() => copyInvite(invite)}
              className="mt-3 min-h-11 w-full rounded-xl bg-terracotta py-2 text-sm font-semibold text-white"
            >
              {copied === invite.id ? "Invite link copied" : "Copy invite link"}
            </button>
          </article>
        ))}
        {bundle.invites.length === 0 ? (
          <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-muted">No invites yet.</p>
        ) : null}
      </div>

      {showForm ? (
        <InviteForm
          onClose={() => setShowForm(false)}
          onCreated={async (invite) => {
            setShowForm(false);
            await reload();
            await copyInvite(invite);
          }}
        />
      ) : null}
    </div>
  );
}

function InviteForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (invite: AgentInvite) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const invite = await createAgentInvite({
        homeownerName: name,
        homeownerEmail: email,
        homeAddress: address,
      });
      await onCreated(invite);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the invite.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40">
      <form onSubmit={submit} className="w-full max-w-lg rounded-t-2xl bg-offwhite p-5">
        <h2 className="text-lg font-semibold">Add client / create invite</h2>
        <div className="mt-3 space-y-2">
          <Field label="Homeowner name">
            <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Homeowner email">
            <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Home address">
            <input className={inputClass} value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
        </div>
        {error ? <p className="mt-2 text-sm text-[#993C1D]">{error}</p> : null}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-white py-3 text-sm font-semibold">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-terracotta py-3 text-sm font-semibold text-white">
            {busy ? "Creating…" : "Create invite"}
          </button>
        </div>
      </form>
    </div>
  );
}
