import type { TaskStatus } from "@/lib/types";

const STYLES: Record<TaskStatus, string> = {
  overdue: "bg-[#FAECE7] text-[#993C1D]",
  due: "bg-[#FFF3E0] text-[#854F0B]",
  upcoming: "bg-[#EAF3DE] text-[#3B6D11]",
  completed: "bg-[#EAF3DE] text-[#3B6D11]",
};

export function StatusBadge({ status, label }: { status: TaskStatus; label?: string }) {
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STYLES[status]}`}>
      {label ?? status}
    </span>
  );
}
