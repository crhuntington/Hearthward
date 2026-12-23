"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { destinationForProfile, enterDemo, getSessionInfo, signInWithPassword } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const [role, setRole] = useState<"homeowner" | "agent">("homeowner");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getSessionInfo().then((session) => {
      if (session.profile) router.replace(destinationForProfile(session.profile));
    });
  }, [router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!configured) {
      setError("Supabase keys are not set yet. Use Try Demo Mode to explore Toft immediately.");
      return;
    }
    setBusy(true);
    try {
      const session = await signInWithPassword(email, password);
      router.push(destinationForProfile(session.profile));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  function startDemo(nextRole: "homeowner" | "agent") {
    enterDemo(nextRole);
    router.push(nextRole === "agent" ? "/agent" : "/dashboard");
  }

  return (
    <main className="safe-top mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center overflow-x-hidden bg-slate px-5 py-8">
      <div className="mb-6 flex flex-col items-center text-center">
        <Logo light />
        <p className="mt-3 text-sm text-white/60">Your home, always looked after.</p>
      </div>
      <form onSubmit={onSubmit} className="rounded-2xl bg-offwhite p-5 shadow-xl">
        <h1 className="text-xl font-semibold text-slate">Welcome back</h1>
        <p className="mt-1 text-sm text-muted">Sign in to your account. Choose your role to get started.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <RoleButton selected={role === "homeowner"} onClick={() => setRole("homeowner")} label="Homeowner" />
          <RoleButton selected={role === "agent"} onClick={() => setRole("agent")} label="Real Estate Agent" />
        </div>
        <label className="mt-4 block text-xs font-medium text-slate">
          Email address
          <input
            className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:border-terracotta"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </label>
        <label className="mt-3 block text-xs font-medium text-slate">
          Password
          <input
            className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm outline-none focus:border-terracotta"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
          />
        </label>
        {error ? <p className="mt-3 text-sm text-[#993C1D]">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="mt-4 w-full rounded-xl bg-terracotta py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <button
          type="button"
          onClick={() => startDemo(role)}
          className="mt-2 w-full rounded-xl border border-terracotta/30 bg-white py-3 text-sm font-semibold text-terracotta"
        >
          Try Demo Mode
        </button>
        <p className="mt-4 text-center text-sm text-muted">
          New to Toft?{" "}
          <Link href="/signup" className="font-semibold text-terracotta">
            Create an account
          </Link>
        </p>
      </form>
    </main>
  );
}

function RoleButton({
  selected,
  onClick,
  label,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-3 py-3 text-sm font-medium ${
        selected ? "border-terracotta bg-white text-slate" : "border-black/10 bg-[#EDE9E2] text-muted"
      }`}
    >
      {label}
    </button>
  );
}
