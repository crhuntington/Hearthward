"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { destinationForProfile, getSessionInfo } from "@/lib/data";
import { isDemoSession } from "@/lib/demo-store";
import { MIN_PASSWORD_LENGTH, passwordChecks, passwordMeetsMinimum, passwordScore } from "@/lib/password";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type ViewState = "loading" | "ready" | "invalid" | "success";

function readHashParams() {
  if (typeof window === "undefined") return new URLSearchParams();
  const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
  return new URLSearchParams(hash);
}

function hasRecoveryHint() {
  if (typeof window === "undefined") return false;
  const query = new URLSearchParams(window.location.search);
  const hash = readHashParams();
  const type = query.get("type") || hash.get("type");
  return Boolean(
    query.get("code") ||
      query.get("token_hash") ||
      hash.get("access_token") ||
      type === "recovery" ||
      type === "invite" ||
      type === "signup",
  );
}

export default function CreatePasswordPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [view, setView] = useState<ViewState>("loading");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const checks = useMemo(() => passwordChecks(password, confirm), [password, confirm]);
  const score = passwordScore(password);
  const canSubmit = checks.every((item) => item.ok);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    async function establishSession() {
      if (!configured || isDemoSession()) {
        if (!cancelled) setView("invalid");
        return;
      }

      const supabase = createClient();
      const query = new URLSearchParams(window.location.search);
      const hash = readHashParams();
      const code = query.get("code");
      const tokenHash = query.get("token_hash");
      const queryType = query.get("type");
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      const recoveryHint = hasRecoveryHint();

      const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
        if (cancelled) return;
        if (event === "PASSWORD_RECOVERY" || ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && session && recoveryHint)) {
          setView("ready");
        }
      });
      unsubscribe = () => authListener.subscription.unsubscribe();

      try {
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        } else if (tokenHash && queryType) {
          const { error: otpError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: queryType as "recovery" | "invite" | "signup" | "email",
          });
          if (otpError) throw otpError;
        } else if (accessToken && refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError) throw sessionError;
        }

        const { data } = await supabase.auth.getSession();
        if (cancelled) return;
        if (data.session) {
          if (recoveryHint) {
            setView("ready");
            return;
          }
          const { data: profile } = await supabase.from("profiles").select("must_change_password").eq("id", data.session.user.id).maybeSingle();
          if (profile?.must_change_password) {
            setView("ready");
            return;
          }
        }
        setView("invalid");
      } catch {
        if (!cancelled) setView("invalid");
      }
    }

    void establishSession();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [configured]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!passwordMeetsMinimum(password)) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (!configured || isDemoSession()) {
      setView("invalid");
      return;
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;

      const { data } = await supabase.auth.getUser();
      if (data.user) {
        try {
          await supabase.from("profiles").update({ must_change_password: false }).eq("id", data.user.id);
        } catch {
          // Column may be absent until migration 006 is applied.
        }
      }

      setView("success");
      const session = await getSessionInfo();
      window.setTimeout(() => {
        router.push(destinationForProfile(session.profile));
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save the new password.");
    } finally {
      setBusy(false);
    }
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
      <div className="login-card">
        {view === "loading" ? (
          <>
            <div className="login-title">Create password</div>
            <div className="login-sub">Checking your invite or reset link…</div>
          </>
        ) : null}

        {view === "invalid" ? (
          <>
            <div className="login-title">This link is no longer valid</div>
            <div className="login-sub">
              The invite or password reset link may have expired, or it was already used. Request a new reset link to continue.
            </div>
            <Link href="/forgot-password" className="login-btn" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
              Request a new reset link
            </Link>
            <p style={{ marginTop: 16, textAlign: "center", fontSize: 13 }}>
              <Link href="/login" style={{ color: "#C4694A", fontWeight: 600 }}>
                Back to sign in
              </Link>
            </p>
          </>
        ) : null}

        {view === "success" ? (
          <>
            <div className="login-title">Password saved</div>
            <div className="login-sub">You are signed in. Taking you to Toft…</div>
          </>
        ) : null}

        {view === "ready" ? (
          <form onSubmit={onSubmit}>
            <div className="login-title">Create your password</div>
            <div className="login-sub">Choose a password with at least {MIN_PASSWORD_LENGTH} characters.</div>
            <div className="login-field">
              <div className="login-field-label">New password</div>
              <input
                className="login-input"
                type="password"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="login-field">
              <div className="login-field-label">Confirm password</div>
              <input
                className="login-input"
                type="password"
                autoComplete="new-password"
                minLength={MIN_PASSWORD_LENGTH}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>
            <div className="password-meter" aria-hidden="true">
              <i style={{ width: `${(score / 4) * 100}%`, background: score < 2 ? "#A33A2A" : score < 3 ? "#B07A12" : "#3F7A3A" }} />
            </div>
            <ul className="password-checklist">
              {checks.map((item) => (
                <li key={item.id} className={item.ok ? "ok" : ""}>
                  {item.ok ? "✓" : "○"} {item.label}
                </li>
              ))}
            </ul>
            {error ? <p style={{ color: "#993C1D", fontSize: 13, marginBottom: 8 }}>{error}</p> : null}
            <button className="login-btn" type="submit" disabled={busy || !canSubmit}>
              {busy ? "Saving…" : "Save password"}
            </button>
            <p style={{ marginTop: 16, textAlign: "center", fontSize: 13 }}>
              <Link href="/login" style={{ color: "#C4694A", fontWeight: 600 }}>
                Back to sign in
              </Link>
            </p>
          </form>
        ) : null}
      </div>
      <div className="login-footer">Toft © 2026</div>
    </main>
  );
}
