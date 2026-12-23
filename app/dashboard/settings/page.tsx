"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
          <input className="h-11 w-full rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full name" />
          <input className="h-11 w-full rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone" />
        </section>
        <section className="space-y-2 rounded-2xl bg-white p-4">
          <h2 className="text-sm font-semibold">Home</h2>
          <input className="h-11 w-full rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={homeName} onChange={(e) => setHomeName(e.target.value)} placeholder="Home name" />
          <input className="h-11 w-full rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" />
          <div className="grid grid-cols-2 gap-2">
            <input className="h-11 rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" />
            <input className="h-11 rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={state} onChange={(e) => setState(e.target.value)} placeholder="State" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input className="h-11 rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={zip} onChange={(e) => setZip(e.target.value)} placeholder="ZIP" />
            <input className="h-11 rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={yearBuilt} onChange={(e) => setYearBuilt(e.target.value)} placeholder="Year" />
            <input className="h-11 rounded-xl border border-black/10 bg-offwhite px-3 text-sm" value={sqft} onChange={(e) => setSqft(e.target.value)} placeholder="Sq ft" />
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
