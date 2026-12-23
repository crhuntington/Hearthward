"use client";

import { formatDisplayDate } from "@/lib/dates";
import type { HomeSystem, MaintenanceTask } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

export function TaskCard({
  task,
  system,
  onMarkDone,
}: {
  task: MaintenanceTask;
  system?: HomeSystem;
  onMarkDone: (task: MaintenanceTask) => void;
}) {
  return (
    <article
      className={`mx-3.5 mb-2 rounded-xl border bg-white p-3 ${
        task.status === "overdue" ? "border-terracotta/30 border-l-[3px] border-l-terracotta" : "border-black/10"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-slate">{task.title}</h3>
        <StatusBadge status={task.status} label={task.status === "due" ? "Due soon" : capitalize(task.status)} />
      </div>
      {task.description ? <p className="mt-1 text-[11px] leading-5 text-muted">{task.description}</p> : null}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="rounded-md bg-offwhite px-1.5 py-0.5 text-[11px] font-medium text-[#3D4B5C]">
          {formatDisplayDate(task.due_date)}
        </span>
        {system ? (
          <span className="rounded-md bg-offwhite px-1.5 py-0.5 text-[11px] font-medium text-[#3D4B5C]">
            {system.name}
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-black/5 pt-2">
        <button
          type="button"
          onClick={() => onMarkDone(task)}
          className="min-h-11 rounded-lg bg-[#EAF3DE] px-3 text-sm font-medium text-[#3B6D11]"
        >
          Mark done
        </button>
        <span className="text-[11px] text-muted">{task.frequency}</span>
      </div>
    </article>
  );
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
