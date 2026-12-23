"use client";

import { FormEvent, useMemo, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Toggle } from "@/components/Toggle";
import { APPLIANCE_CATEGORIES, SYSTEM_CATEGORIES } from "@/lib/catalog";
import { addAppliance, toggleSystem, updateSystemDetails } from "@/lib/data";
import { useHomeowner } from "@/lib/useHomeowner";
import type { HomeSystem } from "@/lib/types";

export default function SystemsPage() {
  const { bundle, error, reload } = useHomeowner();
  const [editing, setEditing] = useState<HomeSystem | null>(null);
  const [showAppliance, setShowAppliance] = useState(false);

  const grouped = useMemo(() => {
    return SYSTEM_CATEGORIES.map((category) => ({
      category,
      items: bundle?.systems.filter((system) => system.category === category) ?? [],
    }));
  }, [bundle]);

  if (error) return <p className="p-5 text-sm text-[#993C1D]">{error}</p>;
  if (!bundle) return <p className="p-5 text-sm text-muted">Loading systems…</p>;

  return (
    <div>
      <PageHeader title="Systems" subtitle="Toggle anything you do not want to track" />
      <div className="space-y-4 px-3.5 py-4">
        {grouped.map((group) => (
          <section key={group.category} className="overflow-hidden rounded-2xl bg-white">
            <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{group.category}</div>
            {group.items.map((system) => (
              <div key={system.id} className="flex items-center gap-3 border-t border-black/5 px-4 py-3">
                <button type="button" onClick={() => setEditing(system)} className="min-w-0 flex-1 text-left">
                  <div className="text-sm font-medium text-slate">{system.name}</div>
                  <div className="text-[11px] text-muted">
                    {[system.brand, system.model, system.install_year].filter(Boolean).join(" · ") || "Tap to edit details"}
                  </div>
                </button>
                <Toggle
                  checked={system.enabled}
                  label={`Track ${system.name}`}
                  onChange={async (next) => {
                    await toggleSystem(system.id, next);
                    await reload();
                  }}
                />
              </div>
            ))}
          </section>
        ))}

        <section className="overflow-hidden rounded-2xl bg-white">
          <div className="px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Custom appliances</div>
          {bundle.appliances.map((appliance) => (
            <div key={appliance.id} className="border-t border-black/5 px-4 py-3">
              <div className="text-sm font-medium text-slate">{appliance.name}</div>
              <div className="text-[11px] text-muted">
                {[appliance.brand, appliance.model, appliance.category].filter(Boolean).join(" · ")}
              </div>
            </div>
          ))}
          {bundle.appliances.length === 0 ? (
            <p className="border-t border-black/5 px-4 py-4 text-sm text-muted">No custom appliances yet.</p>
          ) : null}
        </section>

        <button
          type="button"
          onClick={() => setShowAppliance(true)}
          className="w-full rounded-xl bg-terracotta py-3 text-sm font-semibold text-white"
        >
          + Add custom appliance
        </button>
      </div>

      {editing ? (
        <SystemEditor
          system={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reload();
          }}
        />
      ) : null}

      {showAppliance && bundle.home ? (
        <ApplianceForm
          homeId={bundle.home.id}
          onClose={() => setShowAppliance(false)}
          onSaved={async () => {
            setShowAppliance(false);
            await reload();
          }}
        />
      ) : null}
    </div>
  );
}

function SystemEditor({
  system,
  onClose,
  onSaved,
}: {
  system: HomeSystem;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [brand, setBrand] = useState(system.brand ?? "");
  const [model, setModel] = useState(system.model ?? "");
  const [year, setYear] = useState(system.install_year ? String(system.install_year) : "");
  const [notes, setNotes] = useState(system.notes ?? "");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await updateSystemDetails(system.id, {
        brand: brand || null,
        model: model || null,
        install_year: year ? Number(year) : null,
        notes: notes || null,
      });
      await onSaved();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40">
      <form onSubmit={submit} className="w-full max-w-lg rounded-t-2xl bg-offwhite p-5">
        <h2 className="text-lg font-semibold">{system.name}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <input className="h-11 rounded-xl border border-black/10 bg-white px-3 text-sm" placeholder="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
          <input className="h-11 rounded-xl border border-black/10 bg-white px-3 text-sm" placeholder="Model" value={model} onChange={(e) => setModel(e.target.value)} />
        </div>
        <input className="mt-2 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" placeholder="Install year" value={year} onChange={(e) => setYear(e.target.value)} />
        <textarea className="mt-2 min-h-20 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm" placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-white py-3 text-sm font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-terracotta py-3 text-sm font-semibold text-white">
            {busy ? "Saving…" : "Save details"}
          </button>
        </div>
      </form>
    </div>
  );
}

function ApplianceForm({
  homeId,
  onClose,
  onSaved,
}: {
  homeId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Appliances");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [serial, setSerial] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [warranty, setWarranty] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await addAppliance({
        home_id: homeId,
        name,
        category,
        brand: brand || null,
        model: model || null,
        serial_number: serial || null,
        purchase_date: purchaseDate || null,
        warranty_expiry: warranty || null,
        notes: notes || null,
      });
      await onSaved();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 p-0 sm:p-6">
      <form onSubmit={submit} className="mx-auto min-h-full w-full max-w-lg bg-offwhite p-5 sm:min-h-0 sm:rounded-2xl">
        <h2 className="text-lg font-semibold">Add custom appliance</h2>
        <input className="mt-3 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" placeholder="Appliance name" value={name} onChange={(e) => setName(e.target.value)} required />
        <select className="mt-2 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
          {APPLIANCE_CATEGORIES.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <input className="h-11 rounded-xl border border-black/10 bg-white px-3 text-sm" placeholder="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
          <input className="h-11 rounded-xl border border-black/10 bg-white px-3 text-sm" placeholder="Model" value={model} onChange={(e) => setModel(e.target.value)} />
        </div>
        <input className="mt-2 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" placeholder="Serial number" value={serial} onChange={(e) => setSerial(e.target.value)} />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-xs font-medium">
            Purchase date
            <input type="date" className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
          </label>
          <label className="text-xs font-medium">
            Warranty expiry
            <input type="date" className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" value={warranty} onChange={(e) => setWarranty(e.target.value)} />
          </label>
        </div>
        <textarea className="mt-2 min-h-20 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm" placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-white py-3 text-sm font-semibold">Cancel</button>
          <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-terracotta py-3 text-sm font-semibold text-white">
            {busy ? "Saving…" : "Save appliance"}
          </button>
        </div>
      </form>
    </div>
  );
}
