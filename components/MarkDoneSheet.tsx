"use client";

import { FormEvent, useState } from "react";
import type { MaintenanceTask } from "@/lib/types";

export function MarkDoneSheet({
  task,
  onClose,
  onConfirm,
}: {
  task: MaintenanceTask;
  onClose: () => void;
  onConfirm: (notes: string) => Promise<void>;
}) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await onConfirm(notes);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center">
      <form onSubmit={submit} className="w-full max-w-lg rounded-t-2xl bg-offwhite p-5 sm:rounded-2xl">
        <h2 className="text-lg font-semibold text-slate">Mark done</h2>
        <p className="mt-1 text-sm text-muted">{task.title}</p>
        <label className="mt-4 block text-xs font-medium text-slate">
          Completion note (optional)
          <textarea
            className="mt-1 min-h-24 w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-terracotta"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What did you do, who helped, anything to remember next time?"
          />
        </label>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-white py-3 text-sm font-semibold">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="flex-1 rounded-xl bg-terracotta py-3 text-sm font-semibold text-white"
          >
            {busy ? "Saving…" : "Save to history"}
          </button>
        </div>
      </form>
    </div>
  );
}
