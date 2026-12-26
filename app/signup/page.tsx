"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { enterDemo, joinHousehold, previewHousehold, previewInvite, signUpWithPassword } from "@/lib/data";
import { setPendingInviteToken } from "@/lib/demo-store";
import { writePendingHousehold } from "@/lib/local-store";
import { MIN_PASSWORD_LENGTH, passwordMeetsMinimum, passwordScore } from "@/lib/password";
import { sanitizePublicRole } from "@/lib/roles";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { LegalLinks } from "@/components/LegalLinks";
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
  const householdCode = params.get("household") || params.get("invite_code");
  const configured = isSupabaseConfigured();
  const [role, setRole] = useState<Role>("homeowner");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [household, setHousehold] = useState<{ code: string; address: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const score = passwordScore(password);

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

  useEffect(() => {
    if (!householdCode) return;
    writePendingHousehold(householdCode);
    previewHousehold(householdCode).then((result) => {
      if (result) {
        setHousehold(result);
        setRole("homeowner");
      }
    });
  }, [householdCode]);

  async function finishDemo() {
    enterDemo(role, { onboarding: true, fullName, email });
    if (householdCode) await joinHousehold(householdCode);
    router.push("/onboarding");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!terms) {
      setError("Please agree to the Terms of Service and Privacy Policy.");
      return;
    }
    if (!passwordMeetsMinimum(password)) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (!configured) {
      await finishDemo();
      return;
    }
    setBusy(true);
    try {
      if (householdCode) writePendingHousehold(householdCode);
      const result = await signUpWithPassword({ email, password, fullName, role: sanitizePublicRole(role), inviteToken });
      if (householdCode) await joinHousehold(householdCode);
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
        {household ? (
          <p style={{ fontSize: 13, background: "#FFF7F5", padding: 10, borderRadius: 10 }}>
            Joining household {household.code}
            {household.address ? ` · ${household.address}` : ""}
          </p>
        ) : null}
        {invite ? (
          <p style={{ fontSize: 13, background: "#FFF7F5", padding: 10, borderRadius: 10 }}>
            {invite.agent_name ?? "Your agent"} invited you to Toft{invite.home_address ? ` for ${invite.home_address}` : ""}.
          </p>
        ) : (
          <div className="login-sub">Choose a role, then create your login.</div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
          <button type="button" className="pill-btn" onClick={() => void finishDemo()}>
            Continue with Google
          </button>
          <button type="button" className="pill-btn" onClick={() => void finishDemo()}>
            Continue with Apple
          </button>
        </div>
        <div className="login-role-row">
          {(["homeowner", "agent", "lender"] as Role[]).map((item) => (
            <button key={item} type="button" className={`login-role-btn ${role === item ? "sel" : ""}`} onClick={() => setRole(item)}>
              <span className="login-role-label">{item}</span>
            </button>
          ))}
        </div>
        <input className="login-input" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="login-input" style={{ marginTop: 8 }} type="password" minLength={MIN_PASSWORD_LENGTH} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <div style={{ height: 4, borderRadius: 2, background: "#E4DED4", marginTop: 8, overflow: "hidden" }}>
          <i style={{ display: "block", height: "100%", width: `${(score / 4) * 100}%`, background: score < 2 ? "#A33A2A" : score < 3 ? "#B07A12" : "#3F7A3A" }} />
        </div>
        <div style={{ fontSize: 12, color: "#8C8478", marginTop: 4 }}>
          {password.length < MIN_PASSWORD_LENGTH ? "Use 12+ characters with a letter and a number or symbol." : ["", "Weak", "Okay", "Strong", "Very strong"][score]}
        </div>
        <label style={{ display: "flex", gap: 8, marginTop: 10, fontSize: 13 }}>
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          I agree to the <Link href="/terms">Terms of Use</Link> and <Link href="/privacy">Privacy Policy</Link>.
        </label>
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
        <LegalLinks />
      </form>
    </main>
  );
}
