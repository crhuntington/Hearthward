"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { destinationForProfile, getSessionInfo, previewInvite, signUpWithPassword } from "@/lib/data";
import { setPendingInviteToken } from "@/lib/demo-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { InvitePreview } from "@/lib/types";

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate" />}>
      <SignupForm />
    </Suspense>
  );
}

function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const inviteToken = params.get("invite");
  const configured = isSupabaseConfigured();
  const [role, setRole] = useState<"homeowner" | "agent">(inviteToken ? "homeowner" : "homeowner");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSessionInfo().then((session) => {
      if (session.profile) router.replace(destinationForProfile(session.profile));
    });
  }, [router]);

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
      setError("Supabase keys are not set yet. Use Try Demo Mode from the login screen.");
      return;
    }
    setBusy(true);
    try {
      const result = await signUpWithPassword({
        email,
        password,
        fullName,
        role,
        inviteToken,
      });
      if (result.session) {
        router.push("/onboarding");
      } else {
        setNotice("Check your email to confirm the account, then sign in.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create the account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="safe-top mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center overflow-x-hidden bg-slate px-5 py-8">
      <div className="mb-6 flex flex-col items-center text-center">
        <Logo light />
        <p className="mt-3 text-sm text-white/60">Create your Toft account</p>
      </div>
      <form onSubmit={onSubmit} className="rounded-2xl bg-offwhite p-5 shadow-xl">
        <h1 className="text-xl font-semibold text-slate">Get started</h1>
        {invite ? (
          <p className="mt-2 rounded-xl bg-[#FFF7F5] px-3 py-2 text-sm text-slate">
            {invite.agent_name ?? "Your agent"} invited you to Toft
            {invite.home_address ? ` for ${invite.home_address}` : ""}.
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">Choose Homeowner or Agent, then create your login.</p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setRole("homeowner")}
            className={`rounded-xl border px-3 py-3 text-sm font-medium ${
              role === "homeowner" ? "border-terracotta bg-white" : "border-black/10 bg-[#EDE9E2] text-muted"
            }`}
          >
            Homeowner
          </button>
          <button
            type="button"
            onClick={() => setRole("agent")}
            className={`rounded-xl border px-3 py-3 text-sm font-medium ${
              role === "agent" ? "border-terracotta bg-white" : "border-black/10 bg-[#EDE9E2] text-muted"
            }`}
          >
            Agent
          </button>
        </div>
        <label className="mt-4 block text-xs font-medium text-slate">
          Full name
          <input
            className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:border-terracotta"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </label>
        <label className="mt-3 block text-xs font-medium text-slate">
          Email address
          <input
            className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:border-terracotta"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="mt-3 block text-xs font-medium text-slate">
          Password
          <input
            className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:border-terracotta"
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error ? <p className="mt-3 text-sm text-[#993C1D]">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm text-[#3B6D11]">{notice}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="mt-4 w-full rounded-xl bg-terracotta py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Creating account…" : "Create account"}
        </button>
        <p className="mt-4 text-center text-sm text-muted">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-terracotta">
            Sign in
          </Link>
        </p>
      </form>
    </main>
  );
}
