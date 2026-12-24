"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { InstallModal } from "@/components/InstallPanel";
import { destinationForProfile, enterDemo, signInWithPassword } from "@/lib/data";
import { portalPath } from "@/lib/portal-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { DemoRole } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [role, setRole] = useState<DemoRole>("homeowner");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!configured) {
      enterDemo(role);
      router.push(portalPath(role));
      return;
    }
    setBusy(true);
    try {
      const session = await signInWithPassword(email, password, role);
      router.push(destinationForProfile(session.profile));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  function startDemo(nextRole: DemoRole) {
    enterDemo(nextRole);
    router.push(portalPath(nextRole));
  }

  return (
    <main className="login-screen">
      <div className="login-logo">
        <div className="login-logo-mark">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5">
            <path d="M5 12l-2 0l9 -9l9 9l-2 0M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6" />
          </svg>
        </div>
        <span className="login-logo-title">Toft</span>
      </div>
      <div className="login-tagline">Your home, always looked after.</div>
      <form className="login-card" onSubmit={onSubmit}>
        <div className="login-title">Welcome back</div>
        <div className="login-sub">Sign in to your account. Choose your role to get started.</div>
        <div className="login-role-row">
          <RoleButton id="role-homeowner" selected={role === "homeowner"} onClick={() => setRole("homeowner")} label="Homeowner" />
          <RoleButton id="role-agent" selected={role === "agent"} onClick={() => setRole("agent")} label="Real Estate Agent" />
          <RoleButton id="role-lender" selected={role === "lender"} onClick={() => setRole("lender")} label="Mortgage Lender" />
          <RoleButton id="role-admin" selected={role === "admin"} onClick={() => setRole("admin")} label="Admin" admin />
        </div>
        <div className="login-field">
          <div className="login-field-label">Email address</div>
          <input className="login-input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required={configured} />
        </div>
        <div className="login-field">
          <div className="login-field-label">Password</div>
          <input className="login-input" type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required={configured} />
        </div>
        {error ? <p style={{ color: "#993C1D", fontSize: 13, marginBottom: 8 }}>{error}</p> : null}
        <button className="login-btn" type="submit" disabled={busy}>
          {busy ? "Signing in…" : configured ? "Sign in" : `Continue as ${role}`}
        </button>
        <div className="login-demo-row">
          <button type="button" className="login-demo-btn" onClick={() => startDemo("homeowner")}>
            Demo: Homeowner
          </button>
          <button type="button" className="login-demo-btn" onClick={() => startDemo("agent")}>
            Demo: Agent
          </button>
          <button type="button" className="login-demo-btn" onClick={() => startDemo("lender")}>
            Demo: Lender
          </button>
          <button type="button" className="login-demo-btn" style={{ background: "#22303E", color: "#fff", borderColor: "#22303E" }} onClick={() => startDemo("admin")}>
            Demo: Admin
          </button>
        </div>
        <p style={{ marginTop: 16, textAlign: "center", fontSize: 13, color: "#8C8478" }}>
          New to Toft?{" "}
          <Link href="/signup" style={{ color: "#C4694A", fontWeight: 600 }}>
            Create an account
          </Link>
        </p>
        <button type="button" className="login-demo-btn" style={{ width: "100%", marginTop: 10 }} onClick={() => setInstallOpen(true)}>
          Install on Phone / QR Code
        </button>
      </form>
      <div className="login-footer">Toft © 2026</div>
      <InstallModal open={installOpen} onClose={() => setInstallOpen(false)} />
    </main>
  );
}

function RoleButton({
  id,
  selected,
  onClick,
  label,
  admin,
}: {
  id: string;
  selected: boolean;
  onClick: () => void;
  label: string;
  admin?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      className={`login-role-btn ${selected ? "sel" : ""}`}
      onClick={onClick}
      style={admin ? { borderColor: "rgba(34,48,62,.3)", background: selected ? "#22303E" : "#22303E" } : undefined}
    >
      <span className="login-role-label" style={admin ? { color: "#fff" } : undefined}>
        {label}
      </span>
    </button>
  );
}
