"use client";

import { useState } from "react";
import { addServiceLog, deleteServiceLog, resetSystemSchedule, updateServiceLog, updateSystemDetails } from "@/lib/data";
import { formatDisplayDate } from "@/lib/dates";
import type { HomeSystem, MaintenanceTask, ServiceKind, ServiceLog } from "@/lib/types";

const KINDS: ServiceKind[] = ["DIY", "Pro service", "Repair", "Inspection"];

function fieldsFor(system: HomeSystem): { key: string; label: string }[] {
  if (system.system_key === "filter") return [{ key: "Brand", label: "Brand" }, { key: "Size", label: "Size" }, { key: "MERV Rating", label: "MERV Rating" }];
  if (system.system_key === "roof") return [{ key: "Material", label: "Material" }, { key: "Year Installed", label: "Year Installed" }, { key: "Warranty Expiry", label: "Warranty Expiry" }];
  if (system.system_key === "gutters") return [{ key: "Material", label: "Material" }, { key: "Last Cleaned", label: "Last Cleaned" }];
  if (system.system_key === "windows") return [{ key: "Window Type", label: "Window Type" }, { key: "Last Caulked", label: "Last Caulked" }];
  if (system.system_key === "smoke" || system.system_key === "co") {
    return [{ key: "Brand / Model", label: "Brand / Model" }, { key: "Year Installed", label: "Year Installed" }, { key: "Replace By", label: "Replace By" }];
  }
  if (system.system_key === "extinguisher") return [{ key: "Type", label: "Type" }, { key: "Year", label: "Year" }, { key: "Expiry", label: "Expiry" }];
  if (system.system_key === "chimney") return [{ key: "Type", label: "Type" }, { key: "Last Sweep", label: "Last Sweep" }];
  if (system.system_key === "sprinkler") return [{ key: "Zones", label: "Zones" }, { key: "Controller", label: "Controller" }];
  if (system.system_key === "fridge") return [{ key: "Brand", label: "Brand" }, { key: "Model #", label: "Model #" }, { key: "Water Filter", label: "Water Filter" }];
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
    Year: system.install_year ? String(system.install_year) : "",
    ...(system.details ?? {}),
  });
  const [photos, setPhotos] = useState<string[]>(system.photos ?? []);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  async function save() {
    await updateSystemDetails(system.id, {
      brand: details.Brand || brand || null,
      model: details["Model #"] || model || null,
      install_year: details.Year || year ? Number(details.Year || year) : null,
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
      <div className="asl">Photos</div>
      <div className="app-photos">
        <div className="app-photo-grid">
          {[0, 1, 2].map((index) => (
            <label key={index} className={`app-photo-slot ${photos[index] ? "has-photo" : ""}`}>
              {photos[index] ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photos[index]} alt={`${system.name} photo ${index + 1}`} />
                  <button
                    type="button"
                    className="app-photo-slot-remove"
                    onClick={(event) => {
                      event.preventDefault();
                      setPhotos((current) => current.filter((_, i) => i !== index));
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
                        setPhotos((current) => {
                          const next = [...current];
                          next[index] = value;
                          return next.filter(Boolean).slice(0, 3);
                        });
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
      <div className="asl">{system.system_key === "filter" || ["roof", "gutters", "windows", "smoke", "co", "extinguisher", "chimney", "sprinkler"].includes(system.system_key) ? "Details" : "Equipment ID"}</div>
      <div className="afc">
        {fields.map((field) => (
          <div className="afrow" key={field.key}>
            <span className="aflbl">{field.label}</span>
            <input
              className="afinp"
              value={details[field.key] ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                setDetails((current) => ({ ...current, [field.key]: value }));
                if (field.key === "Brand") setBrand(value);
                if (field.key === "Model #") setModel(value);
                if (field.key === "Year" || field.key === "Year Installed") setYear(value);
              }}
            />
          </div>
        ))}
        <div className="afrow" style={{ alignItems: "flex-start" }}>
          <span className="aflbl">Notes</span>
          <textarea className="afinp" style={{ textAlign: "left", height: 55 }} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <div className="asl">Maintenance schedule</div>
      <div className="amc">
        <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 14px" }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: "#22303E" }}>Default schedule</span>
          <button
            type="button"
            className="sched-reset-btn"
            onClick={async () => {
              await resetSystemSchedule(system.home_id, system.id, system.system_key);
              await onReload();
            }}
          >
            Reset to defaults
          </button>
        </div>
        {tasks.filter((task) => task.status !== "completed").map((task) => (
          <div key={task.id} className="amrow">
            <div>
              <div className="amname">{task.title}</div>
              <div className="amfreq">{task.frequency}</div>
            </div>
          </div>
        ))}
      </div>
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

function ServiceLogEditor({ log, onCancel, onSaved }: { log: ServiceLog; onCancel: () => void; onSaved: () => Promise<void> }) {
  const [title, setTitle] = useState(log.title);
  const [date, setDate] = useState(log.service_date ?? "");
  const [notes, setNotes] = useState(log.notes ?? "");
  const [kind, setKind] = useState<ServiceKind>(log.kind);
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
        <button
          type="button"
          className="slog-edit-delete"
          onClick={async () => {
            await deleteServiceLog(log.id);
            await onSaved();
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
