"use client";

import { FormEvent, useMemo, useState } from "react";
import { MarkDoneSheet } from "@/components/MarkDoneSheet";
import { PageHeader } from "@/components/PageHeader";
import { TaskCard } from "@/components/TaskCard";
import { addCustomTask, markTaskDone } from "@/lib/data";
import { currentSeason, todayISO } from "@/lib/dates";
import { useHomeowner } from "@/lib/useHomeowner";
import type { MaintenanceTask } from "@/lib/types";

export default function TasksPage() {
  const { bundle, error, reload } = useHomeowner();
  const [active, setActive] = useState<MaintenanceTask | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const enabledSystems = useMemo(
    () => bundle?.systems.filter((system) => system.enabled) ?? [],
    [bundle],
  );
  const enabledIds = useMemo(() => new Set(enabledSystems.map((system) => system.id)), [enabledSystems]);
  const systemMap = useMemo(
    () => new Map((bundle?.systems ?? []).map((system) => [system.id, system])),
    [bundle],
  );

  if (error) return <p className="p-5 text-sm text-[#993C1D]">{error}</p>;
  if (!bundle) return <p className="p-5 text-sm text-muted">Loading tasks…</p>;

  const openTasks = bundle.tasks.filter(
    (task) => task.status !== "completed" && (!task.system_id || enabledIds.has(task.system_id)),
  );
  const groups = [
    { key: "overdue", label: "Overdue", items: openTasks.filter((task) => task.status === "overdue") },
    { key: "due", label: "Due soon", items: openTasks.filter((task) => task.status === "due") },
    { key: "upcoming", label: "Upcoming", items: openTasks.filter((task) => task.status === "upcoming") },
  ];

  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle="Filtered to the systems you currently track"
        action={
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="min-h-11 rounded-lg bg-white/10 px-3 text-xs font-semibold"
          >
            Add task
          </button>
        }
      />
      {groups.map((group) => (
        <section key={group.key} className="pt-3">
          <div className="px-5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
            {group.label} ({group.items.length})
          </div>
          {group.items.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              system={task.system_id ? systemMap.get(task.system_id) : undefined}
              onMarkDone={setActive}
            />
          ))}
        </section>
      ))}

      {active ? (
        <MarkDoneSheet
          task={active}
          onClose={() => setActive(null)}
          onConfirm={async (notes) => {
            await markTaskDone(active.id, notes);
            setActive(null);
            await reload();
          }}
        />
      ) : null}

      {showAdd && bundle.home ? (
        <AddTaskSheet
          homeId={bundle.home.id}
          systems={enabledSystems}
          onClose={() => setShowAdd(false)}
          onSaved={async () => {
            setShowAdd(false);
            await reload();
          }}
        />
      ) : null}
    </div>
  );
}

function AddTaskSheet({
  homeId,
  systems,
  onClose,
  onSaved,
}: {
  homeId: string;
  systems: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [systemId, setSystemId] = useState("");
  const [dueDate, setDueDate] = useState(todayISO());
  const [frequency, setFrequency] = useState("Annually");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await addCustomTask({
        homeId,
        systemId: systemId || null,
        title,
        description,
        dueDate,
        frequency,
        season: currentSeason(),
      });
      await onSaved();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40">
      <form onSubmit={submit} className="w-full max-w-lg rounded-t-2xl bg-offwhite p-5">
        <h2 className="text-lg font-semibold">Add custom task</h2>
        <label className="mt-3 block text-xs font-medium">
          Title
          <input className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label className="mt-3 block text-xs font-medium">
          Description
          <textarea className="mt-1 min-h-20 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm" value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="mt-3 block text-xs font-medium">
          System
          <select className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" value={systemId} onChange={(e) => setSystemId(e.target.value)}>
            <option value="">Custom / no system</option>
            {systems.map((system) => (
              <option key={system.id} value={system.id}>
                {system.name}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="block text-xs font-medium">
            Due date
            <input type="date" className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
          </label>
          <label className="block text-xs font-medium">
            Frequency
            <select className="mt-1 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
              <option>Monthly</option>
              <option>Every 90 days</option>
              <option>Every 6 months</option>
              <option>Annually</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-white py-3 text-sm font-semibold">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="flex-1 rounded-xl bg-terracotta py-3 text-sm font-semibold text-white">
            {busy ? "Saving…" : "Save task"}
          </button>
        </div>
      </form>
    </div>
  );
}
