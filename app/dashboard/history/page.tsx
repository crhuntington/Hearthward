"use client";

import { PageHeader } from "@/components/PageHeader";
import { formatDisplayDate } from "@/lib/dates";
import { useHomeowner } from "@/lib/useHomeowner";

export default function HistoryPage() {
  const { bundle, error } = useHomeowner();
  if (error) return <p className="p-5 text-sm text-[#993C1D]">{error}</p>;
  if (!bundle) return <p className="p-5 text-sm text-muted">Loading history…</p>;

  const systemMap = new Map(bundle.systems.map((system) => [system.id, system]));
  const completed = bundle.tasks
    .filter((task) => task.status === "completed")
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));

  return (
    <div>
      <PageHeader title="History" subtitle="A log of completed maintenance" />
      <div className="px-4 py-4">
        {completed.length === 0 ? (
          <p className="rounded-2xl bg-white px-4 py-8 text-center text-sm text-muted">
            No completed tasks yet. Mark a task done and it will appear here.
          </p>
        ) : (
          <div className="space-y-2">
            {completed.map((task) => (
              <article key={task.id} className="rounded-2xl bg-white p-4 shadow-sm">
                <div className="text-sm font-semibold text-slate">{task.title}</div>
                <div className="mt-1 text-[11px] text-muted">
                  {formatDisplayDate(task.completed_at)} · {task.system_id ? systemMap.get(task.system_id)?.name ?? "Home" : "Custom"}
                </div>
                {task.completed_notes ? <p className="mt-2 text-sm text-[#3D4B5C]">{task.completed_notes}</p> : null}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
