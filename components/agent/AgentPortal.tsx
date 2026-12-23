"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { InstallModal } from "@/components/InstallPanel";
import { QrBlock } from "@/components/QrBlock";
import { inviteUrl } from "@/lib/app-url";
import {
  createAgentInvite,
  loadAgentBundle,
  sendBroadcast,
  sendThreadReply,
  signOutEverywhere,
  switchPortal,
  updateProfile,
} from "@/lib/data";
import { initials } from "@/lib/money";
import type { AgentBundle, AgentInvite, DemoRole } from "@/lib/types";

type Tab = "dashboard" | "clients" | "messages" | "broadcast" | "partners" | "profile" | "subscription";

export function AgentPortal() {
  const router = useRouter();
  const [bundle, setBundle] = useState<AgentBundle | null>(null);
  const [tab, setTab] = useState<Tab>("dashboard");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [created, setCreated] = useState<AgentInvite | null>(null);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [broadcastTitle, setBroadcastTitle] = useState("Seasonal maintenance reminder");
  const [broadcastBody, setBroadcastBody] = useState("Time to replace HVAC filters and test smoke detectors.");
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    try {
      const next = await loadAgentBundle();
      setBundle(next);
      setThreadId((current) => current ?? next.messages[0]?.id ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load the agent portal.");
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  if (error) return <p style={{ padding: 20 }}>{error}</p>;
  if (!bundle) return <p style={{ padding: 20, color: "#8C8478" }}>Loading agent portal…</p>;

  const thread = bundle.messages.find((item) => item.id === threadId) ?? bundle.messages[0];
  const titles: Record<Tab, string> = {
    dashboard: "Dashboard",
    clients: "Clients",
    messages: "Messages",
    broadcast: "Broadcast",
    partners: "Partners",
    profile: "Profile",
    subscription: "Subscription",
  };

  return (
    <div className="agent-portal">
      <aside className="agent-sidebar">
        <div className="agent-sidebar-logo">
          <div className="agent-sidebar-logo-row">
            <div className="agent-sidebar-logo-mark">⌂</div>
            <div>
              <div className="agent-sidebar-logo-name">Toft</div>
              <div className="agent-sidebar-logo-sub">Agent Portal</div>
            </div>
          </div>
        </div>
        <nav className="agent-nav">
          {(Object.keys(titles) as Tab[]).map((id) => (
            <button key={id} type="button" className={`agent-nav-item ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
              {titles[id]}
              {id === "clients" ? <span className="agent-nav-badge">{bundle.clients.length}</span> : null}
              {id === "messages" ? <span className="agent-nav-badge">{bundle.messages.filter((item) => item.unread).length}</span> : null}
            </button>
          ))}
        </nav>
        <div className="agent-sidebar-footer">
          <div className="agent-sidebar-user">
            <div className="agent-sidebar-av">{initials(bundle.profile.full_name, "JM")}</div>
            <div>
              <div className="agent-sidebar-name">{bundle.profile.full_name}</div>
              <div className="agent-sidebar-role">{bundle.profile.company}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await signOutEverywhere();
              router.push("/login");
            }}
            style={{ marginTop: 12, width: "100%", background: "rgba(255,255,255,.07)", border: ".5px solid rgba(255,255,255,.1)", borderRadius: 7, padding: 7, fontSize: 12, color: "rgba(255,255,255,.5)" }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <div className="agent-main">
        <div className="agent-topbar">
          <div className="agent-topbar-title">{titles[tab]}</div>
          <button type="button" className="agent-topbar-btn" onClick={() => setInviteOpen(true)}>
            + Add Client
          </button>
        </div>
        <div className="agent-content">
          {tab === "dashboard" ? (
            <div className="agent-tab-view active">
              <div className="agent-stat-grid">
                <Stat label="Total clients" value={String(bundle.clients.length)} sub="Connected homes" />
                <Stat label="Pending invites" value={String(bundle.invites.filter((item) => item.status === "pending").length)} sub="Waiting to join" />
                <Stat label="Unread messages" value={String(bundle.messages.filter((item) => item.unread).length)} sub="Need a reply" />
                <Stat label="Broadcasts" value={String(bundle.broadcasts.length)} sub="Sent to clients" />
              </div>
              <div className="agent-card">
                <div className="agent-card-header">
                  <span className="agent-card-title">Recent activity</span>
                </div>
                {bundle.messages.map((item) => (
                  <button key={item.id} type="button" className="msg-item" onClick={() => { setTab("messages"); setThreadId(item.id); }} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
                    <div className="msg-av">{item.initials}</div>
                    <div>
                      <div className="msg-subject">{item.name}</div>
                      <div className="msg-preview">{item.preview}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {tab === "clients" ? (
            <div className="agent-tab-view active">
              {bundle.clients.map((client) => (
                <div key={client.home.id} className="agent-card" style={{ padding: 16, marginBottom: 10 }}>
                  <div className="client-name">{client.owner?.full_name ?? "Homeowner"}</div>
                  <div className="client-addr">{[client.home.address, client.home.city, client.home.state].filter(Boolean).join(", ")}</div>
                </div>
              ))}
              <div className="agent-section-title">Invites</div>
              {bundle.invites.map((invite) => (
                <InviteCard key={invite.id} invite={invite} />
              ))}
            </div>
          ) : null}

          {tab === "messages" ? (
            <div className="agent-tab-view active">
              <div className="agent-card" style={{ display: "grid", gridTemplateColumns: "minmax(180px, 280px) 1fr", minHeight: 420 }}>
                <div>
                  {bundle.messages.map((item) => (
                    <button key={item.id} type="button" className="msg-item" onClick={() => setThreadId(item.id)} style={{ width: "100%", background: thread?.id === item.id ? "#FFF9F7" : "transparent", border: "none", textAlign: "left" }}>
                      <div className="msg-av">{item.initials}</div>
                      <div>
                        <div className="msg-subject">{item.name}</div>
                        <div className="msg-preview">{item.preview}</div>
                      </div>
                    </button>
                  ))}
                </div>
                <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                  {(thread?.messages ?? []).map((message, index) => (
                    <div key={index} style={{ alignSelf: message.from === "me" ? "flex-end" : "flex-start", background: message.from === "me" ? "#C4694A" : "#F7F4EF", color: message.from === "me" ? "#fff" : "#22303E", borderRadius: 12, padding: "8px 10px", maxWidth: "80%", fontSize: 13 }}>
                      {message.body}
                    </div>
                  ))}
                  <form
                    onSubmit={async (event) => {
                      event.preventDefault();
                      if (!thread || !reply.trim()) return;
                      await sendThreadReply(thread.id, reply.trim());
                      setReply("");
                      await reload();
                    }}
                    style={{ marginTop: "auto", display: "flex", gap: 8 }}
                  >
                    <input className="login-input" value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply" />
                    <button type="submit" className="agent-topbar-btn">
                      Send
                    </button>
                  </form>
                </div>
              </div>
            </div>
          ) : null}

          {tab === "broadcast" ? (
            <div className="agent-tab-view active">
              <div className="agent-two-col">
                <div className="agent-card" style={{ padding: 16 }}>
                  <div className="agent-card-title">Compose</div>
                  <input className="login-input" style={{ marginTop: 8 }} value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} />
                  <textarea className="caf-textarea" style={{ marginTop: 8 }} value={broadcastBody} onChange={(e) => setBroadcastBody(e.target.value)} />
                  <button
                    type="button"
                    className="agent-topbar-btn"
                    style={{ marginTop: 8 }}
                    onClick={async () => {
                      await sendBroadcast({ title: broadcastTitle, body: broadcastBody, audience: "All clients" });
                      await reload();
                    }}
                  >
                    Send broadcast
                  </button>
                </div>
                <div className="agent-card" style={{ padding: 16 }}>
                  <div className="agent-card-title">Homeowner preview</div>
                  <div className="agent-post" style={{ marginTop: 10 }}>
                    <div className="avatar" style={{ width: 30, height: 30, fontSize: 11 }}>
                      {initials(bundle.profile.full_name, "JM")}
                    </div>
                    <div>
                      <div className="post-text">{broadcastBody}</div>
                      <div className="post-time">Just now</div>
                    </div>
                  </div>
                  {bundle.broadcasts.map((item) => (
                    <div key={item.id} className="broadcast-card">
                      <div className="broadcast-info">
                        <div className="broadcast-title">{item.title}</div>
                        <div className="broadcast-meta">{item.audience}</div>
                      </div>
                      <span className="broadcast-status bs-sent">{item.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {tab === "partners" ? (
            <div className="agent-tab-view active">
              <div className="agent-card">
                <table className="client-table">
                  <thead>
                    <tr>
                      <th>Contractor</th>
                      <th>Category</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bundle.partners.map((partner) => (
                      <tr key={partner.id}>
                        <td>
                          <div className="client-name">{partner.name}</div>
                          <div className="client-addr">{partner.phone}</div>
                        </td>
                        <td>{partner.category}</td>
                        <td>Active</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === "profile" ? (
            <div className="agent-tab-view active">
              <ProfileForm
                name={bundle.profile.full_name ?? ""}
                company={bundle.profile.company ?? ""}
                phone={bundle.profile.phone ?? ""}
                onSave={async (input) => {
                  await updateProfile({ full_name: input.name, company: input.company, phone: input.phone });
                  await reload();
                }}
              />
              <div className="agent-card" style={{ padding: 16, marginTop: 16 }}>
                <div className="agent-card-title">Brand preview</div>
                <div className="agent-card" style={{ marginTop: 10 }}>
                  <div className="agent-card-label">
                    <span>YOUR AGENT</span>
                  </div>
                  <div className="agent-card-body">
                    <div className="agent-name">{bundle.profile.full_name}</div>
                    <div className="agent-meta">{bundle.profile.company}</div>
                  </div>
                </div>
                <div className="portal-switch" style={{ marginTop: 12 }}>
                  {(["homeowner", "agent", "lender"] as DemoRole[]).map((role) => (
                    <button
                      key={role}
                      type="button"
                      className={role === "agent" ? "sel" : ""}
                      onClick={() => {
                        switchPortal(role);
                        router.push(role === "agent" ? "/agent" : role === "lender" ? "/lender" : "/dashboard");
                      }}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {tab === "subscription" ? (
            <div className="agent-tab-view active">
              <div className="agent-card" style={{ padding: 20 }}>
                <div className="agent-card-title">Growth plan</div>
                <p style={{ fontSize: 13, color: "#8C8478", marginTop: 8 }}>Display only. Billing is deferred for this release.</p>
                <div className="agent-stat-val" style={{ marginTop: 12 }}>
                  $0 due today
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {inviteOpen ? (
        <InviteForm
          onClose={() => setInviteOpen(false)}
          onCreated={async (invite) => {
            setInviteOpen(false);
            setCreated(invite);
            await reload();
          }}
        />
      ) : null}
      {created ? <InstallModal open url={inviteUrl(created.invite_token)} title="Share this invite" onClose={() => setCreated(null)} /> : null}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="agent-stat-card">
      <div className="agent-stat-label">{label}</div>
      <div className="agent-stat-val">{value}</div>
      <div className="agent-stat-sub up">{sub}</div>
    </div>
  );
}

function InviteCard({ invite }: { invite: AgentInvite }) {
  const [open, setOpen] = useState(false);
  const url = typeof window === "undefined" ? `/signup?invite=${invite.invite_token}` : inviteUrl(invite.invite_token);
  return (
    <div className="agent-card" style={{ padding: 16, marginBottom: 10 }}>
      <div className="client-name">{invite.homeowner_name}</div>
      <div className="client-addr">{invite.homeowner_email}</div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button type="button" className="agent-topbar-btn" onClick={() => navigator.clipboard.writeText(url)}>
          Copy invite link
        </button>
        <button type="button" className="pill-btn" onClick={() => setOpen(true)}>
          Show QR
        </button>
      </div>
      {open ? (
        <div style={{ marginTop: 12 }}>
          <QrBlock value={url} />
        </div>
      ) : null}
    </div>
  );
}

function InviteForm({ onClose, onCreated }: { onClose: () => void; onCreated: (invite: AgentInvite) => Promise<void> }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const invite = await createAgentInvite({ homeownerName: name, homeownerEmail: email, homeAddress: address });
    await onCreated(invite);
  }
  return (
    <div className="install-modal" onClick={onClose}>
      <form className="install-card" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h2>Add client</h2>
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Homeowner name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} placeholder="Home address" value={address} onChange={(e) => setAddress(e.target.value)} />
        <button type="submit" className="login-btn">
          Create invite
        </button>
      </form>
    </div>
  );
}

function ProfileForm({
  name,
  company,
  phone,
  onSave,
}: {
  name: string;
  company: string;
  phone: string;
  onSave: (input: { name: string; company: string; phone: string }) => Promise<void>;
}) {
  const [fullName, setFullName] = useState(name);
  const [org, setOrg] = useState(company);
  const [tel, setTel] = useState(phone);
  return (
    <div className="agent-card" style={{ padding: 16 }}>
      <input className="login-input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
      <input className="login-input" style={{ marginTop: 8 }} value={org} onChange={(e) => setOrg(e.target.value)} />
      <input className="login-input" style={{ marginTop: 8 }} value={tel} onChange={(e) => setTel(e.target.value)} />
      <button type="button" className="login-btn" onClick={() => onSave({ name: fullName, company: org, phone: tel })}>
        Save profile
      </button>
    </div>
  );
}
