"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Logo } from "@/components/Logo";
import { Toggle } from "@/components/Toggle";
import { HOME_SYSTEMS, SYSTEM_CATEGORIES, templatesForSystems } from "@/lib/catalog";
import {
  completeAgentOnboarding,
  completeHomeownerOnboarding,
  destinationForProfile,
  getSessionInfo,
} from "@/lib/data";
import type { Profile } from "@/lib/types";

export default function OnboardingPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    getSessionInfo().then((session) => {
      if (!session.profile) {
        router.replace("/login");
        return;
      }
      if (session.profile.onboarding_completed) {
        router.replace(destinationForProfile(session.profile));
        return;
      }
      setProfile(session.profile);
    });
  }, [router]);

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-offwhite text-sm text-muted">
        Preparing onboarding…
      </div>
    );
  }

  if (profile.role === "agent") {
    return <AgentOnboarding profile={profile} />;
  }

  return <HomeownerOnboarding profile={profile} />;
}

function AgentOnboarding({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [company, setCompany] = useState(profile.company ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await completeAgentOnboarding({ fullName, company, phone });
      router.push("/agent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="safe-top mx-auto min-h-screen w-full max-w-lg overflow-x-hidden bg-offwhite px-5 py-8">
      <Logo />
      <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-terracotta">Agent setup</p>
      <h1 className="mt-2 text-2xl font-semibold text-slate">How your clients will see you</h1>
      <p className="mt-2 text-sm text-muted">Add your name and brokerage, then open the Agent Portal.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-3 rounded-2xl bg-white p-4 shadow-sm">
        <Field label="Full name" value={fullName} onChange={setFullName} required />
        <Field label="Brokerage" value={company} onChange={setCompany} required />
        <Field label="Phone" value={phone} onChange={setPhone} />
        {error ? <p className="text-sm text-[#993C1D]">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-terracotta py-3 text-sm font-semibold text-white"
        >
          {busy ? "Saving…" : "Enter Agent Portal"}
        </button>
      </form>
    </main>
  );
}

function HomeownerOnboarding({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [homeName, setHomeName] = useState("My home");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [yearBuilt, setYearBuilt] = useState("");
  const [sqft, setSqft] = useState("");
  const [homeType, setHomeType] = useState("Single family");
  const [enabled, setEnabled] = useState<Record<string, boolean>>(
    Object.fromEntries(HOME_SYSTEMS.map((item) => [item.key, item.defaultEnabled])),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const enabledKeys = useMemo(
    () => HOME_SYSTEMS.filter((item) => enabled[item.key]).map((item) => item.key),
    [enabled],
  );
  const taskCount = templatesForSystems(enabledKeys).length;

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      await completeHomeownerOnboarding({
        fullName,
        phone,
        homeName,
        address,
        city,
        state,
        zip,
        yearBuilt: yearBuilt ? Number(yearBuilt) : null,
        sqft: sqft ? Number(sqft) : null,
        homeType,
        enabledKeys,
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your home.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="safe-top mx-auto min-h-screen w-full max-w-lg overflow-x-hidden bg-offwhite px-5 py-8">
      <Logo />
      <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-terracotta">
        Step {step + 1} of 3
      </p>
      {step === 0 ? (
        <section>
          <h1 className="mt-2 text-2xl font-semibold text-slate">Welcome to Toft</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Confirm your details, tell us about the house, and we will build a seasonal maintenance schedule.
          </p>
          <div className="mt-5 space-y-3 rounded-2xl bg-white p-4">
            <Field label="Full name" value={fullName} onChange={setFullName} required />
            <Field label="Phone" value={phone} onChange={setPhone} />
          </div>
          <button
            type="button"
            onClick={() => setStep(1)}
            className="mt-5 w-full rounded-xl bg-terracotta py-3 text-sm font-semibold text-white"
          >
            Continue
          </button>
        </section>
      ) : null}

      {step === 1 ? (
        <section>
          <h1 className="mt-2 text-2xl font-semibold text-slate">Is this your home?</h1>
          <p className="mt-2 text-sm text-muted">These details seed your home profile and maintenance plan.</p>
          <div className="mt-5 space-y-3 rounded-2xl bg-white p-4">
            <Field label="What do you call it?" value={homeName} onChange={setHomeName} />
            <Field label="Street address" value={address} onChange={setAddress} required />
            <div className="grid grid-cols-2 gap-3">
              <Field label="City" value={city} onChange={setCity} required />
              <Field label="State" value={state} onChange={setState} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="ZIP" value={zip} onChange={setZip} />
              <Field label="Year built" value={yearBuilt} onChange={setYearBuilt} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Sq ft" value={sqft} onChange={setSqft} />
              <label className="block text-xs font-medium text-slate">
                Home type
                <select
                  className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-offwhite px-3 text-sm"
                  value={homeType}
                  onChange={(e) => setHomeType(e.target.value)}
                >
                  <option>Single family</option>
                  <option>Townhome</option>
                  <option>Condo</option>
                  <option>Multi-family</option>
                </select>
              </label>
            </div>
          </div>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setStep(0)} className="flex-1 rounded-xl bg-white py-3 text-sm font-semibold">
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              disabled={!address || !city || !state}
              className="flex-1 rounded-xl bg-terracotta py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              Looks right
            </button>
          </div>
        </section>
      ) : null}

      {step === 2 ? (
        <section>
          <h1 className="mt-2 text-2xl font-semibold text-slate">What does your home have?</h1>
          <p className="mt-2 text-sm text-muted">
            Toggle the 14 systems that apply, including Chimney & Fireplace and Sprinkler & Irrigation.
          </p>
          <div className="mt-5 space-y-4">
            {SYSTEM_CATEGORIES.map((category) => (
              <div key={category} className="overflow-hidden rounded-2xl bg-white">
                <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{category}</div>
                {HOME_SYSTEMS.filter((item) => item.category === category).map((item) => (
                  <div key={item.key} className="flex items-center justify-between border-t border-black/5 px-4 py-3">
                    <div>
                      <div className="text-sm font-medium text-slate">{item.name}</div>
                    </div>
                    <Toggle
                      checked={Boolean(enabled[item.key])}
                      onChange={(next) => setEnabled((current) => ({ ...current, [item.key]: next }))}
                      label={item.name}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-white px-4 py-3 text-sm">
            <span>Tasks we will schedule</span>
            <span className="font-semibold text-terracotta">{taskCount}</span>
          </div>
          {error ? <p className="mt-3 text-sm text-[#993C1D]">{error}</p> : null}
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={() => setStep(1)} className="flex-1 rounded-xl bg-white py-3 text-sm font-semibold">
              Back
            </button>
            <button
              type="button"
              onClick={finish}
              disabled={busy || enabledKeys.length === 0}
              className="flex-1 rounded-xl bg-terracotta py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Building schedule…" : "Build my schedule"}
            </button>
          </div>
        </section>
      ) : null}
    </main>
  );
}

function Field({
  label,
  value,
  onChange,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className="block text-xs font-medium text-slate">
      {label}
      <input
        className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-offwhite px-3 text-sm outline-none focus:border-terracotta"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      />
    </label>
  );
}
