"use client";

import { useMemo, useState } from "react";
import {
  addServiceLog,
  addSystemTask,
  deleteServiceLog,
  removeMaintenanceTask,
  resetSystemSchedule,
  updateMaintenanceTask,
  updateServiceLog,
  updateSystemDetails,
} from "@/lib/data";
import {
  FREQUENCY_OPTIONS,
  REMINDER_OPTIONS,
  frequencyLabel,
  frequencySelectValue,
} from "@/lib/catalog";
import { calcNextDue, formatDisplayDate, todayISO } from "@/lib/dates";
import { ConfirmModal, Toast } from "@/components/portal/shared";
import type { HomeSystem, MaintenanceTask, ServiceKind, ServiceLog } from "@/lib/types";

const KINDS: ServiceKind[] = ["DIY", "Pro service", "Repair", "Inspection"];

const CHIMNEY_TYPES = ["Wood-burning masonry", "Prefab/factory-built", "Gas direct-vent", "Pellet stove", "Other"];
const FLUE_LINERS = ["Clay tile", "Stainless steel", "Cast-in-place", "Unlined", "Unknown"];

type FieldDef = { key: string; label: string; kind?: "text" | "select"; options?: string[] };

function fieldsFor(system: HomeSystem): FieldDef[] {
  if (system.system_key === "filter") return [{ key: "Brand", label: "Brand" }, { key: "Size", label: "Size" }, { key: "MERV Rating", label: "MERV Rating" }];
  if (system.system_key === "roof") return [{ key: "Material", label: "Material" }, { key: "Year Installed", label: "Year Installed" }, { key: "Warranty Expiry", label: "Warranty Expiry" }];
  if (system.system_key === "gutters") return [{ key: "Material", label: "Material" }, { key: "Last Cleaned", label: "Last Cleaned" }];
  if (system.system_key === "windows") return [{ key: "Window Type", label: "Window Type" }, { key: "Last Caulked", label: "Last Caulked" }];
  if (system.system_key === "smoke" || system.system_key === "co") {
    return [{ key: "Brand / Model", label: "Brand / Model" }, { key: "Year Installed", label: "Year Installed" }, { key: "Replace By", label: "Replace By" }];
  }
  if (system.system_key === "extinguisher") {
    return [
      { key: "Rating", label: "Rating" },
      { key: "Last Inspected", label: "Last Inspected" },
      { key: "Location", label: "Location" },
    ];
  }
  if (system.system_key === "chimney") {
    return [
      { key: "Type", label: "Type", kind: "select", options: CHIMNEY_TYPES },
      { key: "Brand", label: "Brand" },
      { key: "Year built", label: "Year built" },
      { key: "Flue liner", label: "Flue liner", kind: "select", options: FLUE_LINERS },
    ];
  }
  if (system.system_key === "sprinkler") {
    return [
      { key: "Controller brand", label: "Controller brand" },
      { key: "Model #", label: "Model #" },
      { key: "Zones", label: "Zones" },
      { key: "Year installed", label: "Year installed" },
    ];
  }
  if (system.system_key === "fridge") return [{ key: "Brand", label: "Brand" }, { key: "Model #", label: "Model #" }, { key: "Water Filter", label: "Water Filter" }];
  if (system.system_key === "washerdryer") {
    return [
      { key: "Brand", label: "Brand" },
      { key: "Model # (Washer)", label: "Model # (Washer)" },
      { key: "Year", label: "Year" },
    ];
  }
  return [
    { key: "Brand", label: "Brand" },
    { key: "Model #", label: "Model #" },
    { key: "Year", label: "Year" },
  ];
}

