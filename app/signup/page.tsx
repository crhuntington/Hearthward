"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { previewInvite, signUpWithPassword } from "@/lib/data";
import { setPendingInviteToken } from "@/lib/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { InvitePreview, Role } from "@/lib/types";

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="login-screen" />}>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const inviteToken = params.get("invite");
  const configured = isSupabaseConfigured();
  const [role, setRole] = useState<Role>("homeowner");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!inviteToken) return;
    setPendingInviteToken(inviteToken);
    previewInvite(inviteToken).then((result) => {
      if (!result) return;
      setInvite(result);
      setRole("homeowner");
      if (result.homeowner_name) setFullName(result.homeowner_name);
      if (result.homeowner_email) setEmail(result.homeowner_email);
    });
  }, [inviteToken]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!configured) {
      setError("Supabase keys are not set yet. Use Demo Mode from the login screen.");
      return;
    }
    setBusy(true);
    try {
      const result = await signUpWithPassword({ email, password, fullName, role, inviteToken });
      if (result.session) router.push("/onboarding");
      else setNotice("Check your email to confirm the account, then sign in.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create the account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <div className="login-logo">
        <span className="login-logo-title">Toft</span>
      </div>
      <form className="login-card" onSubmit={onSubmit}>
        <div className="login-title">Create your account</div>
        {invite ? (
          <p style={{ fontSize: 13, background: "#FFF7F5", padding: 10, borderRadius: 10 }}>
            {invite.agent_name ?? "Your agent"} invited you to Toft{invite.home_address ? ` for ${invite.home_address}` : ""}.
          </p>
        ) : (
          <div className="login-sub">Choose a role, then create your login.</div>
        )}
        <div className="login-role-row">
          {(["homeowner", "agent", "lender"] as Role[]).map((item) => (
            <button key={item} type="button" className={`login-role-btn ${role === item ? "sel" : ""}`} onClick={() => setRole(item)}>
              <span className="login-role-label">{item}</span>
            </button>
          ))}
        </div>
        <input className="login-input" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} type="password" minLength={8} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error ? <p style={{ color: "#993C1D", fontSize: 13, marginTop: 8 }}>{error}</p> : null}
        {notice ? <p style={{ color: "#3B6D11", fontSize: 13, marginTop: 8 }}>{notice}</p> : null}
        <button className="login-btn" type="submit" disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </button>
        <p style={{ marginTop: 16, textAlign: "center", fontSize: 13 }}>
          Already have an account?{" "}
          <Link href="/login" style={{ color: "#C4694A", fontWeight: 600 }}>
            Sign in
          </Link>
        </p>
      </form>
    </main>
  );
}
