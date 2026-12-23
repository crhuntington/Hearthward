"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Field, inputClass } from "@/components/Field";
import { PageHeader } from "@/components/PageHeader";
import { signOutEverywhere, updateHome, updateProfile } from "@/lib/data";
import { useHomeowner } from "@/lib/useHomeowner";

export default function SettingsPage() {
  const router = useRouter();
  const { bundle, error, reload } = useHomeowner();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [homeName, setHomeName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [yearBuilt, setYearBuilt] = useState("");
  const [sqft, setSqft] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!bundle) return;
    setFullName(bundle.profile.full_name ?? "");
    setPhone(bundle.profile.phone ?? "");
    setHomeName(bundle.home?.name ?? "");
    setAddress(bundle.home?.address ?? "");
    setCity(bundle.home?.city ?? "");
    setState(bundle.home?.state ?? "");
    setZip(bundle.home?.zip ?? "");
    setYearBuilt(bundle.home?.year_built ? String(bundle.home.year_built) : "");
    setSqft(bundle.home?.sqft ? String(bundle.home.sqft) : "");
  }, [bundle]);

  if (error) return <p className="p-5 text-sm text-[#993C1D]">{error}</p>;
  if (!bundle) return <p className="p-5 text-sm text-muted">Loading profile…</p>;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!bundle) return;
    setBusy(true);
    setSaved(false);
    try {
      await updateProfile({ full_name: fullName, phone });
      if (bundle.home) {
        await updateHome(bundle.home.id, {
          name: homeName,
          address,
          city,
          state,
          zip,
          year_built: yearBuilt ? Number(yearBuilt) : null,
          sqft: sqft ? Number(sqft) : null,
        });
      }
      await reload();
      setSaved(true);
    } finally {
      setBusy(false);
    }
  }

  async function onSignOut() {
    await signOutEverywhere();
    router.push("/login");
  }

  return (
    <div>
      <PageHeader title="Profile" subtitle={bundle.profile.email ?? "Home details and account"} />
      <form onSubmit={onSubmit} className="space-y-3 px-4 py-4">
        <section className="space-y-2 rounded-2xl bg-white p-4">
          <h2 className="text-sm font-semibold">Account</h2>
          <Field label="Full name">
            <input className={`${inputClass} bg-offwhite`} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="Phone">
            <input className={`${inputClass} bg-offwhite`} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        </section>
        <section className="space-y-2 rounded-2xl bg-white p-4">
          <h2 className="text-sm font-semibold">Home</h2>
          <Field label="Home name">
            <input className={`${inputClass} bg-offwhite`} value={homeName} onChange={(e) => setHomeName(e.target.value)} />
          </Field>
          <Field label="Address">
            <input className={`${inputClass} bg-offwhite`} value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="City">
              <input className={`${inputClass} bg-offwhite`} value={city} onChange={(e) => setCity(e.target.value)} />
            </Field>
            <Field label="State">
              <input className={`${inputClass} bg-offwhite`} value={state} onChange={(e) => setState(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="ZIP">
              <input className={`${inputClass} bg-offwhite`} value={zip} onChange={(e) => setZip(e.target.value)} />
            </Field>
            <Field label="Year">
              <input className={`${inputClass} bg-offwhite`} value={yearBuilt} onChange={(e) => setYearBuilt(e.target.value)} />
            </Field>
            <Field label="Sq ft">
              <input className={`${inputClass} bg-offwhite`} value={sqft} onChange={(e) => setSqft(e.target.value)} />
            </Field>
          </div>
        </section>
        {saved ? <p className="text-sm text-[#3B6D11]">Saved.</p> : null}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-terracotta py-3 text-sm font-semibold text-white">
          {busy ? "Saving…" : "Save changes"}
        </button>
        <button type="button" onClick={onSignOut} className="w-full rounded-xl bg-white py-3 text-sm font-semibold text-slate">
          Sign out
        </button>
      </form>
    </div>
  );
}
