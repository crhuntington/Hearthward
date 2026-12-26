"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { isDemoSession } from "@/lib/demo-store";
import { isValidEmail } from "@/lib/password";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const SUCCESS_MESSAGE = "If an account exists for that email, we've sent a password reset link. Check your inbox and spam folder.";

export default function ForgotPasswordPage() {
  const configured = isSupabaseConfigured();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }

    setBusy(true);
    try {
      if (configured && !isDemoSession()) {
        const supabase = createClient();
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmed, {
          redirectTo: `${window.location.origin}/create-password`,
        });
        if (resetError && /network|fetch|failed to fetch/i.test(resetError.message)) {
          setError("Unable to send a reset link right now. Check your connection and try again.");
          return;
        }
      }
      setNotice(SUCCESS_MESSAGE);
    } catch {
      setError("Unable to send a reset link right now. Check your connection and try again.");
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
      <form className="login-card" onSubmit={onSubmit}>
        <div className="login-title">Forgot password</div>
        <div className="login-sub">Enter the email on your Toft account and we will send a reset link.</div>
        <div className="login-field">
          <div className="login-field-label">Email address</div>
          <input
            className="login-input"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>
        {error ? <p style={{ color: "#993C1D", fontSize: 13, marginBottom: 8 }}>{error}</p> : null}
        {notice ? <p style={{ color: "#3B6D11", fontSize: 13, marginBottom: 8, lineHeight: 1.5 }}>{notice}</p> : null}
        <button className="login-btn" type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send reset link"}
        </button>
        <p style={{ marginTop: 16, textAlign: "center", fontSize: 13 }}>
          <Link href="/login" style={{ color: "#C4694A", fontWeight: 600 }}>
            Back to sign in
          </Link>
        </p>
      </form>
      <div className="login-footer">Toft © 2026</div>
    </main>
  );
}
