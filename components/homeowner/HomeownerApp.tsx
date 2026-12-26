"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DesktopStage } from "@/components/DesktopStage";
import { ApplianceDetail } from "@/components/homeowner/ApplianceDetail";
import { GettingStarted } from "@/components/homeowner/GettingStarted";
import { GuidedTour, TOUR_STOP_COUNT } from "@/components/homeowner/GuidedTour";
import { ProfileTab } from "@/components/homeowner/ProfileTab";
import { PhotoSlots, SystemDetail } from "@/components/homeowner/SystemDetail";
import { ServiceDraftFields, collectPendingFiles, type PendingFile } from "@/components/homeowner/ServiceLogPanel";
import { InstallModal } from "@/components/InstallPanel";
import { HelpButton } from "@/components/support/HelpButton";
import { BOOSTERS } from "@/lib/boosters";
import { FREQUENCY_OPTIONS, HOME_SYSTEMS, REMINDER_OPTIONS, SYSTEM_CATEGORIES, APPLIANCE_CATEGORIES, frequencyLabel } from "@/lib/catalog";
import {
  addAppliance,
  addCustomTask,
  addHomePartner,
  addServiceLog,
  uploadServiceFile,
  dismissChecklist,
  markTaskDone,
  markTourDone,
  refreshMarketRate,
  requestPartnerQuote,
  resetAllSystemSchedules,
  sendAgentMessage,
  setPreviewMember,
  signOutEverywhere,
  switchPortal,
  toggleSystem,
  undoTaskDone,
  updateHome,
} from "@/lib/data";
import { calcNextDue, currentSeason, formatDisplayDate, formatDisplayDateTime, greetingForHour, todayISO } from "@/lib/dates";
import { initials, money, monthlyPayment, pct } from "@/lib/money";
import {
  formatCostCents,
  logsForAppliance,
  logsForSystem,
  parseCostInput,
  serviceTotals,
  yearsWithEntries,
} from "@/lib/service-log";
import { PARTNER_CATEGORIES, PARTNER_FORM_CATEGORIES } from "@/lib/partners";
import { useHomeowner } from "@/lib/useHomeowner";
import type { Appliance, Home, HomeSystem, MaintenanceTask, Partner, ServiceKind, ServiceLog, TaskHistoryEvent } from "@/lib/types";

type Tab = "home" | "maint" | "value" | "partners" | "profile";