export function SystemDetail({
  system,
  tasks,
  logs,
  onBack,
  onReload,
}: {
  system: HomeSystem;
  tasks: MaintenanceTask[];
  logs: ServiceLog[];
  onBack: () => void;
  onReload: () => Promise<void>;
}) {
  const fields = fieldsFor(system);
  const [brand, setBrand] = useState(system.brand ?? "");
  const [model, setModel] = useState(system.model ?? "");
  const [year, setYear] = useState(system.install_year ? String(system.install_year) : "");
  const [notes, setNotes] = useState(system.notes ?? "");
  const [details, setDetails] = useState<Record<string, string>>({
    Brand: system.brand ?? "",
    "Model #": system.model ?? "",
    "Model # (Washer)": system.model ?? "",
    Year: system.install_year ? String(system.install_year) : "",
    ...(system.details ?? {}),
  });
  const [photos, setPhotos] = useState<string[]>(system.photos ?? []);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [addingTask, setAddingTask] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  async function save() {
    await updateSystemDetails(system.id, {
      brand: details.Brand || brand || null,
      model: details["Model #"] || details["Model # (Washer)"] || model || null,
      install_year: details.Year || details["Year installed"] || details["Year built"] || year ? Number(details.Year || details["Year installed"] || details["Year built"] || year) : null,
      notes: notes || null,
      photos,
      details,
    });
    await onReload();
    onBack();
  }

  return (
    <div className="app-det-view adv-active">
      <div className="back-bar-app">
        <button type="button" className="back-circle-app" onClick={onBack}>
          ←
        </button>
        <button type="button" className="back-lbl-app" onClick={onBack}>
          {system.category}
        </button>
      </div>
      <div className="adet-hdr">
        <div className="adet-title">{system.name}</div>
      </div>
      <PhotoSlots photos={photos} onChange={setPhotos} name={system.name} />
      <div className="asl">{system.system_key === "filter" || ["roof", "gutters", "windows", "smoke", "co", "extinguisher", "chimney", "sprinkler"].includes(system.system_key) ? "Details" : "Equipment ID"}</div>
      <div className="afc">
        {fields.map((field) => (
          <div className="afrow" key={field.key}>
            <span className="aflbl">{field.label}</span>
            {field.kind === "select" ? (
              <select
                className="afinp"
                value={details[field.key] ?? field.options?.[0] ?? ""}
                onChange={(e) => setDetails((current) => ({ ...current, [field.key]: e.target.value }))}
              >
                {(field.options ?? []).map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            ) : (
              <input
                className="afinp"
                value={details[field.key] ?? ""}
                onChange={(e) => {
                  const value = e.target.value;
                  setDetails((current) => ({ ...current, [field.key]: value }));
                  if (field.key === "Brand" || field.key === "Controller brand") setBrand(value);
                  if (field.key === "Model #" || field.key === "Model # (Washer)") setModel(value);
                  if (field.key === "Year" || field.key === "Year Installed" || field.key === "Year installed" || field.key === "Year built") setYear(value);
                }}
              />
            )}
          </div>
        ))}
        <div className="afrow" style={{ alignItems: "flex-start" }}>
          <span className="aflbl">Notes</span>
          <textarea className="afinp" style={{ textAlign: "left", height: 55 }} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <ScheduleEditor
        homeId={system.home_id}
        systemId={system.id}
        systemKey={system.system_key}
        tasks={tasks}
        addingTask={addingTask}
        onToggleAdd={() => setAddingTask((value) => !value)}
        onReload={onReload}
      />
      <div className="asl">Service log</div>
      <div className="afc" style={{ overflow: "visible" }}>
        {logs.map((log) => (
          <div key={log.id} className="slog-entry">
            <div className="slog-dot-wrap">
              <div className="slog-dot" style={{ background: log.kind === "DIY" ? "#3B6D11" : "#C4694A" }} />
            </div>
            <div className="slog-content">
              <div className="slog-date">{formatDisplayDate(log.service_date)}</div>
              <div className="slog-title">{log.title}</div>
              <div className="slog-note">{log.notes}</div>
              {editing === log.id ? (
                <ServiceLogEditor
                  log={log}
                  onCancel={() => setEditing(null)}
                  onSaved={async () => {
                    setEditing(null);
                    await onReload();
                  }}
                  onDeleted={async () => {
                    setEditing(null);
                    await onReload();
                    setToast("Entry deleted");
                  }}
                />
              ) : null}
            </div>
            <span className={`slog-badge ${log.kind === "DIY" ? "slog-diy" : "slog-pro"}`}>{log.kind === "Pro service" ? "Pro" : log.kind}</span>
            <button
              type="button"
              className="slog-edit-btn"
              onClick={() => setEditing(log.id)}
              style={{ position: "static", fontSize: 16, color: "#8C8478", padding: "0 4px", minWidth: 32, minHeight: 32 }}
            >
              ✎
            </button>
          </div>
        ))}
        <button type="button" className="slog-toggle" onClick={() => setAdding((value) => !value)} style={{ width: "100%", border: "none" }}>
          <span className="slog-toggle-label">+ Add service entry</span>
        </button>
        {adding ? (
          <AddServiceForm
            homeId={system.home_id}
            systemId={system.id}
            onSaved={async () => {
              setAdding(false);
              await onReload();
            }}
          />
        ) : null}
      </div>
      <button type="button" className="asave" onClick={() => void save()}>
        Save
      </button>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

export function PhotoSlots({ photos, onChange, name }: { photos: string[]; onChange: (photos: string[]) => void; name: string }) {
  return (
    <>
      <div className="asl">Photos</div>
      <div className="app-photos">
        <div className="app-photo-grid">
          {[0, 1, 2].map((index) => (
            <label key={index} className={`app-photo-slot ${photos[index] ? "has-photo" : ""}`}>
              {photos[index] ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photos[index]} alt={`${name} photo ${index + 1}`} />
                  <button
                    type="button"
                    className="app-photo-slot-remove"
                    onClick={(event) => {
                      event.preventDefault();
                      onChange(photos.filter((_, i) => i !== index));
                    }}
                  >
                    ×
                  </button>
                </>
              ) : (
                <>
                  <span className="app-photo-slot-label">Add photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        const value = String(reader.result || "");
                        const next = [...photos];
                        next[index] = value;
                        onChange(next.filter(Boolean).slice(0, 3));
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </>
              )}
            </label>
          ))}
        </div>
      </div>
    </>
  );
}

export function ScheduleEditor({
  homeId,
  systemId,
  systemKey,
  tasks,
  addingTask,
  onToggleAdd,
  onReload,
}: {
  homeId: string;
  systemId: string;
  systemKey: string;
  tasks: MaintenanceTask[];
  addingTask: boolean;
  onToggleAdd: () => void;
  onReload: () => Promise<void>;
}) {
  const openTasks = tasks.filter((task) => task.status !== "completed");
  return (
    <>
      <div className="asl">Maintenance schedule</div>
      <div className="sched-card">
        <div className="sched-header">
          <span className="sched-header-title">Default schedule</span>
          <button
            type="button"
            className="sched-reset-btn"
            onClick={async () => {
              await resetSystemSchedule(homeId, systemId, systemKey);
              await onReload();
            }}
          >
            Reset to defaults
          </button>
        </div>
        {openTasks.map((task) => (
          <ScheduleTaskRow key={task.id} task={task} onReload={onReload} />
        ))}
        <div style={{ padding: "8px 14px 12px" }}>
          <button type="button" className="add-btn-dashed" onClick={onToggleAdd}>
            + Add scheduled task
          </button>
        </div>
        {addingTask ? (
          <AddScheduleTaskForm
            homeId={homeId}
            systemId={systemId}
            onSaved={async () => {
              onToggleAdd();
              await onReload();
            }}
          />
        ) : null}
      </div>
    </>
  );
}

function ScheduleTaskRow({ task, onReload }: { task: MaintenanceTask; onReload: () => Promise<void> }) {
  const initialDays = task.frequency_days ?? 90;
  const [title, setTitle] = useState(task.title);
  const [diy, setDiy] = useState((task.diy_or_pro ?? "DIY") === "Pro" ? "Pro" : "DIY");
  const [freq, setFreq] = useState(frequencySelectValue(task.frequency_days, task.frequency));
  const [customDays, setCustomDays] = useState(String(initialDays));
  const [remind, setRemind] = useState(String(task.reminder_lead_days ?? 7));
  const [start, setStart] = useState(task.start_date ?? todayISO());
  const [enabled, setEnabled] = useState(task.enabled !== false);
  const days = freq === "custom" ? Number(customDays) || 0 : Number(freq);
  const nextDue = useMemo(() => calcNextDue(start, days), [start, days]);

  async function persist(patch: Partial<MaintenanceTask> = {}) {
    await updateMaintenanceTask(task.id, {
      title,
      diy_or_pro: diy,
      frequency_days: days,
      frequency: frequencyLabel(days, freq === "custom"),
      reminder_lead_days: Number(remind),
      start_date: start,
      due_date: nextDue ?? task.due_date,
      enabled,
      ...patch,
    });
    await onReload();
  }

  return (
    <div className="sched-task" style={{ opacity: enabled ? 1 : 0.55 }}>
      <div className="sched-task-row">
        <input
          className="sched-task-name"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => void persist()}
        />
        <button
          type="button"
          className={`sched-task-type ${diy === "DIY" ? "sched-diy" : "sched-pro"}`}
          onClick={() => {
            const next = diy === "DIY" ? "Pro" : "DIY";
            setDiy(next);
            void persist({ diy_or_pro: next });
          }}
          style={{ border: "none" }}
        >
          {diy}
        </button>
      </div>
      <div className="sched-freq-row">
        <span className="sched-freq-label">Every</span>
        <select
          className="sched-freq-select"
          value={freq}
          onChange={(e) => {
            setFreq(e.target.value);
            const nextDays = e.target.value === "custom" ? Number(customDays) || 90 : Number(e.target.value);
            void persist({
              frequency_days: nextDays,
              frequency: frequencyLabel(nextDays, e.target.value === "custom"),
              due_date: calcNextDue(start, nextDays) ?? task.due_date,
            });
          }}
        >
          {FREQUENCY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          className="sched-remind-select"
          value={remind}
          onChange={(e) => {
            setRemind(e.target.value);
            void persist({ reminder_lead_days: Number(e.target.value) });
          }}
        >
          {REMINDER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {freq === "custom" ? (
        <div className="sched-custom-row show">
          <span className="sched-custom-label">Every</span>
          <input
            className="sched-custom-input"
            type="number"
            min={1}
            max={3650}
            value={customDays}
            onChange={(e) => setCustomDays(e.target.value)}
            onBlur={() => void persist()}
          />
          <span className="sched-custom-label">days</span>
        </div>
      ) : null}
      <div className="sched-date-row">
        <span className="sched-custom-label">Start date</span>
        <input
          className="sched-date-input"
          type="date"
          value={start}
          onChange={(e) => {
            setStart(e.target.value);
            void persist({ start_date: e.target.value, due_date: calcNextDue(e.target.value, days) ?? task.due_date });
          }}
        />
        <span className={`sched-next-due ${nextDue && nextDue < todayISO() ? "overdue" : ""}`}>
          {nextDue ? `Next due: ${formatDisplayDate(nextDue)}` : "Set a start date"}
        </span>
      </div>
      <div style={{ display: "flex", gap: 8, padding: "0 0 4px" }}>
        <button
          type="button"
          className="pill-btn"
          onClick={() => {
            const next = !enabled;
            setEnabled(next);
            void persist({ enabled: next });
          }}
        >
          {enabled ? "On" : "Off"}
        </button>
        <button
          type="button"
          className="pill-btn"
          onClick={async () => {
            await removeMaintenanceTask(task.id);
            await onReload();
          }}
        >
          Remove
        </button>
      </div>
    </div>
  );
}

function AddScheduleTaskForm({ homeId, systemId, onSaved }: { homeId: string; systemId: string; onSaved: () => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [freq, setFreq] = useState("90");
  const [customDays, setCustomDays] = useState("45");
  const [remind, setRemind] = useState("7");
  const [start, setStart] = useState(todayISO());
  const [diy, setDiy] = useState<"DIY" | "Pro">("DIY");
  const days = freq === "custom" ? Number(customDays) || 0 : Number(freq);
  const nextDue = calcNextDue(start, days);
  return (
    <div style={{ padding: "0 14px 12px" }}>
      <input className="login-input" placeholder="Task name" value={title} onChange={(e) => setTitle(e.target.value)} />
      <select className="login-input" style={{ marginTop: 8 }} value={freq} onChange={(e) => setFreq(e.target.value)}>
        {FREQUENCY_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {freq === "custom" ? (
        <input className="login-input" style={{ marginTop: 8 }} type="number" min={1} value={customDays} onChange={(e) => setCustomDays(e.target.value)} />
      ) : null}
      <select className="login-input" style={{ marginTop: 8 }} value={remind} onChange={(e) => setRemind(e.target.value)}>
        {REMINDER_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <input className="login-input" style={{ marginTop: 8 }} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      <div style={{ fontSize: 12, color: "#3B6D11", marginTop: 8 }}>{nextDue ? `Next due: ${formatDisplayDate(nextDue)}` : "Set a start date"}</div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button type="button" className={`slog-type-btn ${diy === "DIY" ? "sel" : ""}`} onClick={() => setDiy("DIY")}>
          DIY
        </button>
        <button type="button" className={`slog-type-btn ${diy === "Pro" ? "sel" : ""}`} onClick={() => setDiy("Pro")}>
          Pro
        </button>
      </div>
      <button
        type="button"
        className="login-btn"
        onClick={async () => {
          if (!title.trim() || !days) return;
          await addSystemTask({
            homeId,
            systemId,
            title: title.trim(),
            frequencyDays: days,
            reminderLeadDays: Number(remind),
            startDate: start,
            diyOrPro: diy,
          });
          await onSaved();
        }}
      >
        Save task
      </button>
    </div>
  );
}

function AddServiceForm({ homeId, systemId, onSaved }: { homeId: string; systemId: string; onSaved: () => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [cost, setCost] = useState("");
  const [notes, setNotes] = useState("");
  const [kind, setKind] = useState<ServiceKind>("DIY");
  return (
    <div className="slog-add-form">
      <input className="slog-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What was done? e.g. Annual tune-up" />
      <div style={{ display: "flex", gap: 7, marginBottom: 7 }}>
        <input className="slog-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ marginBottom: 0, flex: 1 }} />
        <input className="slog-input" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="Cost" style={{ marginBottom: 0, width: 100, flex: "none" }} />
      </div>
      <textarea className="slog-textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes, technician name, parts replaced..." />
      <div className="slog-type-row">
        {KINDS.map((item) => (
          <button key={item} type="button" className={`slog-type-btn ${kind === item ? "sel" : ""}`} onClick={() => setKind(item)}>
            {item}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="slog-save-btn"
        onClick={async () => {
          if (!title.trim()) return;
          await addServiceLog({ homeId, systemId, title, notes, serviceDate: date, cost: cost ? Number(cost) : null, kind });
          await onSaved();
        }}
      >
        Save entry
      </button>
    </div>
  );
}

function ServiceLogEditor({
  log,
  onCancel,
  onSaved,
  onDeleted,
}: {
  log: ServiceLog;
  onCancel: () => void;
  onSaved: () => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const [title, setTitle] = useState(log.title);
  const [date, setDate] = useState(log.service_date ?? "");
  const [notes, setNotes] = useState(log.notes ?? "");
  const [kind, setKind] = useState<ServiceKind>(log.kind);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <div className="slog-edit-form">
      <input className="slog-edit-input" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input className="slog-edit-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <textarea className="slog-edit-textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="slog-type-row">
        {KINDS.map((item) => (
          <button key={item} type="button" className={`slog-type-btn ${kind === item ? "sel" : ""}`} onClick={() => setKind(item)}>
            {item}
          </button>
        ))}
      </div>
      <div className="slog-edit-actions">
        <button
          type="button"
          className="slog-edit-save"
          onClick={async () => {
            await updateServiceLog(log.id, { title, service_date: date, notes, kind });
            await onSaved();
          }}
        >
          Save
        </button>
        <button type="button" className="slog-edit-cancel" onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="slog-edit-delete" onClick={() => setConfirmDelete(true)}>
          Delete
        </button>
      </div>
      <ConfirmModal
        open={confirmDelete}
        title="Delete this service entry?"
        body="It comes off the service log."
        confirmLabel="Delete"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteServiceLog(log.id).then(() => onDeleted());
        }}
      />
    </div>
  );
}
