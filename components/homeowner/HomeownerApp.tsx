"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DesktopStage } from "@/components/DesktopStage";
import { InstallModal } from "@/components/InstallPanel";
import { BOOSTERS } from "@/lib/boosters";
import { HOME_SYSTEMS, SYSTEM_CATEGORIES, APPLIANCE_CATEGORIES } from "@/lib/catalog";
import {
  addAppliance,
  addCustomTask,
  addHomePartner,
  markTaskDone,
  requestPartnerQuote,
  signOutEverywhere,
  switchPortal,
  toggleSystem,
  updateHome,
  updateSystemDetails,
} from "@/lib/data";
import { currentSeason, formatDisplayDate, greetingForHour, todayISO } from "@/lib/dates";
import { initials, money, monthlyPayment, pct } from "@/lib/money";
import { PARTNER_CATEGORIES } from "@/lib/partners";
import { useHomeowner } from "@/lib/useHomeowner";
import type { DemoRole, Home, HomeSystem, MaintenanceTask, Partner } from "@/lib/types";

type Tab = "home" | "maint" | "value" | "partners" | "profile";

export function HomeownerApp() {
  const router = useRouter();
  const { bundle, error, reload } = useHomeowner();
  const [tab, setTab] = useState<Tab>("home");
  const [sheet, setSheet] = useState<null | { kind: string; payload?: unknown }>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  if (error) return <p style={{ padding: 20, color: "#993C1D" }}>{error}</p>;
  if (!bundle) return <p style={{ padding: 20, color: "#8C8478" }}>Loading your home…</p>;

  const home = bundle.home;
  const value = home?.estimated_value ?? 487200;
  const balance = home?.mortgage_balance ?? 300000;
  const purchase = home?.purchase_price ?? 399000;
  const equity = Math.max(0, value - balance);
  const rate = home?.interest_rate ?? 4.875;
  const firstName = bundle.profile.full_name?.split(" ")[0] || "there";
  const enabledIds = new Set(bundle.systems.filter((system) => system.enabled).map((system) => system.id));
  const openTasks = bundle.tasks
    .filter((task) => task.status !== "completed" && (!task.system_id || enabledIds.has(task.system_id)))
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));

  return (
    <DesktopStage>
      <div className="phone-app">
        <div className="scroll" ref={scrollRef}>
          {tab === "home" ? (
            <HomeTab
              firstName={firstName}
              bundleAgent={bundle.agent}
              value={value}
              purchase={purchase}
              equity={equity}
              posts={bundle.posts}
              tasks={openTasks.slice(0, 4)}
              onTab={setTab}
              onSheet={setSheet}
            />
          ) : null}
          {tab === "maint" ? (
            <MaintTab bundleSystems={bundle.systems} tasks={bundle.tasks} appliances={bundle.appliances} onReload={reload} onSheet={setSheet} />
          ) : null}
          {tab === "value" ? (
            <ValueTab home={home} value={value} balance={balance} rate={rate} onSave={reload} onTab={setTab} />
          ) : null}
          {tab === "partners" ? <PartnersTab partners={bundle.partners} homeId={home?.id ?? ""} agentName={bundle.agent?.full_name ?? "your agent"} onReload={reload} /> : null}
          {tab === "profile" ? (
            <ProfileTab
              bundleName={bundle.profile.full_name}
              email={bundle.profile.email}
              home={home}
              agentName={bundle.agent?.full_name ?? null}
              agentCompany={bundle.agent?.company ?? null}
              onReload={reload}
              onInstall={() => setInstallOpen(true)}
              onSignOut={async () => {
                await signOutEverywhere();
                router.push("/login");
              }}
              onSwitch={(role) => {
                switchPortal(role);
                router.push(role === "agent" ? "/agent" : role === "lender" ? "/lender" : "/dashboard");
              }}
            />
          ) : null}
        </div>
        <nav className="bottom-nav">
          {(
            [
              ["home", "Home"],
              ["maint", "Maintenance"],
              ["value", "Value"],
              ["partners", "Partners"],
              ["profile", "Profile"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
              <NavIcon name={id} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>

      {sheet?.kind === "call" ? (
        <Sheet title="Call" onClose={() => setSheet(null)}>
          <p style={{ fontSize: 13, color: "#3D4B5C" }}>Calling {bundle.agent?.full_name ?? "your agent"} at {bundle.agent?.phone ?? "801-555-0199"}.</p>
          <a className="login-btn" href={`tel:${bundle.agent?.phone ?? "8015550199"}`} style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
            Open phone
          </a>
        </Sheet>
      ) : null}
      {sheet?.kind === "message" ? (
        <MessageSheet name={bundle.agent?.full_name ?? "your agent"} onClose={() => setSheet(null)} />
      ) : null}
      {sheet?.kind === "agent" ? (
        <Sheet title={bundle.agent?.full_name ?? "Your agent"} onClose={() => setSheet(null)}>
          <p style={{ fontSize: 13, color: "#8C8478" }}>{bundle.agent?.company}</p>
          <p style={{ fontSize: 13, marginTop: 8 }}>{bundle.agent?.email}</p>
          <p style={{ fontSize: 13 }}>{bundle.agent?.phone}</p>
        </Sheet>
      ) : null}
      {sheet?.kind === "done" ? (
        <MarkDoneForm
          task={sheet.payload as MaintenanceTask}
          onClose={() => setSheet(null)}
          onSaved={async () => {
            setSheet(null);
            await reload();
          }}
        />
      ) : null}
      {sheet?.kind === "history" ? (
        <Sheet title={(sheet.payload as MaintenanceTask).title} onClose={() => setSheet(null)}>
          <p style={{ fontSize: 12, color: "#8C8478" }}>{formatDisplayDate((sheet.payload as MaintenanceTask).completed_at)}</p>
          <p style={{ fontSize: 13, marginTop: 8 }}>{(sheet.payload as MaintenanceTask).completed_notes || "No notes"}</p>
          {(sheet.payload as MaintenanceTask).completed_cost ? (
            <p style={{ fontSize: 13, marginTop: 8 }}>Cost: {money((sheet.payload as MaintenanceTask).completed_cost)}</p>
          ) : null}
        </Sheet>
      ) : null}
      <InstallModal open={installOpen} onClose={() => setInstallOpen(false)} />
    </DesktopStage>
  );
}

function HomeTab({
  firstName,
  bundleAgent,
  value,
  purchase,
  equity,
  posts,
  tasks,
  onTab,
  onSheet,
}: {
  firstName: string;
  bundleAgent: { full_name: string | null; company: string | null } | null;
  value: number;
  purchase: number;
  equity: number;
  posts: { id: string; text: string; time: string }[];
  tasks: MaintenanceTask[];
  onTab: (tab: Tab) => void;
  onSheet: (sheet: { kind: string; payload?: unknown }) => void;
}) {
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  return (
    <div className="tab active" id="tab-home">
      <div className="phd" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ color: "#fff", fontSize: 18, fontWeight: 600 }}>
            {greetingForHour()}, {firstName}
          </div>
          <div style={{ color: "rgba(255,255,255,.55)", fontSize: 12, marginTop: 2 }}>{today}</div>
        </div>
      </div>
      {bundleAgent ? (
        <div className="agent-card">
          <div className="agent-card-label">
            <span>YOUR AGENT</span>
          </div>
          <div className="agent-card-body">
            <div className="agent-row">
              <div className="avatar agent-av">{initials(bundleAgent.full_name, "JM")}</div>
              <div>
                <div className="agent-name">{bundleAgent.full_name}</div>
                <div className="agent-meta">{bundleAgent.company}</div>
              </div>
            </div>
            <div className="btn-row">
              <button type="button" className="pill-btn-primary" onClick={() => onSheet({ kind: "call" })}>
                Call
              </button>
              <button type="button" className="pill-btn" onClick={() => onSheet({ kind: "message" })}>
                Message
              </button>
              <button type="button" className="pill-btn" onClick={() => onSheet({ kind: "agent" })}>
                Profile
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <div className="val-label">Estimated home value</div>
          <div className="val-hero-row">
            <div>
              <div className="val-big">{money(value)}</div>
              <div className="val-up">↑ +2.6% this year</div>
            </div>
            <svg width="55" height="34" viewBox="0 0 64 40">
              <polyline points="0,36 11,30 22,32 32,22 43,16 54,9 64,4" fill="none" stroke="#C4694A" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              <circle cx="64" cy="4" r="3" fill="#C4694A" />
            </svg>
          </div>
        </div>
        <div className="val-stat-strip">
          <div className="val-stat">
            <div className="val-stat-label">Purchase Price</div>
            <div className="val-stat-val">{money(purchase)}</div>
          </div>
          <div className="val-stat">
            <div className="val-stat-label">Equity</div>
            <div className="val-stat-val equity">{money(equity)}</div>
          </div>
          <div className="val-stat">
            <div className="val-stat-label">Est. Value</div>
            <div className="val-stat-val">{money(value)}</div>
          </div>
        </div>
      </div>
      <div className="sl">From your agent</div>
      {posts.map((post) => (
        <div className="agent-post" key={post.id}>
          <div className="avatar" style={{ width: 30, height: 30, fontSize: 11, flexShrink: 0 }}>
            {initials(bundleAgent?.full_name, "JM")}
          </div>
          <div>
            <div className="post-text">{post.text}</div>
            <div className="post-time">{post.time}</div>
          </div>
        </div>
      ))}
      <div className="sl">Coming up</div>
      <div className="card">
        {tasks.map((task) => (
          <button
            key={task.id}
            type="button"
            className="task-row"
            onClick={() => onSheet({ kind: "done", payload: task })}
            style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}
          >
            <div className="task-circle" />
            <div className="task-info">
              <div className="task-name">{task.title}</div>
              <div className="task-due">Due {formatDisplayDate(task.due_date)}</div>
            </div>
            <span className={`badge ${task.status === "overdue" ? "bo" : task.status === "due" ? "bs" : "bg"}`}>
              {task.status === "overdue" ? "Overdue" : task.status === "due" ? "Soon" : "On track"}
            </span>
          </button>
        ))}
        {tasks.length === 0 ? <p style={{ padding: 16, fontSize: 13, color: "#8C8478" }}>You are caught up.</p> : null}
      </div>
      <div style={{ padding: "0 14px 12px" }}>
        <button type="button" className="pill-btn" onClick={() => onTab("maint")}>
          Open maintenance
        </button>
      </div>
    </div>
  );
}

function MaintTab({
  bundleSystems,
  tasks,
  appliances,
  onReload,
  onSheet,
}: {
  bundleSystems: HomeSystem[];
  tasks: MaintenanceTask[];
  appliances: { id: string; name: string; category: string | null; brand: string | null }[];
  onReload: () => Promise<void>;
  onSheet: (sheet: { kind: string; payload?: unknown }) => void;
}) {
  const [inner, setInner] = useState<"tasks" | "apps" | "history">("tasks");
  const [period, setPeriod] = useState<"m" | "n" | "all">("m");
  const [filter, setFilter] = useState("all");
  const [manage, setManage] = useState(false);
  const [detail, setDetail] = useState<HomeSystem | null>(null);
  const [addTask, setAddTask] = useState(false);
  const [addApp, setAddApp] = useState(false);

  const enabledIds = new Set(bundleSystems.filter((system) => system.enabled).map((system) => system.id));
  const systemMap = new Map(bundleSystems.map((system) => [system.id, system]));
  const open = tasks.filter((task) => task.status !== "completed" && (!task.system_id || enabledIds.has(task.system_id)));
  const now = new Date();
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
  const nextEnd = new Date(now.getFullYear(), now.getMonth() + 4, 0).toISOString().slice(0, 10);
  const filtered = open.filter((task) => {
    if (filter !== "all" && task.system_id && systemMap.get(task.system_id)?.system_key !== filter) return false;
    if (period === "all") return true;
    if (!task.due_date) return period === "m";
    if (period === "m") return task.due_date <= monthEnd || task.status === "overdue";
    return task.due_date > monthEnd && task.due_date <= nextEnd;
  });
  const history = tasks.filter((task) => task.status === "completed").sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));

  if (detail) {
    return <SystemDetail system={detail} tasks={tasks.filter((task) => task.system_id === detail.id)} onBack={() => setDetail(null)} onReload={onReload} />;
  }

  return (
    <div className="tab active" id="tab-maint">
      <div className="phl" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div className="phl-title">Maintenance</div>
        <button type="button" onClick={() => setManage(true)} style={{ fontSize: 11, fontWeight: 600, color: "#C4694A", background: "rgba(196,105,74,.1)", border: ".5px solid rgba(196,105,74,.3)", borderRadius: 8, padding: "5px 10px" }}>
          ☰ Manage
        </button>
      </div>
      <div className="inner-tabs">
        <button type="button" className={`inner-tab ${inner === "tasks" ? "active" : ""}`} id="itab-tasks" onClick={() => setInner("tasks")}>
          Tasks
        </button>
        <button type="button" className={`inner-tab ${inner === "apps" ? "active" : ""}`} id="itab-apps" onClick={() => setInner("apps")}>
          Home Systems
        </button>
        <button type="button" className={`inner-tab ${inner === "history" ? "active" : ""}`} id="itab-history" onClick={() => setInner("history")}>
          History
        </button>
      </div>

      {inner === "tasks" ? (
        <div id="view-tasks">
          <div className="period-tabs">
            <button type="button" className={`period-tab ${period === "m" ? "active" : ""}`} id="ptab-m" onClick={() => setPeriod("m")}>
              This Month
            </button>
            <button type="button" className={`period-tab ${period === "n" ? "active" : ""}`} id="ptab-n" onClick={() => setPeriod("n")}>
              Next
            </button>
            <button type="button" className={`period-tab ${period === "all" ? "active" : ""}`} onClick={() => setPeriod("all")}>
              All
            </button>
          </div>
          <div className="s-tabs">
            <button type="button" className={`s-tab ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>
              All systems
            </button>
            {bundleSystems.filter((system) => system.enabled).map((system) => (
              <button key={system.id} type="button" className={`s-tab ${filter === system.system_key ? "active" : ""}`} onClick={() => setFilter(system.system_key)}>
                {system.name}
              </button>
            ))}
          </div>
          {filtered.map((task) => (
            <div key={task.id} className={`task-card ${task.status === "overdue" ? "overdue" : ""}`}>
              <div className="task-top">
                <div className="task-title">{task.title}</div>
                <span className={`badge ${task.status === "overdue" ? "bo" : task.status === "due" ? "bs" : "bg"}`}>
                  {task.status === "overdue" ? "Overdue" : `Due ${formatDisplayDate(task.due_date)}`}
                </span>
              </div>
              <div className="task-desc">{task.description}</div>
              <div className="task-meta">
                <span className="meta-tag">{formatDisplayDate(task.due_date)}</span>
                <span className="meta-tag">{task.system_id ? systemMap.get(task.system_id)?.name : "Custom"}</span>
              </div>
              <div className="task-footer">
                <button type="button" className="mark-done-btn" onClick={() => onSheet({ kind: "done", payload: task })}>
                  ✓ Mark done
                </button>
                <span className="freq-label">{task.frequency}</span>
              </div>
            </div>
          ))}
          <button type="button" className="add-btn-dashed" onClick={() => setAddTask(true)}>
            + Add custom task
          </button>
        </div>
      ) : null}

      {inner === "apps" ? (
        <div id="view-apps">
          {SYSTEM_CATEGORIES.map((category) => (
            <div key={category}>
              <div className="app-cat-hdr">
                <div className="app-cat-title">{category}</div>
              </div>
              <div className="app-list">
                {bundleSystems
                  .filter((system) => system.category === category && system.enabled)
                  .map((system) => (
                    <button key={system.id} type="button" className="app-row" onClick={() => setDetail(system)} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
                      <div className="app-icon-wrap">{HOME_SYSTEMS.find((item) => item.key === system.system_key)?.short ?? "SY"}</div>
                      <div className="app-info">
                        <div className="app-name">{system.name}</div>
                        <div className="app-sub">{[system.brand, system.model, system.install_year].filter(Boolean).join(" · ") || "Tap to add details"}</div>
                      </div>
                      <div className="app-right">
                        <div className={`dot ${system.brand ? "green" : "empty"}`} />
                      </div>
                    </button>
                  ))}
              </div>
            </div>
          ))}
          {appliances.length ? (
            <>
              <div className="sl">Custom appliances</div>
              <div className="app-list">
                {appliances.map((item) => (
                  <div key={item.id} className="app-row">
                    <div className="app-info">
                      <div className="app-name">{item.name}</div>
                      <div className="app-sub">{[item.brand, item.category].filter(Boolean).join(" · ")}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : null}
          <button type="button" className="caf-save-btn" onClick={() => setAddApp(true)}>
            + Add custom appliance
          </button>
        </div>
      ) : null}

      {inner === "history" ? (
        <div id="view-history" style={{ padding: "0 0 20px" }}>
          <div style={{ padding: "14px 14px 8px" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#22303E" }}>Completion history</div>
            <div style={{ fontSize: 12, color: "#8C8478" }}>A log of all completed maintenance tasks</div>
          </div>
          {history.map((task) => (
            <button
              key={task.id}
              type="button"
              className="task-card"
              onClick={() => onSheet({ kind: "history", payload: task })}
              style={{ display: "block", textAlign: "left" }}
            >
              <div className="task-title">{task.title}</div>
              <div className="task-desc">{formatDisplayDate(task.completed_at)}</div>
              <div className="task-meta">
                <span className="meta-tag">{task.system_id ? systemMap.get(task.system_id)?.name : "Custom"}</span>
              </div>
            </button>
          ))}
          {history.length === 0 ? <div style={{ padding: 32, textAlign: "center", color: "#8C8478", fontSize: 13 }}>No completed tasks yet.</div> : null}
        </div>
      ) : null}

      {manage ? (
        <Sheet title="My appliances" onClose={() => setManage(false)}>
          <p style={{ fontSize: 12, color: "#8C8478", marginBottom: 8 }}>Toggle off anything you don&apos;t want to track</p>
          {bundleSystems.map((system) => (
            <div key={system.id} className="manage-app-row">
              <div className="manage-app-icon">{HOME_SYSTEMS.find((item) => item.key === system.system_key)?.short ?? "SY"}</div>
              <div style={{ flex: 1 }}>
                <div className="manage-app-name">{system.name}</div>
                <div className="manage-app-cat">{system.category}</div>
              </div>
              <label className="hw-toggle">
                <input
                  type="checkbox"
                  checked={system.enabled}
                  onChange={async (event) => {
                    await toggleSystem(system.id, event.target.checked);
                    await onReload();
                  }}
                />
                <span className="hw-toggle-slider" />
              </label>
            </div>
          ))}
        </Sheet>
      ) : null}

      {addTask ? <AddTaskForm homeId={bundleSystems[0]?.home_id ?? ""} systems={bundleSystems} onClose={() => setAddTask(false)} onSaved={onReload} /> : null}
      {addApp ? <AddApplianceForm homeId={bundleSystems[0]?.home_id ?? ""} onClose={() => setAddApp(false)} onSaved={onReload} /> : null}
    </div>
  );
}

function SystemDetail({
  system,
  tasks,
  onBack,
  onReload,
}: {
  system: HomeSystem;
  tasks: MaintenanceTask[];
  onBack: () => void;
  onReload: () => Promise<void>;
}) {
  const [brand, setBrand] = useState(system.brand ?? "");
  const [model, setModel] = useState(system.model ?? "");
  const [year, setYear] = useState(system.install_year ? String(system.install_year) : "");
  const [notes, setNotes] = useState(system.notes ?? "");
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
      <div className="asl">Equipment ID</div>
      <div className="afc">
        <div className="afrow">
          <span className="aflbl">Brand</span>
          <input className="afinp" value={brand} onChange={(e) => setBrand(e.target.value)} />
        </div>
        <div className="afrow">
          <span className="aflbl">Model #</span>
          <input className="afinp" value={model} onChange={(e) => setModel(e.target.value)} />
        </div>
        <div className="afrow">
          <span className="aflbl">Year</span>
          <input className="afinp" value={year} onChange={(e) => setYear(e.target.value)} />
        </div>
        <div className="afrow">
          <span className="aflbl">Notes</span>
          <textarea className="afinp" style={{ textAlign: "left", height: 55 }} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <div className="asl">Maintenance schedule</div>
      <div className="amc">
        {tasks.filter((task) => task.status !== "completed").map((task) => (
          <div key={task.id} className="amrow">
            <div>
              <div className="amname">{task.title}</div>
              <div className="amfreq">{task.frequency}</div>
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="asave"
        onClick={async () => {
          await updateSystemDetails(system.id, {
            brand: brand || null,
            model: model || null,
            install_year: year ? Number(year) : null,
            notes: notes || null,
          });
          await onReload();
          onBack();
        }}
      >
        Save
      </button>
    </div>
  );
}

function ValueTab({
  home,
  value,
  balance,
  rate,
  onSave,
  onTab,
}: {
  home: Home | null;
  value: number;
  balance: number;
  rate: number;
  onSave: () => Promise<void>;
  onTab: (tab: Tab) => void;
}) {
  const [section, setSection] = useState<"ov" | "mo" | "boost">("ov");
  const [sale, setSale] = useState(value);
  const [loan, setLoan] = useState(balance);
  const [price, setPrice] = useState(value);
  const [down, setDown] = useState(Math.round(value * 0.2));
  const [calcRate, setCalcRate] = useState(6.5);
  const [term, setTerm] = useState(30);
  const [editValue, setEditValue] = useState(String(value));
  const [editPurchase, setEditPurchase] = useState(String(home?.purchase_price ?? 399000));
  const [editBalance, setEditBalance] = useState(String(balance));
  const [boostCat, setBoostCat] = useState("all");
  const [openBoost, setOpenBoost] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const market = 6.89;
  const pi = monthlyPayment(Math.max(0, price - down), calcRate, term);
  const tax = Math.round(((home?.property_tax ?? 2440) / 12) * 100) / 100;
  const ins = Math.round(((home?.insurance ?? 1044) / 12) * 100) / 100;
  const selectedBoosters = BOOSTERS.filter((item) => selected[item.id]);
  const cost = selectedBoosters.reduce((sum, item) => sum + item.cost, 0);
  const added = selectedBoosters.reduce((sum, item) => sum + item.valueAdded, 0);

  return (
    <div className="tab active" id="tab-value">
      <div className="phd">
        <div className="phd-title">Home Value</div>
        <div className="phd-sub">
          {home?.address ?? "Your home"} · Updated today
        </div>
      </div>
      <div className="s-tabs">
        <button type="button" className={`s-tab ${section === "ov" ? "active" : ""}`} id="stab-ov" onClick={() => setSection("ov")}>
          Overview
        </button>
        <button type="button" className={`s-tab ${section === "mo" ? "active" : ""}`} id="stab-mo" onClick={() => setSection("mo")}>
          Mortgage Calc
        </button>
        <button type="button" className={`s-tab ${section === "boost" ? "active" : ""}`} id="stab-boost" onClick={() => setSection("boost")}>
          Increase Value
        </button>
      </div>
      {section === "ov" ? (
        <div id="section-ov">
          <div className="card" style={{ marginTop: 2 }}>
            <div className="card-pad" style={{ paddingBottom: 8 }}>
              <div className="val-label">Estimated value</div>
              <div className="val-big">{money(value)}</div>
              <div className="val-up">↑ {money(Math.max(0, value - (home?.purchase_price ?? 399000)))} since purchase</div>
            </div>
            <div className="chart-wrap">
              <div className="chart-bars">
                {[35, 42, 50, 62, 78, 100].map((height, index) => (
                  <div key={height} className={`bar ${index === 5 ? "hi" : ""}`} style={{ height: `${height}%` }} />
                ))}
              </div>
              <div className="chart-labels">
                <span className="chart-lbl">2020</span>
                <span className="chart-lbl">2025</span>
              </div>
            </div>
          </div>
          <div className="sl">Equity calculator</div>
          <div className="equity-row">
            <div className="equity-cell">
              <div className="equity-cell-label">Value</div>
              <div className="equity-cell-val">{money(sale)}</div>
            </div>
            <div className="equity-cell">
              <div className="equity-cell-label">Balance</div>
              <div className="equity-cell-val">{money(loan)}</div>
            </div>
            <div className="equity-cell highlighted">
              <div className="equity-cell-label">Equity</div>
              <div className="equity-cell-val">{money(Math.max(0, sale - loan))}</div>
            </div>
          </div>
          <div className="card">
            <div className="calc-field">
              <div className="calc-label">
                <span>Home Sale Price</span>
                <span className="val-display">{money(sale)}</span>
              </div>
              <input type="range" min={200000} max={1500000} step={1000} value={sale} onChange={(e) => setSale(Number(e.target.value))} />
            </div>
            <div className="calc-field">
              <div className="calc-label">
                <span>Loan Balance</span>
                <span className="val-display">{money(loan)}</span>
              </div>
              <input type="range" min={0} max={1200000} step={1000} value={loan} onChange={(e) => setLoan(Number(e.target.value))} />
            </div>
          </div>
          <div className="card card-pad">
            <div className="val-label">Edit saved numbers</div>
            <label className="input-label">Estimated value</label>
            <input className="login-input" value={editValue} onChange={(e) => setEditValue(e.target.value)} />
            <label className="input-label" style={{ marginTop: 8 }}>
              Purchase price
            </label>
            <input className="login-input" value={editPurchase} onChange={(e) => setEditPurchase(e.target.value)} />
            <label className="input-label" style={{ marginTop: 8 }}>
              Mortgage balance
            </label>
            <input className="login-input" value={editBalance} onChange={(e) => setEditBalance(e.target.value)} />
            <button
              type="button"
              className="login-btn"
              onClick={async () => {
                if (!home) return;
                await updateHome(home.id, {
                  estimated_value: Number(editValue),
                  purchase_price: Number(editPurchase),
                  mortgage_balance: Number(editBalance),
                });
                await onSave();
              }}
            >
              Save value details
            </button>
          </div>
        </div>
      ) : null}
      {section === "mo" ? (
        <div id="section-mo">
          <div className="mort-result">
            <div className="mort-result-label">Estimated monthly payment</div>
            <div className="mort-result-amount">{money(pi + tax + ins)}</div>
            <div className="mort-result-sub">
              {term}-yr fixed · {money(Math.max(0, price - down))} loan
            </div>
            <div className="mort-breakdown">
              <div className="mort-cell">
                <div className="mort-cell-label">Principal & Interest</div>
                <div className="mort-cell-val">{money(pi)}</div>
              </div>
              <div className="mort-cell">
                <div className="mort-cell-label">Tax (est.)</div>
                <div className="mort-cell-val">{money(tax)}</div>
              </div>
              <div className="mort-cell">
                <div className="mort-cell-label">Insurance</div>
                <div className="mort-cell-val">{money(ins)}</div>
              </div>
            </div>
          </div>
          <div className="input-row">
            <div className="input-label">Home price</div>
            <input className="login-input" type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
          </div>
          <div className="input-row">
            <div className="input-label">Down payment</div>
            <input className="login-input" type="number" value={down} onChange={(e) => setDown(Number(e.target.value))} />
          </div>
          <div className="input-row">
            <div className="input-label">Interest rate {calcRate}%</div>
            <input type="range" min={3} max={12} step={0.125} value={calcRate} onChange={(e) => setCalcRate(Number(e.target.value))} />
          </div>
          <div className="input-row">
            <div className="seg-control">
              {[10, 15, 20, 30].map((years) => (
                <button key={years} type="button" className={`seg-btn ${term === years ? "active" : ""}`} onClick={() => setTerm(years)}>
                  {years} yr
                </button>
              ))}
            </div>
          </div>
          <div className="card card-pad">
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div>
                <div className="val-label">Your rate</div>
                <div className="val-big" style={{ fontSize: 22 }}>
                  {pct(rate)}
                </div>
              </div>
              <div>
                <div className="val-label">Market rate</div>
                <div className="val-big" style={{ fontSize: 22 }}>
                  {pct(market, 2)}
                </div>
              </div>
            </div>
            <p style={{ fontSize: 12, color: rate < market ? "#3B6D11" : "#993C1D", marginTop: 8 }}>
              {rate < market
                ? "Your current rate is below the market average. No refinance action needed right now."
                : "Market rates moved. Ask your lender for a quote."}
            </p>
          </div>
        </div>
      ) : null}
      {section === "boost" ? (
        <div id="section-boost">
          <div className="boost-intro">
            <div className="boost-intro-title">Top 10 improvements that build value</div>
            <div className="boost-intro-sub">Tap any project to learn more. Toggle projects to see estimated cost vs. value added.</div>
          </div>
          <div className="cat-filter">
            {["all", "exterior", "kitchen", "bath", "energy", "interior"].map((cat) => (
              <button key={cat} type="button" className={`cf-btn ${boostCat === cat ? "sel" : ""}`} onClick={() => setBoostCat(cat)}>
                {cat[0].toUpperCase() + cat.slice(1)}
              </button>
            ))}
          </div>
          {BOOSTERS.filter((item) => boostCat === "all" || item.category === boostCat).map((item) => (
            <div key={item.id} className="project-card">
              <div className="project-top" onClick={() => setOpenBoost(openBoost === item.id ? null : item.id)} style={{ cursor: "pointer" }}>
                <div className="project-icon-wrap ic-green">#{item.rank}</div>
                <div className="project-info">
                  <div className="project-name">{item.name}</div>
                  <div className="project-cat">{item.category}</div>
                </div>
                <div className="roi-badge">{item.roi}</div>
              </div>
              {openBoost === item.id ? (
                <div style={{ padding: "0 12px 12px", fontSize: 12, color: "#3D4B5C", lineHeight: 1.6 }}>
                  {item.detail}
                  <div style={{ marginTop: 8 }}>
                    Cost {money(item.cost)} · Value added {money(item.valueAdded)}
                  </div>
                  <label style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center" }}>
                    <input type="checkbox" checked={Boolean(selected[item.id])} onChange={(e) => setSelected((cur) => ({ ...cur, [item.id]: e.target.checked }))} />
                    Include in my plan
                  </label>
                  <button
                    type="button"
                    className="pill-btn-primary"
                    style={{ marginTop: 8 }}
                    onClick={() => home && requestPartnerQuote({ homeId: home.id, partnerName: item.name, message: `Quote request for ${item.name}` })}
                  >
                    Request partner quote
                  </button>
                </div>
              ) : null}
            </div>
          ))}
          {selectedBoosters.length ? (
            <div className="card card-pad">
              Selected projects: cost {money(cost)} · estimated value added {money(added)}
            </div>
          ) : null}
          <div style={{ padding: "0 14px 16px" }}>
            <button type="button" className="login-btn" onClick={() => onTab("profile")}>
              Strategize with your agent
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function PartnersTab({
  partners,
  homeId,
  agentName,
  onReload,
}: {
  partners: Partner[];
  homeId: string;
  agentName: string;
  onReload: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [active, setActive] = useState<Partner | null>(null);
  const [adding, setAdding] = useState(false);
  const [quote, setQuote] = useState(false);
  const filtered = partners.filter((partner) => {
    const matchesCat = cat === "All" || partner.category === cat;
    const matchesQuery = partner.name.toLowerCase().includes(query.toLowerCase());
    return matchesCat && matchesQuery;
  });

  if (active) {
    return (
      <div className="tab active" id="tab-partners">
        <div className="phd">
          <button type="button" className="back-btn" onClick={() => setActive(null)} style={{ background: "none", border: "none", color: "#fff" }}>
            ← Back
          </button>
          <div style={{ color: "#fff", fontSize: 16, fontWeight: 600, marginTop: 8 }}>{active.name}</div>
          <div style={{ color: "rgba(255,255,255,.6)", fontSize: 12 }}>
            {active.rating ? `★ ${active.rating} · ${active.reviews} reviews` : active.meta}
          </div>
        </div>
        {active.discount ? (
          <div className="discount-card" style={{ marginTop: 8 }}>
            <div className="discount-title">{active.discount} partner discount</div>
          </div>
        ) : null}
        <div className="action-row">
          <a className="action-btn" href={`tel:${active.phone}`}>
            Call
          </a>
          <button type="button" className="action-btn" onClick={() => setQuote(true)}>
            Message
          </button>
          <button type="button" className="action-btn" onClick={() => setQuote(true)}>
            Request Quote
          </button>
        </div>
        <div className="bio-card">
          <div className="bio-label">About</div>
          <div className="bio-text">{active.about}</div>
        </div>
        {active.endorsement ? (
          <div className="endorse-card">
            <div className="endorse-text">&ldquo;{active.endorsement}&rdquo;</div>
          </div>
        ) : null}
        {quote ? (
          <Sheet title={`Request quote · ${active.name}`} onClose={() => setQuote(false)}>
            <QuoteForm
              onSubmit={async (message) => {
                await requestPartnerQuote({ homeId, partnerName: active.name, message });
                setQuote(false);
              }}
            />
          </Sheet>
        ) : null}
      </div>
    );
  }

  return (
    <div className="tab active" id="tab-partners">
      <div className="phd">
        <div className="phd-title">Trusted Partners</div>
        <div className="phd-sub">Curated by {agentName}</div>
      </div>
      <div style={{ padding: "10px 14px" }}>
        <input className="login-input" placeholder="Search partners" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="s-tabs">
        {PARTNER_CATEGORIES.map((item) => (
          <button key={item} type="button" className={`s-tab ${cat === item ? "active" : ""}`} onClick={() => setCat(item)}>
            {item}
          </button>
        ))}
      </div>
      <div className="pcard">
        {filtered.map((partner) => (
          <button key={partner.id} type="button" className="prow" onClick={() => setActive(partner)} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
            <div className="pavatar">{partner.initials}</div>
            <div className="pinfo">
              <div className="pname">{partner.name}</div>
              <div className="pmeta">{partner.meta}</div>
            </div>
            {partner.discount ? <span className="disc-badge">{partner.discount}</span> : null}
          </button>
        ))}
      </div>
      <button type="button" className="add-btn-dashed" onClick={() => setAdding(true)}>
        + Add your own partner
      </button>
      {adding ? (
        <Sheet title="Add your own partner" onClose={() => setAdding(false)}>
          <AddPartnerForm
            onSubmit={async (input) => {
              await addHomePartner({ homeId, ...input });
              setAdding(false);
              await onReload();
            }}
          />
        </Sheet>
      ) : null}
    </div>
  );
}

function ProfileTab({
  bundleName,
  email,
  home,
  agentName,
  agentCompany,
  onReload,
  onInstall,
  onSignOut,
  onSwitch,
}: {
  bundleName: string | null;
  email: string | null;
  home: Home | null;
  agentName: string | null;
  agentCompany: string | null;
  onReload: () => Promise<void>;
  onInstall: () => void;
  onSignOut: () => Promise<void>;
  onSwitch: (role: DemoRole) => void;
}) {
  const [pdf, setPdf] = useState<string | null>(null);
  const [name, setName] = useState(home?.name ?? "");
  const [address, setAddress] = useState(home?.address ?? "");
  return (
    <div className="tab active" id="tab-profile">
      <div className="profile-header">
        <div className="avatar terra" style={{ width: 46, height: 46, fontSize: 14 }}>
          {initials(bundleName, "SC")}
        </div>
        <div>
          <div className="pro-name">{bundleName}</div>
          <div className="pro-email">{email}</div>
          <div className="pro-badge">Covered by agent · Free</div>
        </div>
      </div>
      <div className="sl">Home details</div>
      <div className="card card-pad">
        <label className="input-label">Nickname</label>
        <input className="login-input" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="input-label" style={{ marginTop: 8 }}>
          Address
        </label>
        <input className="login-input" value={address} onChange={(e) => setAddress(e.target.value)} />
        <button
          type="button"
          className="login-btn"
          onClick={async () => {
            if (!home) return;
            await updateHome(home.id, { name, address });
            await onReload();
          }}
        >
          Save home
        </button>
      </div>
      <div className="sl">Real estate agent</div>
      <div className="card card-pad">
        <div className="agent-name">{agentName ?? "No agent connected"}</div>
        <div className="agent-meta">{agentCompany}</div>
      </div>
      <div className="sl">Document vault</div>
      <div className="card">
        {["Home Inspection Report", "Closing Disclosure", "Homeowners Insurance"].map((doc) => (
          <button key={doc} type="button" className="doc-row" onClick={() => setPdf(doc)} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
            <span className="pdf-badge">PDF</span>
            <div className="doc-info">
              <div className="doc-name">{doc}</div>
              <div className="doc-meta">Tap to view</div>
            </div>
          </button>
        ))}
      </div>
      <div className="sl">Install & testing</div>
      <div className="card card-pad">
        <button type="button" className="login-btn" onClick={onInstall}>
          Install on Phone / QR Code
        </button>
        <div className="portal-switch" style={{ marginTop: 10 }}>
          <button type="button" className="sel" onClick={() => onSwitch("homeowner")}>
            Homeowner
          </button>
          <button type="button" onClick={() => onSwitch("agent")}>
            Agent
          </button>
          <button type="button" onClick={() => onSwitch("lender")}>
            Lender
          </button>
        </div>
      </div>
      <div style={{ padding: "0 14px 24px" }}>
        <button type="button" className="login-btn" onClick={onSignOut}>
          Sign out
        </button>
      </div>
      {pdf ? (
        <div className="pdf-viewer" id="pdf-viewer" style={{ display: "flex" }}>
          <div className="pdf-viewer-header">
            <button type="button" onClick={() => setPdf(null)} style={{ width: 30, height: 30, borderRadius: "50%", background: "rgba(255,255,255,.15)", border: "none", color: "#fff" }}>
              ←
            </button>
            <div className="pdf-viewer-title">{pdf}</div>
          </div>
          <div className="pdf-viewer-scroll">
            <div className="pdf-page">
              <div className="pdf-page-header">
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: "#22303E" }}>{pdf}</div>
                  <div style={{ fontSize: 11, color: "#8C8478" }}>{home?.address}</div>
                </div>
                <div className="pdf-page-num">Page 1 of 1</div>
              </div>
              <p style={{ fontSize: 12, color: "#3D4B5C", lineHeight: 1.6 }}>
                Sample document preview for {pdf}. Inspection notes, coverage details, and closing figures appear here in the full vault.
              </p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>{title}</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>{children}</div>
      </div>
    </div>
  );
}

function MessageSheet({ name, onClose }: { name: string; onClose: () => void }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <Sheet title={`Message ${name}`} onClose={onClose}>
      <textarea className="caf-textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message" />
      <button
        type="button"
        className="login-btn"
        onClick={() => {
          setSent(true);
        }}
      >
        {sent ? "Sent" : "Send"}
      </button>
    </Sheet>
  );
}

function MarkDoneForm({
  task,
  onClose,
  onSaved,
}: {
  task: MaintenanceTask;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(todayISO());
  const [cost, setCost] = useState("");
  return (
    <Sheet title="Mark done" onClose={onClose}>
      <p style={{ fontSize: 13, marginBottom: 8 }}>{task.title}</p>
      <label className="input-label">Date</label>
      <input className="login-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <label className="input-label" style={{ marginTop: 8 }}>
        Cost (optional)
      </label>
      <input className="login-input" value={cost} onChange={(e) => setCost(e.target.value)} />
      <label className="input-label" style={{ marginTop: 8 }}>
        Note
      </label>
      <textarea className="caf-textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <button
        type="button"
        className="login-btn"
        onClick={async () => {
          await markTaskDone(task.id, notes, { completedAt: date, cost: cost ? Number(cost) : null });
          await onSaved();
        }}
      >
        Save to history
      </button>
    </Sheet>
  );
}

function AddTaskForm({
  homeId,
  systems,
  onClose,
  onSaved,
}: {
  homeId: string;
  systems: HomeSystem[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [systemId, setSystemId] = useState(systems[0]?.id ?? "");
  return (
    <Sheet title="Add custom task" onClose={onClose}>
      <input className="login-input" placeholder="Task name" value={title} onChange={(e) => setTitle(e.target.value)} />
      <select className="login-input" style={{ marginTop: 8 }} value={systemId} onChange={(e) => setSystemId(e.target.value)}>
        {systems.map((system) => (
          <option key={system.id} value={system.id}>
            {system.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="login-btn"
        onClick={async () => {
          await addCustomTask({
            homeId,
            systemId: systemId || null,
            title,
            description: "",
            dueDate: todayISO(),
            frequency: "Annually",
            season: currentSeason(),
          });
          await onSaved();
          onClose();
        }}
      >
        Save task
      </button>
    </Sheet>
  );
}

function AddApplianceForm({ homeId, onClose, onSaved }: { homeId: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Appliances");
  const [brand, setBrand] = useState("");
  return (
    <Sheet title="Add custom appliance" onClose={onClose}>
      <input className="login-input" placeholder="Appliance name" value={name} onChange={(e) => setName(e.target.value)} />
      <select className="login-input" style={{ marginTop: 8 }} value={category} onChange={(e) => setCategory(e.target.value)}>
        {APPLIANCE_CATEGORIES.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <input className="login-input" style={{ marginTop: 8 }} placeholder="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
      <button
        type="button"
        className="login-btn"
        onClick={async () => {
          await addAppliance({
            home_id: homeId,
            name,
            category,
            brand,
            model: null,
            serial_number: null,
            purchase_date: null,
            warranty_expiry: null,
            notes: null,
          });
          await onSaved();
          onClose();
        }}
      >
        Save appliance
      </button>
    </Sheet>
  );
}

function AddPartnerForm({
  onSubmit,
}: {
  onSubmit: (input: { name: string; category: string; phone: string; notes: string }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("HVAC");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  return (
    <form
      onSubmit={async (event: FormEvent) => {
        event.preventDefault();
        await onSubmit({ name, category, phone, notes });
      }}
    >
      <input className="login-input" placeholder="Business name" value={name} onChange={(e) => setName(e.target.value)} required />
      <input className="login-input" style={{ marginTop: 8 }} placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} />
      <input className="login-input" style={{ marginTop: 8 }} placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <textarea className="caf-textarea" style={{ marginTop: 8 }} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <button type="submit" className="login-btn">
        Save partner
      </button>
    </form>
  );
}

function QuoteForm({ onSubmit }: { onSubmit: (message: string) => Promise<void> }) {
  const [message, setMessage] = useState("Please send a quote for service at my home.");
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        await onSubmit(message);
      }}
    >
      <textarea className="caf-textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
      <button type="submit" className="login-btn">
        Send request
      </button>
    </form>
  );
}

function NavIcon({ name }: { name: Tab }) {
  if (name === "home") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M5 12H3l9-9 9 9h-2M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
      </svg>
    );
  }
  if (name === "maint") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M7 10h3V7L6.5 3.5a6 6 0 0 1 8 8l6 6a2 2 0 0 1-3 3l-6-6a6 6 0 0 1-8-8L7 10" />
      </svg>
    );
  }
  if (name === "value") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 12h4v8H3zM9 8h4v12H9zM15 4h4v16h-4" />
      </svg>
    );
  }
  if (name === "partners") {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="8" r="4" />
      <path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
    </svg>
  );
}