export function HomeownerApp() {
  const router = useRouter();
  const { bundle, error, reload } = useHomeowner();
  const [tab, setTab] = useState<Tab>("home");
  const [sheet, setSheet] = useState<null | { kind: string; payload?: unknown }>(null);
  const [installOpen, setInstallOpen] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  useEffect(() => {
    if (!bundle) return;
    if (!bundle.profile.onboarding_tour_done && tourStep === null) setTourStep(0);
  }, [bundle, tourStep]);

  useEffect(() => {
    if (bundle?.previewMember) {
      const allowed = {
        home: bundle.previewMember.tab_home,
        maint: bundle.previewMember.tab_maint,
        value: bundle.previewMember.tab_value,
        partners: bundle.previewMember.tab_partners,
        profile: bundle.previewMember.tab_profile,
      };
      if (!allowed[tab]) {
        const next = (Object.keys(allowed) as Tab[]).find((key) => allowed[key]);
        if (next) setTab(next);
      }
    }
  }, [bundle, tab]);

  if (error) return <p style={{ padding: 20, color: "#993C1D" }}>{error}</p>;
  if (!bundle) return <p style={{ padding: 20, color: "#8C8478" }}>Loading your home…</p>;

  const home = bundle.home;
  const value = home?.estimated_value ?? 487200;
  const balance = home?.mortgage_balance ?? 300000;
  const equity = Math.max(0, value - balance);
  const rate = home?.interest_rate ?? 4.875;
  const firstName = bundle.profile.full_name?.split(" ")[0] || "there";
  const member = bundle.previewMember;
  const allowedTabs = {
    home: member ? member.tab_home : true,
    maint: member ? member.tab_maint : true,
    value: member ? member.tab_value : true,
    partners: member ? member.tab_partners : true,
    profile: member ? member.tab_profile : true,
  };
  const visibleDocs = bundle.documents.filter((doc) => {
    if (!member) return true;
    const category = (doc.category ?? doc.name).toLowerCase();
    if (category.includes("inspect")) return member.doc_inspection;
    if (category.includes("clos")) return member.doc_closing;
    if (category.includes("insur")) return member.doc_insurance;
    return true;
  });
  const enabledIds = new Set(bundle.systems.filter((system) => system.enabled).map((system) => system.id));
  const openTasks = bundle.tasks
    .filter((task) => task.status !== "completed" && task.enabled !== false && (!task.system_id || enabledIds.has(task.system_id) || bundle.appliances.some((item) => item.id === task.system_id)))
    .sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));

  async function finishTour() {
    setTourStep(-1);
    await markTourDone();
    await reload();
  }

  return (
    <DesktopStage>
      <div className="phone-app">
        <div className="app-frame-header">
          <span style={{ fontSize: 12, fontWeight: 600 }}>Homeowner</span>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <HelpButton role="homeowner" userId={bundle.profile.id} name={bundle.profile.full_name || "Homeowner"} email={bundle.profile.email} screen={tab} />
            <button
              type="button"
              onClick={async () => {
                await signOutEverywhere();
                router.push("/login");
              }}
            >
              ← Switch account
            </button>
          </div>
        </div>
        {member ? (
          <div style={{ background: "#FFF7F5", padding: "8px 14px", fontSize: 12, color: "#22303E", display: "flex", justifyContent: "space-between", gap: 8 }}>
            <span>Previewing as {member.name}</span>
            <button
              type="button"
              onClick={async () => {
                await setPreviewMember(null);
                await reload();
              }}
              style={{ background: "none", border: "none", color: "#C4694A", fontWeight: 600, minHeight: 28 }}
            >
              Exit preview
            </button>
          </div>
        ) : null}
        <div className="scroll" ref={scrollRef}>
          {tab === "home" && allowedTabs.home ? (
            <HomeTab
              key={home?.id ?? "home"}
              firstName={firstName}
              bundleAgent={bundle.agent}
              value={value}
              equity={equity}
              balance={balance}
              rate={rate}
              posts={bundle.posts}
              tasks={openTasks.slice(0, 4)}
              showChecklist={!bundle.profile.checklist_dismissed}
              checklistState={{
                home: Boolean(home?.address),
                maint: bundle.tasks.some((task) => task.status === "completed") || bundle.historyEvents.length > 0,
                value: Boolean(home?.mortgage_balance),
                message: bundle.messages.some((thread) => thread.id === "msg-agent" && thread.messages.some((item) => item.from === "me")),
                docs: bundle.documents.some((doc) => Boolean(doc.file_data) || doc.notes === "Just uploaded"),
                partners: bundle.partners.some((partner) => partner.addedByMe),
              }}
              onTab={setTab}
              onSheet={setSheet}
              onReplayTour={() => setTourStep(0)}
              onDismissChecklist={async () => {
                await dismissChecklist();
                await reload();
              }}
            />
          ) : null}
          {tab === "maint" && allowedTabs.maint ? (
            <MaintTab
              key={home?.id ?? "maint"}
              bundleSystems={bundle.systems}
              tasks={bundle.tasks}
              appliances={bundle.appliances}
              serviceLogs={bundle.serviceLogs}
              historyEvents={bundle.historyEvents}
              actorName={bundle.profile.full_name ?? "Sarah Chen"}
              onReload={reload}
              onSheet={setSheet}
            />
          ) : null}
          {tab === "value" && allowedTabs.value ? (
            <ValueTab
              key={home?.id ?? "value"}
              home={home}
              value={value}
              balance={balance}
              rate={rate}
              marketRate={bundle.marketRate}
              marketRatePrev={bundle.marketRatePrev}
              marketRateAsOf={bundle.marketRateAsOf}
              agentName={bundle.agent?.full_name ?? "Rylar Masco"}
              lenderName={bundle.lender?.name ?? "Rachel Barnes"}
              onSave={reload}
              onSheet={setSheet}
            />
          ) : null}
          {tab === "partners" && allowedTabs.partners ? <PartnersTab partners={bundle.partners} homeId={home?.id ?? ""} agentName={bundle.agent?.full_name ?? "your agent"} onReload={reload} /> : null}
          {tab === "profile" && allowedTabs.profile ? (
            <ProfileTab
              key={home?.id ?? "profile"}
              bundle={{ ...bundle, documents: visibleDocs }}
              onReload={reload}
              onInstall={() => setInstallOpen(true)}
              onSignOut={async () => {
                await signOutEverywhere();
                router.push("/login");
              }}
              onSwitch={(role) => {
                switchPortal(role);
                router.push(role === "agent" ? "/agent" : role === "lender" ? "/lender" : role === "admin" ? "/admin" : "/dashboard");
              }}
            />
          ) : null}
          {!allowedTabs[tab] ? (
            <p style={{ padding: 20, color: "#8C8478" }}>This tab is hidden for the current shared-access member.</p>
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
          )
            .filter(([id]) => allowedTabs[id])
            .map(([id, label]) => (
              <button key={id} type="button" className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
                <NavIcon name={id} />
                <span>{label}</span>
              </button>
            ))}
        </nav>
        {tourStep !== null && tourStep >= 0 ? (
          <GuidedTour
            step={tourStep}
            onBack={() => setTourStep((current) => Math.max(0, (current ?? 0) - 1))}
            onNext={() => setTourStep((current) => Math.min(TOUR_STOP_COUNT - 1, (current ?? 0) + 1))}
            onSkip={() => void finishTour()}
          />
        ) : null}
      </div>

      {sheet?.kind === "call" ? (
        <Sheet title="Call" onClose={() => setSheet(null)}>
          <p style={{ fontSize: 13, color: "#3D4B5C" }}>Calling {bundle.agent?.full_name ?? "your agent"} at {bundle.agent?.phone ?? "(435) 340-1453"}.</p>
          <a className="login-btn" href={agentTelHref(bundle.agent?.phone)} style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
            Open phone
          </a>
        </Sheet>
      ) : null}
      {sheet?.kind === "message" ? (
        <MessageSheet
          name={bundle.agent?.full_name ?? "your agent"}
          kind="agent"
          onClose={() => setSheet(null)}
          onSent={reload}
        />
      ) : null}
      {sheet?.kind === "refi" ? (
        <MessageSheet
          name={bundle.lender?.name ?? "Rachel Barnes"}
          kind="refi"
          defaultText="Please send a refinance rate quote using my current value, balance, and rate."
          onClose={() => setSheet(null)}
          onSent={reload}
        />
      ) : null}
      {sheet?.kind === "strategize" ? (
        <MessageSheet
          name={bundle.agent?.full_name ?? "Rylar Masco"}
          kind="strategize"
          defaultText="I'd like help prioritizing upgrades and next steps for my home."
          onClose={() => setSheet(null)}
          onSent={reload}
        />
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
  equity,
  balance,
  rate,
  posts,
  tasks,
  showChecklist,
  checklistState,
  onTab,
  onSheet,
  onReplayTour,
  onDismissChecklist,
}: {
  firstName: string;
  bundleAgent: { full_name: string | null; company: string | null; phone?: string | null } | null;
  value: number;
  equity: number;
  balance: number;
  rate: number;
  posts: { id: string; text: string; time: string }[];
  tasks: MaintenanceTask[];
  showChecklist: boolean;
  checklistState: { home: boolean; maint: boolean; value: boolean; message: boolean; docs: boolean; partners: boolean };
  onTab: (tab: Tab) => void;
  onSheet: (sheet: { kind: string; payload?: unknown }) => void;
  onReplayTour: () => void;
  onDismissChecklist: () => Promise<void>;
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
      {showChecklist ? (
        <div style={{ padding: "10px 14px 0" }}>
          <GettingStarted state={checklistState} onGo={onTab} onMessage={() => onSheet({ kind: "message" })} onReplay={onReplayTour} onDismiss={() => void onDismissChecklist()} />
        </div>
      ) : null}
      {bundleAgent ? (
        <div className="agent-card">
          <div className="agent-card-label">
            <span>YOUR AGENT</span>
          </div>
          <div className="agent-card-body">
            <div className="agent-row">
              <div className="avatar agent-av">{initials(bundleAgent.full_name, "RM")}</div>
              <div>
                <div className="agent-name">{bundleAgent.full_name}</div>
                <div className="agent-meta">{bundleAgent.company}</div>
              </div>
            </div>
            <div className="btn-row">
              <a className="pill-btn-primary" href={agentTelHref(bundleAgent.phone)} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
                Call
              </a>
              <button type="button" className="pill-btn" onClick={() => onSheet({ kind: "message" })}>
                Message your agent
              </button>
              <a
                className="pill-btn"
                href="https://www.mascorealty.com/"
                target="_blank"
                rel="noopener noreferrer"
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
              >
                Listings
              </a>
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
            <div className="val-stat-label">Equity</div>
            <div className="val-stat-val equity">{money(equity)}</div>
          </div>
          <div className="val-stat">
            <div className="val-stat-label">Balance</div>
            <div className="val-stat-val">{money(balance)}</div>
          </div>
          <div className="val-stat">
            <div className="val-stat-label">Rate</div>
            <div className="val-stat-val">{pct(rate)}</div>
          </div>
        </div>
      </div>
      <div className="sl">From your agent</div>
      {posts.map((post) => (
        <div className="agent-post" key={post.id}>
          <div className="avatar" style={{ width: 30, height: 30, fontSize: 11, flexShrink: 0 }}>
            {initials(bundleAgent?.full_name, "RM")}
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
  serviceLogs,
  historyEvents,
  actorName,
  onReload,
  onSheet,
}: {
  bundleSystems: HomeSystem[];
  tasks: MaintenanceTask[];
  appliances: Appliance[];
  serviceLogs: ServiceLog[];
  historyEvents: TaskHistoryEvent[];
  actorName: string;
  onReload: () => Promise<void>;
  onSheet: (sheet: { kind: string; payload?: unknown }) => void;
}) {
  const [inner, setInner] = useState<"tasks" | "apps" | "history">("tasks");
  const [period, setPeriod] = useState<"m" | "n" | "all">("m");
  const [filter, setFilter] = useState("all");
  const [manage, setManage] = useState(false);
  const [detail, setDetail] = useState<HomeSystem | null>(null);
  const [applianceDetail, setApplianceDetail] = useState<Appliance | null>(null);
  const [addTask, setAddTask] = useState(false);
  const [addApp, setAddApp] = useState(false);
  const [costYear, setCostYear] = useState<number | "all">("all");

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
  const history = [...historyEvents].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
  const costYears = yearsWithEntries(serviceLogs);
  const costLogs = costYear === "all" ? serviceLogs : serviceLogs.filter((log) => (log.service_date ?? "").startsWith(String(costYear)));
  const costSummary = serviceTotals(costLogs);
  const costRows = [
    ...bundleSystems.map((system) => {
      const logs = logsForSystem(costLogs, system);
      return {
        id: system.id,
        name: system.name,
        kind: "system" as const,
        totalCents: serviceTotals(logs).totalCents,
        count: logs.length,
        system,
      };
    }),
    ...appliances.map((appliance) => {
      const logs = logsForAppliance(costLogs, appliance);
      return {
        id: appliance.id,
        name: appliance.name,
        kind: "appliance" as const,
        totalCents: serviceTotals(logs).totalCents,
        count: logs.length,
        appliance,
      };
    }),
  ]
    .filter((row) => row.count > 0)
    .sort((a, b) => b.totalCents - a.totalCents || b.count - a.count);
  const maxCost = Math.max(1, ...costRows.map((row) => row.totalCents));

  if (detail) {
    return (
      <SystemDetail
        system={detail}
        tasks={tasks.filter((task) => task.system_id === detail.id)}
        logs={logsForSystem(serviceLogs, detail)}
        onBack={() => setDetail(null)}
        onReload={onReload}
      />
    );
  }

  if (applianceDetail) {
    return (
      <ApplianceDetail
        appliance={applianceDetail}
        tasks={tasks.filter((task) => task.system_id === applianceDetail.id)}
        logs={logsForAppliance(serviceLogs, applianceDetail)}
        onBack={() => setApplianceDetail(null)}
        onReload={onReload}
      />
    );
  }

  return (
    <div className="tab active" id="tab-maint">
      <div className="phl" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div className="phl-title">Maintenance</div>
        <button type="button" className="maint-manage-btn" onClick={() => setManage(true)} style={{ fontSize: 11, fontWeight: 600, color: "#C4694A", background: "rgba(196,105,74,.1)", border: ".5px solid rgba(196,105,74,.3)", borderRadius: 8, padding: "5px 10px", minHeight: 0 }}>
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
              Next 3 Months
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
          {tasks
            .filter((task) => task.status === "completed")
            .slice(0, 3)
            .map((task) => (
              <div key={`done-${task.id}`} className="task-card">
                <div className="task-title">{task.title}</div>
                <div className="task-desc">
                  Completed {formatDisplayDateTime(task.completed_at)} • {task.completed_by || actorName}
                </div>
                <button
                  type="button"
                  className="mark-done-btn"
                  onClick={async () => {
                    await undoTaskDone(task.id, actorName);
                    await onReload();
                  }}
                >
                  Undo
                </button>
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
                  <button
                    key={item.id}
                    type="button"
                    className="app-row"
                    onClick={() => setApplianceDetail(item)}
                    style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}
                  >
                    <div className="app-info">
                      <div className="app-name">{item.name}</div>
                      <div className="app-sub">{[item.brand, item.category].filter(Boolean).join(" · ")}</div>
                    </div>
                  </button>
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
          <div className="slog-costs">
            <div style={{ padding: "14px 14px 8px" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#22303E" }}>Service costs</div>
              <div style={{ fontSize: 12, color: "#8C8478" }}>Totals from every service log in your home</div>
            </div>
            <div className="slog-year-row">
              <button type="button" className={`s-tab ${costYear === "all" ? "active" : ""}`} onClick={() => setCostYear("all")}>
                All time
              </button>
              {costYears.map((year) => (
                <button key={year} type="button" className={`s-tab ${costYear === year ? "active" : ""}`} onClick={() => setCostYear(year)}>
                  {year}
                </button>
              ))}
            </div>
            <div className="slog-summary">
              <div>
                <span>Total spent</span>
                <b>{formatCostCents(costSummary.totalCents) || "$0"}</b>
              </div>
              <div>
                <span>Services</span>
                <b>{costSummary.count}</b>
              </div>
            </div>
            {costRows.map((row) => (
              <button
                key={row.id}
                type="button"
                className="slog-cost-row"
                onClick={() => {
                  if (row.kind === "system") setDetail(row.system);
                  else setApplianceDetail(row.appliance);
                }}
              >
                <div className="slog-cost-row-top">
                  <span>{row.name}</span>
                  <b>{formatCostCents(row.totalCents) || "$0"}</b>
                </div>
                <div className="slog-cost-bar">
                  <i style={{ width: `${Math.max(8, Math.round((row.totalCents / maxCost) * 100))}%` }} />
                </div>
                <div className="slog-cost-count">{row.count} {row.count === 1 ? "service" : "services"}</div>
              </button>
            ))}
            {costRows.length === 0 ? <div className="slog-empty">No service costs logged yet.</div> : null}
          </div>
          <div style={{ padding: "14px 14px 8px" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#22303E" }}>Completion history</div>
            <div style={{ fontSize: 12, color: "#8C8478" }}>A log of all completed maintenance tasks</div>
          </div>
          {history.map((event) => (
            <div key={event.id} className="task-card">
              <div className="task-title">{event.title}</div>
              <div className="task-desc">
                {event.action === "undone" ? "Undone" : "Completed"} {formatDisplayDateTime(event.created_at)} • {event.who || actorName}
              </div>
              {event.action === "completed" && event.task_id && tasks.find((task) => task.id === event.task_id)?.status === "completed" ? (
                <button
                  type="button"
                  className="mark-done-btn"
                  onClick={async () => {
                    await undoTaskDone(event.task_id!, actorName);
                    await onReload();
                  }}
                >
                  Undo
                </button>
              ) : null}
            </div>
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
          <button
            type="button"
            className="login-btn"
            onClick={async () => {
              const homeId = bundleSystems[0]?.home_id;
              if (!homeId) return;
              await resetAllSystemSchedules(
                homeId,
                bundleSystems.map((system) => ({ id: system.id, system_key: system.system_key })),
              );
              await onReload();
              setManage(false);
            }}
          >
            Reset all systems to defaults
          </button>
        </Sheet>
      ) : null}

      {addTask ? <AddTaskForm homeId={bundleSystems[0]?.home_id ?? ""} systems={bundleSystems} onClose={() => setAddTask(false)} onSaved={onReload} /> : null}
      {addApp ? <AddApplianceForm homeId={bundleSystems[0]?.home_id ?? ""} onClose={() => setAddApp(false)} onSaved={onReload} /> : null}
    </div>
  );
}

function ValueTab({
  home,
  value,
  balance,
  rate,
  marketRate,
  marketRatePrev,
  marketRateAsOf,
  agentName,
  lenderName,
  onSave,
  onSheet,
}: {
  home: Home | null;
  value: number;
  balance: number;
  rate: number;
  marketRate: number;
  marketRatePrev: number;
  marketRateAsOf: string;
  agentName: string;
  lenderName: string;
  onSave: () => Promise<void>;
  onSheet: (sheet: { kind: string; payload?: unknown }) => void;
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
  const [editRate, setEditRate] = useState(String(rate));
  const [boostCat, setBoostCat] = useState("all");
  const [openBoost, setOpenBoost] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const market = marketRate || 6.45;
  const trend = market - (marketRatePrev || market);
  const [refreshing, setRefreshing] = useState(false);
  const rateDelta = rate - market;
  const refiBand = rateDelta >= 0.5 ? "opportunity" : Math.abs(rateDelta) < 0.5 ? "close" : "below";
  const oldPayment = monthlyPayment(balance, rate, 30);
  const newPayment = monthlyPayment(balance, market, 30);
  const monthlySave = Math.max(0, Math.round(oldPayment - newPayment));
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
      <div className="rate-banner">
        <div className="rate-banner-left">
          <span className="rate-banner-label">Avg 30-yr fixed rate</span>
          <span className="rate-banner-rate">{pct(market, 2)}</span>
          <span className="rate-banner-sub">
            As of {formatDisplayDate(marketRateAsOf)} · Source: Freddie Mac
          </span>
        </div>
        <div className="rate-banner-right">
          <span className={`rate-banner-trend ${trend <= 0 ? "rate-trend-down" : "rate-trend-up"}`}>
            {trend <= 0 ? "↓" : "↑"} {Math.abs(trend).toFixed(2)}% vs last week
          </span>
          <button
            type="button"
            className="rate-refresh-btn"
            onClick={async () => {
              setRefreshing(true);
              await refreshMarketRate();
              await onSave();
              setRefreshing(false);
            }}
          >
            {refreshing ? "Updating..." : "Refresh"}
          </button>
        </div>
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
          {refiBand === "opportunity" ? (
            <div className="card card-pad">
              <span style={{ fontSize: 10, fontWeight: 700, background: "#EAF3DE", color: "#3B6D11", padding: "2px 8px", borderRadius: 20 }}>✓ Refi opportunity</span>
              <p style={{ fontSize: 12, color: "#3B6D11", marginTop: 8 }}>
                Your rate is {rateDelta.toFixed(2)}% above market. Estimated savings {money(monthlySave)}/month ({money(monthlySave * 12)}/year).
              </p>
            </div>
          ) : null}
          <div className="equity-breakdown">
            <div className="eq-cell">
              <div className="eq-cell-label">Sale Price</div>
              <div className="eq-cell-val">{money(sale)}</div>
            </div>
            <div className="eq-cell">
              <div className="eq-cell-label">Loan Payoff</div>
              <div className="eq-cell-val">{money(loan)}</div>
            </div>
            <div className="eq-cell">
              <div className="eq-cell-label">Est. Equity</div>
              <div className="eq-cell-val green">{money(Math.max(0, sale - loan))}</div>
            </div>
          </div>
          <div className="card card-pad" style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#22303E", marginBottom: 5 }}>Ready to use your equity?</div>
              <div style={{ fontSize: 12, color: "#8C8478", lineHeight: 1.5 }}>
                Whether you&apos;re thinking about selling, upgrading, or refinancing — let&apos;s talk about your next steps.
              </div>
            </div>
            <button type="button" className="pill-btn-primary" onClick={() => onSheet({ kind: "message" })}>
              Contact Agent
            </button>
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
            <label className="input-label" style={{ marginTop: 8 }}>
              Interest rate
            </label>
            <input className="login-input" value={editRate} onChange={(e) => setEditRate(e.target.value)} />
            <button
              type="button"
              className="login-btn"
              onClick={async () => {
                if (!home) return;
                await updateHome(home.id, {
                  estimated_value: Number(editValue),
                  purchase_price: Number(editPurchase),
                  mortgage_balance: Number(editBalance),
                  interest_rate: Number(editRate),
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
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
              {refiBand === "opportunity" ? (
                <span style={{ fontSize: 10, fontWeight: 700, background: "#EAF3DE", color: "#3B6D11", padding: "2px 8px", borderRadius: 20 }}>✓ Refi opportunity</span>
              ) : refiBand === "close" ? (
                <span style={{ fontSize: 10, fontWeight: 600, background: "#FFF9F0", color: "#854F0B", padding: "2px 8px", borderRadius: 20 }}>Close to market</span>
              ) : (
                <span style={{ fontSize: 10, fontWeight: 600, background: "#EDE9E2", color: "#8C8478", padding: "2px 8px", borderRadius: 20 }}>No action needed</span>
              )}
            </div>
            <p style={{ fontSize: 12, color: refiBand === "opportunity" ? "#3B6D11" : refiBand === "close" ? "#854F0B" : "#3B6D11", marginTop: 8 }}>
              {refiBand === "opportunity"
                ? `Your rate is ${rateDelta.toFixed(2)}% above the market average. Refinancing could save about ${money(monthlySave)}/month (${money(monthlySave * 12)}/year).`
                : refiBand === "close"
                  ? "Your rate is within 0.5% of the market. Worth monitoring, but no immediate action needed."
                  : "Your current rate is below the market average. Great rate locked in — no refinance action needed right now."}
            </p>
            {refiBand === "opportunity" ? (
              <button type="button" className="login-btn" onClick={() => onSheet({ kind: "refi" })}>
                Request a rate quote from {lenderName.split(" ")[0]} ›
              </button>
            ) : null}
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
            <button type="button" className="login-btn" onClick={() => onSheet({ kind: "strategize" })}>
              Strategize with {agentName} ›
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
  const [messageOpen, setMessageOpen] = useState(false);
  const [partnerMessage, setPartnerMessage] = useState("");
  const [partnerSent, setPartnerSent] = useState(false);
  const filtered = partners.filter((partner) => {
    const matchesCat = cat === "All" || partner.category === cat;
    const matchesQuery = partner.name.toLowerCase().includes(query.toLowerCase());
    return matchesCat && matchesQuery;
  });
  const mine = filtered.filter((partner) => partner.addedByMe);
  const recommended = filtered.filter((partner) => !partner.addedByMe);

  if (active) {
    return (
      <div className="tab active" id="tab-partners">
        <div className="phd">
          <button type="button" className="back-btn" onClick={() => setActive(null)} style={{ background: "none", border: "none", color: "#fff" }}>
            ← Back
          </button>
          <div style={{ color: "#fff", fontSize: 16, fontWeight: 600, marginTop: 8 }}>{active.name}</div>
          <div style={{ color: "rgba(255,255,255,.6)", fontSize: 12 }}>
            {active.rating ? `${"★".repeat(Math.round(active.rating))} ${active.rating} · ${active.reviews} reviews` : active.meta}
          </div>
        </div>
        {active.discount ? (
          <div className="discount-card" style={{ marginTop: 8 }}>
            <div className="discount-title">{active.discount} partner discount</div>
            <div style={{ fontSize: 11, color: "#3B6D11", opacity: 0.8, marginTop: 2 }}>Say &quot;Toft&quot; when booking</div>
          </div>
        ) : (
          <div className="discount-card" style={{ marginTop: 8 }}>
            <div style={{ fontSize: 11, color: "#3B6D11" }}>Say &quot;Toft&quot; when booking</div>
          </div>
        )}
        <div className="action-row">
          <a className="action-btn" href={`tel:${active.phone}`}>
            Call
          </a>
          <a className="action-btn" href={active.website ? (active.website.startsWith("http") ? active.website : `https://${active.website}`) : "#"} target="_blank" rel="noreferrer">
            Website
          </a>
          <button type="button" className="action-btn" onClick={() => setMessageOpen(true)}>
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
        {messageOpen ? (
          <Sheet title={`Message ${active.name}`} onClose={() => setMessageOpen(false)}>
            <textarea className="caf-textarea" value={partnerMessage} onChange={(e) => setPartnerMessage(e.target.value)} placeholder="Write a message" />
            <button
              type="button"
              className="login-btn"
              onClick={async () => {
                if (!partnerMessage.trim()) return;
                await requestPartnerQuote({ homeId, partnerName: active.name, message: partnerMessage });
                setPartnerSent(true);
              }}
            >
              {partnerSent ? "Sent" : "Send"}
            </button>
          </Sheet>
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
      {mine.length ? (
        <>
          <div className="sl">My partners (Added by me)</div>
          <div className="pcard">
            {mine.map((partner) => (
              <button key={partner.id} type="button" className="prow" onClick={() => setActive(partner)} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
                <div className="pavatar">{partner.initials}</div>
                <div className="pinfo">
                  <div className="pname">{partner.name}</div>
                  <div className="pmeta">{partner.meta}</div>
                  {partner.rating ? <div className="pstars">{"★".repeat(Math.round(partner.rating))} {partner.rating}</div> : null}
                </div>
              </button>
            ))}
          </div>
        </>
      ) : null}
      <div className="sl">Recommended pros</div>
      <div className="pcard">
        {recommended.map((partner) => (
          <button key={partner.id} type="button" className="prow" onClick={() => setActive(partner)} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
            <div className="pavatar">{partner.initials}</div>
            <div className="pinfo">
              <div className="pname">{partner.name}</div>
              <div className="pmeta">{partner.meta}</div>
              {partner.rating ? (
                <div className="pstars">
                  {"★".repeat(Math.round(partner.rating))} <span style={{ color: "#8C8478" }}>{partner.rating} ({partner.reviews})</span>
                </div>
              ) : null}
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

function MessageSheet({
  name,
  kind = "agent",
  defaultText = "",
  onClose,
  onSent,
}: {
  name: string;
  kind?: "agent" | "lender" | "strategize" | "refi";
  defaultText?: string;
  onClose: () => void;
  onSent?: () => Promise<void>;
}) {
  const [text, setText] = useState(defaultText);
  const [sent, setSent] = useState(false);
  return (
    <Sheet title={`Message ${name}`} onClose={onClose}>
      <textarea className="caf-textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message" />
      <button
        type="button"
        className="login-btn"
        onClick={async () => {
          if (!text.trim()) return;
          await sendAgentMessage(text, kind);
          setSent(true);
          await onSent?.();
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
  const [model, setModel] = useState("");
  const [serial, setSerial] = useState("");
  const [year, setYear] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [taskName, setTaskName] = useState("");
  const [freq, setFreq] = useState("365");
  const [customDays, setCustomDays] = useState("45");
  const [start, setStart] = useState(todayISO());
  const [remind, setRemind] = useState("7");
  const [diy, setDiy] = useState<"DIY" | "Pro">("DIY");
  const [lastServiced, setLastServiced] = useState("");
  const [serviceNotes, setServiceNotes] = useState("");
  const [serviceTitle, setServiceTitle] = useState("");
  const [serviceCost, setServiceCost] = useState("");
  const [serviceProvider, setServiceProvider] = useState("");
  const [serviceKind, setServiceKind] = useState<ServiceKind>("DIY");
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [warranty, setWarranty] = useState("");
  const days = freq === "custom" ? Number(customDays) || 0 : Number(freq);
  const nextDue = calcNextDue(start, days);
  const serviceFilled = Boolean(serviceTitle.trim() || lastServiced || serviceNotes.trim() || serviceCost.trim() || serviceProvider.trim() || pendingFiles.length);
  return (
    <Sheet title="Add custom appliance" onClose={onClose}>
      <PhotoSlots photos={photos} onChange={setPhotos} name={name || "Appliance"} />
      <input className="login-input" placeholder="Appliance name" value={name} onChange={(e) => setName(e.target.value)} />
      <select className="login-input" style={{ marginTop: 8 }} value={category} onChange={(e) => setCategory(e.target.value)}>
        {APPLIANCE_CATEGORIES.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <input className="login-input" style={{ marginTop: 8 }} placeholder="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
      <input className="login-input" style={{ marginTop: 8 }} placeholder="Model #" value={model} onChange={(e) => setModel(e.target.value)} />
      <input className="login-input" style={{ marginTop: 8 }} placeholder="Serial #" value={serial} onChange={(e) => setSerial(e.target.value)} />
      <input className="login-input" style={{ marginTop: 8 }} placeholder="Year installed" value={year} onChange={(e) => setYear(e.target.value)} />
      <textarea className="caf-textarea" style={{ marginTop: 8 }} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      <input className="login-input" style={{ marginTop: 8 }} placeholder="Maintenance task name" value={taskName} onChange={(e) => setTaskName(e.target.value)} />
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
      <input className="login-input" style={{ marginTop: 8 }} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      <div style={{ fontSize: 12, color: "#3B6D11", marginTop: 6 }}>{nextDue ? `Next reminder: ${formatDisplayDate(nextDue)}` : "Set a start date"}</div>
      <select className="login-input" style={{ marginTop: 8 }} value={remind} onChange={(e) => setRemind(e.target.value)}>
        {REMINDER_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button type="button" className={`slog-type-btn ${diy === "DIY" ? "sel" : ""}`} onClick={() => setDiy("DIY")}>
          DIY
        </button>
        <button type="button" className={`slog-type-btn ${diy === "Pro" ? "sel" : ""}`} onClick={() => setDiy("Pro")}>
          Pro
        </button>
      </div>
      <div className="asl" style={{ paddingLeft: 0 }}>Service log</div>
      <ServiceDraftFields
        title={serviceTitle}
        date={lastServiced || todayISO()}
        cost={serviceCost}
        provider={serviceProvider}
        notes={serviceNotes}
        kind={serviceKind}
        pending={pendingFiles}
        error={serviceError}
        onTitle={setServiceTitle}
        onDate={setLastServiced}
        onCost={setServiceCost}
        onProvider={setServiceProvider}
        onNotes={setServiceNotes}
        onKind={setServiceKind}
        onAddFiles={(list) => {
          const result = collectPendingFiles(list, pendingFiles, 0);
          setPendingFiles(result.next);
          setServiceError(result.error);
        }}
        onRemovePending={(key) => setPendingFiles((current) => current.filter((item) => item.key !== key))}
      />
      <label className="input-label" style={{ marginTop: 8 }}>
        Warranty expiry
      </label>
      <input className="login-input" type="date" value={warranty} onChange={(e) => setWarranty(e.target.value)} />
      <button
        type="button"
        className="login-btn"
        onClick={async () => {
          if (!name.trim()) return;
          if (serviceFilled) {
            if (!serviceTitle.trim() && !serviceNotes.trim()) {
              setServiceError("Add what was done.");
              return;
            }
            if (!(lastServiced || todayISO())) {
              setServiceError("Add the date.");
              return;
            }
            const parsed = parseCostInput(serviceCost);
            if (!parsed.ok) {
              setServiceError(parsed.error);
              return;
            }
          }
          const appliance = await addAppliance({
            home_id: homeId,
            name,
            category,
            brand: brand || null,
            model: model || null,
            serial_number: serial || null,
            purchase_date: start || null,
            warranty_expiry: warranty || null,
            notes: notes || null,
            photos,
            year_installed: year ? Number(year) : null,
            last_serviced: lastServiced || null,
            service_notes: serviceNotes || null,
          });
          if (taskName.trim()) {
            await addCustomTask({
              homeId,
              systemId: appliance.id,
              title: taskName.trim(),
              description: "",
              dueDate: nextDue ?? start,
              frequency: frequencyLabel(days, freq === "custom"),
              season: currentSeason(),
            });
          }
          if (serviceFilled) {
            const parsed = parseCostInput(serviceCost);
            const entry = await addServiceLog({
              homeId,
              systemId: appliance.id,
              customApplianceId: appliance.id,
              title: serviceTitle.trim() || serviceNotes.trim() || `${name} serviced`,
              notes: serviceNotes.trim() || undefined,
              serviceDate: lastServiced || todayISO(),
              costCents: parsed.ok ? parsed.cents : null,
              provider: serviceProvider.trim() || null,
              kind: serviceKind,
            });
            for (const item of pendingFiles) {
              try {
                await uploadServiceFile(entry.id, item.file);
              } catch (uploadError) {
                setServiceError(uploadError instanceof Error ? uploadError.message : `${item.file.name} could not be uploaded.`);
                await onSaved();
                return;
              }
            }
          }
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
      <select className="login-input" style={{ marginTop: 8 }} value={category} onChange={(e) => setCategory(e.target.value)}>
        {PARTNER_FORM_CATEGORIES.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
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

function agentTelHref(phone?: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits || digits === "8015550199" || digits === "8015550182" || digits === "4353401453") return "tel:+14353401453";
  if (digits.length === 10) return `tel:+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `tel:+${digits}`;
  return `tel:${digits}`;
}
