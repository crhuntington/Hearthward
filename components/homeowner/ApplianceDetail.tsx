"use client";

import { useState } from "react";
import { PhotoSlots, ScheduleEditor } from "@/components/homeowner/SystemDetail";
import { addCustomTask, addServiceLog, deleteAppliance, updateAppliance } from "@/lib/data";
import { APPLIANCE_CATEGORIES } from "@/lib/catalog";
import { formatDisplayDate } from "@/lib/dates";
import type { Appliance, MaintenanceTask, ServiceLog } from "@/lib/types";

export function ApplianceDetail({
  appliance,
  tasks,
  logs,
  onBack,
  onReload,
}: {
  appliance: Appliance;
  tasks: MaintenanceTask[];
  logs: ServiceLog[];
  onBack: () => void;
  onReload: () => Promise<void>;
}) {
  const [name, setName] = useState(appliance.name);
  const [category, setCategory] = useState(appliance.category ?? "Appliances");
  const [brand, setBrand] = useState(appliance.brand ?? "");
  const [model, setModel] = useState(appliance.model ?? "");
  const [serial, setSerial] = useState(appliance.serial_number ?? "");
  const [year, setYear] = useState(appliance.year_installed ? String(appliance.year_installed) : "");
  const [notes, setNotes] = useState(appliance.notes ?? "");
  const [warranty, setWarranty] = useState(appliance.warranty_expiry ?? "");
  const [lastServiced, setLastServiced] = useState(appliance.last_serviced ?? "");
  const [serviceNotes, setServiceNotes] = useState(appliance.service_notes ?? "");
  const [photos, setPhotos] = useState<string[]>(appliance.photos ?? []);
  const [addingTask, setAddingTask] = useState(false);

  async function save() {
    await updateAppliance(appliance.id, {
      name,
      category,
      brand: brand || null,
      model: model || null,
      serial_number: serial || null,
      year_installed: year ? Number(year) : null,
      notes: notes || null,
      warranty_expiry: warranty || null,
      last_serviced: lastServiced || null,
      service_notes: serviceNotes || null,
      photos,
    });
    if (lastServiced) {
      await addServiceLog({
        homeId: appliance.home_id,
        systemId: appliance.id,
        title: `${name} serviced`,
        notes: serviceNotes,
        serviceDate: lastServiced,
        kind: "DIY",
      });
    }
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
          Custom appliances
        </button>
      </div>
      <div className="adet-hdr">
        <div className="adet-title">{name}</div>
      </div>
      <PhotoSlots photos={photos} onChange={setPhotos} name={name} />
      <div className="asl">Appliance details</div>
      <div className="afc">
        <Field label="Name" value={name} onChange={setName} />
        <div className="afrow">
          <span className="aflbl">Category</span>
          <select className="afinp" value={category} onChange={(e) => setCategory(e.target.value)}>
            {APPLIANCE_CATEGORIES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <Field label="Brand" value={brand} onChange={setBrand} />
        <Field label="Model #" value={model} onChange={setModel} />
        <Field label="Serial #" value={serial} onChange={setSerial} />
        <Field label="Year installed" value={year} onChange={setYear} />
        <Field label="Warranty expiry" value={warranty} onChange={setWarranty} type="date" />
        <div className="afrow" style={{ alignItems: "flex-start" }}>
          <span className="aflbl">Notes</span>
          <textarea className="afinp" style={{ textAlign: "left", height: 55 }} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <ScheduleEditor
        homeId={appliance.home_id}
        systemId={appliance.id}
        systemKey="custom"
        tasks={tasks}
        addingTask={addingTask}
        onToggleAdd={() => setAddingTask((value) => !value)}
        onReload={onReload}
      />
      <div className="asl">Service log</div>
      <div className="afc">
        {logs.map((log) => (
          <div key={log.id} className="slog-entry">
            <div className="slog-content">
              <div className="slog-date">{formatDisplayDate(log.service_date)}</div>
              <div className="slog-title">{log.title}</div>
              <div className="slog-note">{log.notes}</div>
            </div>
          </div>
        ))}
        <Field label="Last serviced" value={lastServiced} onChange={setLastServiced} type="date" />
        <div className="afrow" style={{ alignItems: "flex-start" }}>
          <span className="aflbl">Service notes</span>
          <textarea className="afinp" style={{ textAlign: "left", height: 55 }} value={serviceNotes} onChange={(e) => setServiceNotes(e.target.value)} />
        </div>
      </div>
      <button type="button" className="asave" onClick={() => void save()}>
        Save
      </button>
      <button
        type="button"
        className="pill-btn"
        style={{ margin: "0 14px 20px", width: "calc(100% - 28px)" }}
        onClick={async () => {
          if (!confirm("Delete this appliance?")) return;
          await deleteAppliance(appliance.id);
          await onReload();
          onBack();
        }}
      >
        Delete appliance
      </button>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <div className="afrow">
      <span className="aflbl">{label}</span>
      <input className="afinp" type={type} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export async function ensureApplianceTask(appliance: Appliance, title: string) {
  if (!title.trim()) return;
  await addCustomTask({
    homeId: appliance.home_id,
    systemId: appliance.id,
    title,
    description: "",
    dueDate: new Date().toISOString().slice(0, 10),
    frequency: "Annually",
    season: "All year",
  });
}
