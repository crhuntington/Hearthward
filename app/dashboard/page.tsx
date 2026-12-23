"use client";

import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDisplayDate, greetingForHour } from "@/lib/dates";
import { useHomeowner } from "@/lib/useHomeowner";

export default function DashboardPage() {
  const { bundle, error } = useHomeowner();

  if (error) return <p className="p-5 text-sm text-[#993C1D]">{error}</p>;
  if (!bundle) return <p className="p-5 text-sm text-muted">Loading your home…</p>;

  const enabledIds = new Set(bundle.systems.filter((system) => system.enabled).map((system) => system.id));
  const rank = { overdue: 0, due: 1, upcoming: 2, completed: 3 };
  const openTasks = bundle.tasks
    .filter((task) => task.status !== "completed" && (!task.system_id || enabledIds.has(task.system_id)))
    .sort((a, b) => rank[a.status] - rank[b.status] || (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  const overdue = openTasks.filter((task) => task.status === "overdue").length;
  const due = openTasks.filter((task) => task.status === "due").length;
  const upcoming = openTasks.filter((task) => task.status === "upcoming").length;
  const firstName = bundle.profile.full_name?.split(" ")[0] || "there";
  const address = [bundle.home?.address, bundle.home?.city].filter(Boolean).join(" · ");

  return (
    <div>
      <PageHeader
        title={`${greetingForHour()}, ${firstName}`}
        subtitle={address || bundle.home?.name || "Your Toft home"}
      />
      {bundle.agent ? (
        <section className="mx-3.5 mt-3 rounded-2xl border border-black/10 border-l-[3px] border-l-terracotta bg-white">
          <div className="border-b border-terracotta/15 bg-[#FFF7F5] px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-terracotta">
            Your agent
          </div>
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-terracotta bg-[#3D4B5C] text-xs font-semibold text-white">
              {initials(bundle.agent.full_name)}
            </div>
            <div>
              <div className="text-sm font-semibold text-slate">{bundle.agent.full_name}</div>
              <div className="text-[11px] text-muted">{bundle.agent.company}</div>
            </div>
          </div>
        </section>
      ) : null}

      <div className="mx-3.5 mt-3 grid grid-cols-3 gap-2">
        <CountCard label="Overdue" value={overdue} href="/dashboard/tasks" />
        <CountCard label="Due soon" value={due} href="/dashboard/tasks" />
        <CountCard label="Upcoming" value={upcoming} href="/dashboard/tasks" />
      </div>

      <div className="px-5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-muted">Coming up</div>
      <div className="mx-3.5 overflow-hidden rounded-2xl border border-black/10 bg-white">
        {openTasks.slice(0, 5).map((task) => (
          <div key={task.id} className="flex items-center gap-3 border-b border-black/5 px-4 py-3 last:border-0">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium text-slate">{task.title}</div>
              <div className="text-[11px] text-muted">{formatDisplayDate(task.due_date)}</div>
            </div>
            <StatusBadge status={task.status} />
          </div>
        ))}
        {openTasks.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted">You are caught up. Nice work.</p>
        ) : null}
      </div>
      <div className="px-3.5 py-4">
        <Link
          href="/dashboard/tasks"
          className="block rounded-xl bg-terracotta py-3 text-center text-sm font-semibold text-white"
        >
          Open task list
        </Link>
      </div>
    </div>
  );
}

function CountCard({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link href={href} className="rounded-2xl bg-white px-3 py-3 text-center shadow-sm">
      <div className="text-xl font-semibold text-slate">{value}</div>
      <div className="text-[11px] text-muted">{label}</div>
    </Link>
  );
}

function initials(name: string | null) {
  return (name ?? "A")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
