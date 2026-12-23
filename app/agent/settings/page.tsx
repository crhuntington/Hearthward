"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Field, inputClass } from "@/components/Field";
import { PageHeader } from "@/components/PageHeader";
import { loadAgentBundle, signOutEverywhere, updateProfile } from "@/lib/data";
import type { Profile } from "@/lib/types";

export default function AgentSettingsPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadAgentBundle().then((bundle) => {
      setProfile(bundle.profile);
      setFullName(bundle.profile.full_name ?? "");
      setCompany(bundle.profile.company ?? "");
      setPhone(bundle.profile.phone ?? "");
    });
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await updateProfile({ full_name: fullName, company, phone });
    setSaved(true);
  }

  async function onSignOut() {
    await signOutEverywhere();
    router.push("/login");
  }

  if (!profile) return <p className="p-5 text-sm text-muted">Loading profile…</p>;

  return (
    <div>
      <PageHeader title="Profile" subtitle={profile.email ?? "Agent account"} />
      <form onSubmit={onSubmit} className="space-y-3 px-4 py-4">
        <Field label="Full name">
          <input className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label="Brokerage">
          <input className={inputClass} value={company} onChange={(e) => setCompany(e.target.value)} />
        </Field>
        <Field label="Phone">
          <input className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        {saved ? <p className="text-sm text-[#3B6D11]">Saved.</p> : null}
        <button type="submit" className="w-full rounded-xl bg-terracotta py-3 text-sm font-semibold text-white">
          Save changes
        </button>
        <button type="button" onClick={onSignOut} className="w-full rounded-xl bg-white py-3 text-sm font-semibold">
          Sign out
        </button>
      </form>
    </div>
  );
}
