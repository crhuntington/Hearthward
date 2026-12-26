"use client";

import { useEffect, useMemo, useState } from "react";
import { QrBlock } from "@/components/QrBlock";
import { accessSummary, defaultsForRole, MEMBER_ROLES, propertyLabel, propertyMeta, roleChipClass } from "@/lib/access";
import { getLiveAppUrl } from "@/lib/app-url";
import {
  addDocument,
  addProperty,
  cancelMemberInvite,
  deleteDocument,
  inviteMember,
  isValidConnectCode,
  removeMember,
  requestRefinanceQuote,
  resendMemberInvite,
  setAgentConnected,
  setLenderConnected,
  setPreviewMember,
  switchActiveProperty,
  updateHome,
  updateMember,
} from "@/lib/data";
import { initials, money, monthlyPayment, pct } from "@/lib/money";
import { LegalLinks } from "@/components/LegalLinks";
import { ConfirmModal } from "@/components/portal/shared";
import { RequestAgentCard } from "@/components/homeowner/RequestAgentFlow";
import { coverageBadgeFromBundle, SubscriptionPanel } from "@/components/homeowner/SubscriptionPanel";
import { fetchCoverage } from "@/lib/coverage-client";
import { removeCoverageExplanation } from "@/lib/coverage";
import { connectCodeError } from "@/lib/connect-code";
import type {
  ConnectedLender,
  DemoRole,
  Home,
  HomeDocument,
  HomeownerBundle,
  MemberRole,
  PropertyType,
  SharedAccessMember,
} from "@/lib/types";

type View = "main" | "shared" | "member" | "agent" | "lender";

const HOME_TYPES = ["Single family", "Townhome", "Condo", "Multi-family", "Mobile home", "Other"];
const BEDS = ["1", "2", "3", "4", "5", "6+"];
const BATHS = ["1", "2", "2.5", "3", "3.5", "4+"];

export function ProfileTab({
  bundle,
  onReload,
  onInstall,
  onSignOut,
  onSwitch,
}: {
  bundle: HomeownerBundle;
  onReload: () => Promise<void>;
  onInstall: () => void;
  onSignOut: () => Promise<void>;
  onSwitch: (role: DemoRole) => void;
}) {
  const home = bundle.home;
  const [view, setView] = useState<View>("main");
  const [memberId, setMemberId] = useState<string | null>(null);
  const [pdf, setPdf] = useState<HomeDocument | null>(null);
  const [badge, setBadge] = useState(coverageBadgeFromBundle(bundle));
  const member = bundle.members.find((item) => item.id === memberId) ?? null;

  useEffect(() => {
    void fetchCoverage(bundle.home?.id)
      .then((coverage) => setBadge(coverage.badge))
      .catch(() => setBadge(coverageBadgeFromBundle(bundle)));
    // coverageBadgeFromBundle only reads connection flags and names from the latest bundle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle.agentConnected, bundle.lenderConnected, bundle.home?.id, bundle.profile.id]);

  if (view === "shared") {
    return (
      <SharedAccessView
        bundle={bundle}
        onBack={() => setView("main")}
        onOpenMember={(id) => {
          setMemberId(id);
          setView("member");
        }}
        onReload={onReload}
      />
    );
  }
  if (view === "member" && member) {
    return (
      <MemberEditor
        member={member}
        home={bundle.homes.find((item) => item.id === member.home_id) ?? home}
        agentName={bundle.agent?.full_name ?? "Rylar Masco"}
        onBack={() => setView("shared")}
        onReload={onReload}
      />
    );
  }
  if (view === "agent") {
    return <AgentProfileView agent={bundle.agent} onBack={() => setView("main")} />;
  }
  if (view === "lender") {
    return <LenderProfileView lender={bundle.lender} home={home} onBack={() => setView("main")} />;
  }

  return (
    <div className="tab active" id="tab-profile">
      <div className="profile-header">
        <div className="avatar terra" style={{ width: 46, height: 46, fontSize: 14 }}>
          {initials(bundle.profile.full_name, "SC")}
        </div>
        <div>
          <div className="pro-name">{bundle.profile.full_name}</div>
          <div className="pro-email">{bundle.profile.email}</div>
          <div className="pro-badge" data-testid="homeowner-plan-badge">{badge}</div>
        </div>
      </div>

      <PropertySwitcher bundle={bundle} onReload={onReload} />
      <HomeDetailsCard home={home} onReload={onReload} />
      <MortgageCard home={home} onReload={onReload} />
      <AgentCard
        bundle={bundle}
        onOpen={() => setView("agent")}
        onReload={onReload}
      />
      <LenderCard bundle={bundle} onOpen={() => setView("lender")} onReload={onReload} />
      <DocumentVault home={home} documents={bundle.documents} onReload={onReload} onOpen={setPdf} />

      <SubscriptionPanel
        bundle={bundle}
        onReload={onReload}
        onConnectLender={() => {
          document.getElementById("lender-connect")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />

      <div className="sl">Account</div>
      <div className="card">
        <button type="button" className="acct-row" onClick={() => setView("shared")} style={{ width: "100%", background: "transparent", border: "none" }}>
          <span style={{ flex: 1, fontSize: 13, color: "#22303E", textAlign: "left" }}>Shared Access</span>
          <span style={{ color: "#C4C0B8", fontSize: 14 }}>›</span>
        </button>
      </div>

      <div className="sl">Install & testing</div>
      <div className="card card-pad">
        <button type="button" className="login-btn" onClick={onInstall}>
          Install on Phone / QR Code
        </button>
        <div className="sl" style={{ padding: "12px 0 6px" }}>
          Switch portal
        </div>
        <div className="portal-switch" style={{ marginTop: 0 }}>
          <button type="button" className="sel" onClick={() => onSwitch("homeowner")}>
            Homeowner
          </button>
          <button type="button" onClick={() => onSwitch("agent")}>
            Agent
          </button>
          <button type="button" onClick={() => onSwitch("lender")}>
            Lender
          </button>
          <button type="button" onClick={() => onSwitch("admin")}>
            Admin
          </button>
        </div>
      </div>
      <div style={{ padding: "0 14px 24px" }}>
        <button type="button" className="login-btn" onClick={onSignOut}>
          Sign out
        </button>
        <LegalLinks />
      </div>
      {pdf ? <PdfDrawer doc={pdf} home={home} onClose={() => setPdf(null)} /> : null}
    </div>
  );
}

function PropertySwitcher({ bundle, onReload }: { bundle: HomeownerBundle; onReload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const home = bundle.home;
  return (
    <>
      <div className="sl" style={{ paddingTop: 6 }}>
        Active property
      </div>
      <div className="prop-selector">
        <button type="button" className="prop-trigger" onClick={() => setOpen((value) => !value)}>
          <div className="pt-icon">⌂</div>
          <div className="pt-info">
            <div className="pt-curr-lbl">Currently viewing</div>
            <div className="pt-curr-name">{propertyLabel(home ?? {})}</div>
            <div className="pt-curr-meta">{home ? propertyMeta(home) : "Add a property to get started"}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
            <span className="pt-badge">Active</span>
            <span style={{ color: "#C4694A", fontSize: 13 }}>{open ? "⌃" : "⌄"}</span>
          </div>
        </button>
        <div className={`prop-panel ${open ? "open" : ""}`}>
          {bundle.homes.map((item) => (
            <button
              key={item.id}
              type="button"
              className="prop-option"
              style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}
              onClick={async () => {
                await switchActiveProperty(item.id);
                setOpen(false);
                await onReload();
              }}
            >
              <div className="po-icon" style={{ background: item.id === home?.id ? "#FFF7F5" : "#F7F4EF" }}>
                ⌂
              </div>
              <div className="po-info">
                <div className="po-name">{propertyLabel(item)}</div>
                <div className="po-meta">{propertyMeta(item)}</div>
              </div>
              {item.id === home?.id ? <span className="pt-badge">Active</span> : null}
            </button>
          ))}
          {!adding ? (
            <button type="button" className="prop-add-row" onClick={() => setAdding(true)} style={{ width: "100%", border: "none", textAlign: "left" }}>
              <div className="pa-icon">+</div>
              <div className="po-info">
                <div className="po-name" style={{ color: "#3D4B5C" }}>
                  Add a property
                </div>
                <div className="po-meta">Track a new home, rental, or vacation property</div>
              </div>
            </button>
          ) : (
            <AddPropertyForm
              onCancel={() => setAdding(false)}
              onSaved={async () => {
                setAdding(false);
                setOpen(false);
                await onReload();
              }}
            />
          )}
        </div>
      </div>
    </>
  );
}

function AddPropertyForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: () => Promise<void> }) {
  const [address, setAddress] = useState("");
  const [cityState, setCityState] = useState("");
  const [nickname, setNickname] = useState("");
  const [type, setType] = useState<PropertyType>("Primary");
  const [busy, setBusy] = useState(false);
  return (
    <div className="prop-add-form">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "#22303E" }}>Add a property</div>
        <button type="button" onClick={onCancel} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, color: "#8C8478" }}>
          ×
        </button>
      </div>
      <span className="af-label">Street address</span>
      <input className="af-input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="456 Oak Avenue" />
      <span className="af-label">City, State</span>
      <input className="af-input" value={cityState} onChange={(e) => setCityState(e.target.value)} placeholder="Park City, UT" style={{ marginTop: 5 }} />
      <span className="af-label">Property nickname</span>
      <input className="af-input" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Lake Cabin" />
      <span className="af-label">Property type</span>
      <div className="af-type-row">
        {(["Primary", "Rental", "Vacation"] as PropertyType[]).map((item) => (
          <button key={item} type="button" className={`af-type-btn ${type === item ? "sel" : ""}`} onClick={() => setType(item)}>
            {item}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="af-save-btn"
        disabled={busy || !address.trim()}
        onClick={async () => {
          setBusy(true);
          try {
            await addProperty({ address, cityState, nickname, propertyType: type });
            await onSaved();
          } finally {
            setBusy(false);
          }
        }}
      >
        Add property
      </button>
      <button type="button" className="af-cancel-btn" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

function HomeDetailsCard({ home, onReload }: { home: Home | null; onReload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => detailsFromHome(home));
  return (
    <>
      <div className="sl">Home details</div>
      <div className="section-card">
        <button type="button" className="section-toggle" onClick={() => { setForm(detailsFromHome(home)); setOpen((value) => !value); }} style={{ width: "100%", background: "transparent", border: "none" }}>
          <div className="section-toggle-left">
            <div className="section-toggle-title">{propertyLabel(home ?? {})}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span className="section-edit-label">{open ? "Close" : "Edit"}</span>
            <span style={{ color: "#C4694A" }}>⌄</span>
          </div>
        </button>
        <div className={`section-body ${open ? "open" : ""}`}>
          <div className="field-row">
            <div className="field-label">Property nickname</div>
            <input className="field-input" value={form.nickname} onChange={(e) => setForm({ ...form, nickname: e.target.value })} />
          </div>
          <div className="field-row">
            <div className="field-label">Street address</div>
            <input className="field-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <div style={{ fontSize: 10, color: "#8C8478", marginTop: 4 }}>Verified via Google Maps</div>
          </div>
          <div className="field-row-inline">
            <div className="field-row">
              <div className="field-label">City</div>
              <input className="field-input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div className="field-row" style={{ width: 46, flex: "none" }}>
              <div className="field-label">State</div>
              <input className="field-input" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </div>
            <div className="field-row" style={{ width: 66, flex: "none" }}>
              <div className="field-label">ZIP</div>
              <input className="field-input" value={form.zip} onChange={(e) => setForm({ ...form, zip: e.target.value })} />
            </div>
          </div>
          <div className="field-row-inline">
            <div className="field-row">
              <div className="field-label">Year built</div>
              <input className="field-input" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
            </div>
            <div className="field-row">
              <div className="field-label">Home type</div>
              <select className="field-input" value={form.homeType} onChange={(e) => setForm({ ...form, homeType: e.target.value })}>
                {HOME_TYPES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field-row-inline">
            <div className="field-row">
              <div className="field-label">Bedrooms</div>
              <select className="field-input" value={form.beds} onChange={(e) => setForm({ ...form, beds: e.target.value })}>
                {BEDS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="field-row">
              <div className="field-label">Bathrooms</div>
              <select className="field-input" value={form.baths} onChange={(e) => setForm({ ...form, baths: e.target.value })}>
                {BATHS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="field-row-inline">
            <div className="field-row">
              <div className="field-label">Sq footage</div>
              <input className="field-input" value={form.sqft} onChange={(e) => setForm({ ...form, sqft: e.target.value })} />
            </div>
            <div className="field-row">
              <div className="field-label">Lot size</div>
              <input className="field-input" value={form.lot} onChange={(e) => setForm({ ...form, lot: e.target.value })} />
            </div>
          </div>
          <div className="save-row">
            <button type="button" className="cancel-btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="save-btn"
              onClick={async () => {
                if (!home) return;
                await updateHome(home.id, {
                  name: form.nickname,
                  nickname: form.nickname,
                  address: form.address,
                  city: form.city,
                  state: form.state,
                  zip: form.zip,
                  year_built: form.year ? Number(form.year) : null,
                  home_type: form.homeType,
                  bedrooms: form.beds === "6+" ? 6 : Number(form.beds),
                  bathrooms: form.baths === "4+" ? 4 : Number(form.baths),
                  sqft: form.sqft ? Number(String(form.sqft).replace(/[^\d]/g, "")) : null,
                  lot_size: form.lot,
                });
                await onReload();
                setOpen(false);
              }}
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function detailsFromHome(home: Home | null) {
  return {
    nickname: home?.nickname || home?.name || "",
    address: home?.address || "",
    city: home?.city || "",
    state: home?.state || "",
    zip: home?.zip || "",
    year: home?.year_built ? String(home.year_built) : "",
    homeType: home?.home_type || "Single family",
    beds: home?.bedrooms && home.bedrooms >= 6 ? "6+" : String(home?.bedrooms ?? 3),
    baths: home?.bathrooms && home.bathrooms >= 4 ? "4+" : String(home?.bathrooms ?? 2),
    sqft: home?.sqft ? String(home.sqft) : "",
    lot: home?.lot_size || "",
  };
}

function MortgageCard({ home, onReload }: { home: Home | null; onReload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [tip, setTip] = useState(false);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [form, setForm] = useState(() => mortgageFromHome(home));
  return (
    <>
      <div className="sl">Mortgage Info</div>
      <div className="section-card">
        <div className="section-toggle">
          <button type="button" onClick={() => { setForm(mortgageFromHome(home)); setOpen((value) => !value); }} style={{ display: "flex", alignItems: "center", gap: 7, background: "none", border: "none", flex: 1, textAlign: "left" }}>
            <div className="section-toggle-title">Mortgage Info</div>
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              className="mort-help-btn"
              aria-label="Where to find this info"
              onClick={() => setTip((value) => !value)}
            >
              ?
            </button>
            <button type="button" onClick={() => { setForm(mortgageFromHome(home)); setOpen((value) => !value); }} style={{ background: "none", border: "none", display: "flex", alignItems: "center", gap: 6 }}>
              <span className="section-edit-label">{open ? "Close" : "Edit"}</span>
            </button>
          </div>
        </div>
        {tip ? (
          <div style={{ background: "#F7F4EF", borderTop: ".5px solid rgba(0,0,0,.07)", padding: "12px 14px" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#22303E", marginBottom: 8 }}>Where to find this info</div>
            <div style={{ fontSize: 11, color: "#3D4B5C", lineHeight: 1.5 }}>
              Total loan amount is on your closing disclosure. Interest rate is on your monthly statement. Loan term and origination date are on your note. Property tax is on the county assessor site, and insurance is on your declarations page.
            </div>
          </div>
        ) : null}
        <div className={`section-body ${open ? "open" : ""}`}>
          <MortField label="Lender" value={form.lender} onChange={(lender) => setForm({ ...form, lender })} />
          <MortField label="Total loan amount" prefix="$" value={form.amount} onChange={(amount) => setForm({ ...form, amount })} />
          <MortField label="Interest rate" suffix="%" value={form.rate} onChange={(rate) => setForm({ ...form, rate })} />
          <div className="mort-field">
            <div className="mort-label">Loan term</div>
            <select className="mort-input" value={form.term} onChange={(e) => setForm({ ...form, term: e.target.value })}>
              {[10, 15, 20, 30].map((years) => (
                <option key={years} value={years}>
                  {years} years
                </option>
              ))}
            </select>
          </div>
          <MortField label="Loan origination date" value={form.originated} onChange={(originated) => setForm({ ...form, originated })} />
          <MortField label="Monthly payment" prefix="$" value={form.payment} onChange={(payment) => setForm({ ...form, payment })} />
          <MortField label="Property tax (annual)" prefix="$" value={form.tax} onChange={(tax) => setForm({ ...form, tax })} />
          <MortField label="Homeowner's insurance (annual)" prefix="$" value={form.insurance} onChange={(insurance) => setForm({ ...form, insurance })} />
          <div className="save-row">
            <button type="button" className="cancel-btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="save-btn"
              onClick={async () => {
                if (!home) return;
                await updateHome(home.id, {
                  lender_name: form.lender,
                  mortgage_balance: Number(String(form.amount).replace(/[^\d.]/g, "")),
                  interest_rate: Number(form.rate),
                  loan_term: Number(form.term),
                  loan_term_years: Number(form.term),
                  origination_date: form.originated,
                  loan_origination_date: form.originated,
                  monthly_payment: Number(String(form.payment).replace(/[^\d.]/g, "")),
                  property_tax: Number(String(form.tax).replace(/[^\d.]/g, "")),
                  annual_property_tax: Number(String(form.tax).replace(/[^\d.]/g, "")),
                  insurance: Number(String(form.insurance).replace(/[^\d.]/g, "")),
                  annual_insurance: Number(String(form.insurance).replace(/[^\d.]/g, "")),
                });
                await onReload();
                setOpen(false);
              }}
            >
              Save
            </button>
          </div>
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: ".5px solid rgba(0,0,0,.07)", textAlign: "center" }}>
            <button type="button" onClick={() => setQuoteOpen(true)} style={{ background: "none", border: "none", fontSize: 12, color: "#C4694A", fontWeight: 500 }}>
              Request a refinance quote ›
            </button>
          </div>
        </div>
      </div>
      {quoteOpen ? <RefinanceModal onClose={() => setQuoteOpen(false)} /> : null}
    </>
  );
}

function mortgageFromHome(home: Home | null) {
  return {
    lender: home?.lender_name || "",
    amount: home?.mortgage_balance ? String(home.mortgage_balance) : "",
    rate: home?.interest_rate ? String(home.interest_rate) : "",
    term: String(home?.loan_term_years ?? home?.loan_term ?? 30),
    originated: home?.loan_origination_date || home?.origination_date || "",
    payment: home?.monthly_payment ? String(home.monthly_payment) : "",
    tax: String(home?.annual_property_tax ?? home?.property_tax ?? ""),
    insurance: String(home?.annual_insurance ?? home?.insurance ?? ""),
  };
}

function MortField({
  label,
  value,
  onChange,
  prefix,
  suffix,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  prefix?: string;
  suffix?: string;
}) {
  return (
    <div className="mort-field">
      <div className="mort-label">{label}</div>
      {prefix || suffix ? (
        <div className="mort-input-prefix">
          {prefix ? <span className="mort-prefix">{prefix}</span> : null}
          <input className="mort-prefix-input" value={value} onChange={(e) => onChange(e.target.value)} />
          {suffix ? <span className="mort-prefix" style={{ borderLeft: ".5px solid rgba(0,0,0,.1)", borderRight: "none" }}>{suffix}</span> : null}
        </div>
      ) : (
        <input className="mort-input" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

function RefinanceModal({ onClose }: { onClose: () => void }) {
  const [note, setNote] = useState("Please send a refinance quote based on my current loan.");
  const [sent, setSent] = useState(false);
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>Request a refinance quote</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>
          <textarea className="caf-textarea" value={note} onChange={(e) => setNote(e.target.value)} />
          <button
            type="button"
            className="login-btn"
            onClick={async () => {
              await requestRefinanceQuote(note);
              setSent(true);
            }}
          >
            {sent ? "Quote requested" : "Send request"}
          </button>
        </div>
      </div>
    </div>
  );
}

function AgentCard({ bundle, onOpen, onReload }: { bundle: HomeownerBundle; onOpen: () => void; onReload: () => Promise<void> }) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [toftId, setToftId] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [graceDays, setGraceDays] = useState(7);
  return (
    <>
      <div className="sl">Real estate agent</div>
      {bundle.agentConnected && bundle.agent ? (
        <div className="card">
          <button type="button" onClick={onOpen} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
            <div className="contact-header">
              <div className="contact-av">{initials(bundle.agent.full_name, "RM")}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#22303E" }}>{bundle.agent.full_name}</div>
                <div style={{ fontSize: 11, color: "#8C8478", marginTop: 1 }}>
                  {bundle.agent.company} · HW-AGT-4821
                </div>
              </div>
              <span style={{ fontSize: 10, fontWeight: 600, background: "#EAF3DE", color: "#3B6D11", padding: "2px 7px", borderRadius: 20 }}>Connected</span>
            </div>
            <div className="info-row">
              <span className="info-label">View full profile & QR</span>
              <span style={{ color: "#C4C0B8" }}>›</span>
            </div>
          </button>
          <div style={{ padding: "0 16px 10px" }}>
            <button
              type="button"
              data-testid="remove-agent"
              onClick={() => {
                void fetchCoverage(bundle.home?.id).then((coverage) => setGraceDays(coverage.graceDays)).catch(() => undefined);
                setConfirmRemove(true);
              }}
              style={{ fontSize: 11, color: "#8C8478", background: "none", border: "none", textDecoration: "underline" }}
            >
              Remove agent
            </button>
          </div>
        </div>
      ) : (
        <>
          <RequestAgentCard bundle={bundle} onReload={onReload} onInviteInstead={() => setInviteOpen(true)} />
          <ConnectCard
            title="Connect your real estate agent"
            subtitle="Enter your agent's Toft ID or scan their QR code. When connected, your subscription is completely free."
            placeholder="Agent ID  e.g. HW-AGT-4821"
            value={toftId}
            onChange={setToftId}
            freeBadge
            inviteLabel="Invite my agent to Toft"
            inviteOpen={inviteOpen}
            onToggleInvite={() => setInviteOpen((value) => !value)}
            inviteMessage="Hey! I'm using Toft to manage my home — it tracks maintenance, home value, and equity. If you join as a Pro agent my subscription is free and you get me as a connected client. Here's the link: toft.com/agents"
            onConnect={async (code) => {
              await setAgentConnected(true, code);
              await onReload();
            }}
          />
        </>
      )}
      <ConfirmModal
        open={confirmRemove}
        title="Remove agent?"
        body={removeCoverageExplanation({
          kind: "agent",
          agentConnected: bundle.agentConnected,
          lenderConnected: bundle.lenderConnected,
          agentName: bundle.agent?.full_name,
          lenderName: bundle.lender?.name,
          graceDays,
        })}
        confirmLabel="Remove agent"
        onCancel={() => setConfirmRemove(false)}
        onConfirm={async () => {
          await setAgentConnected(false);
          setConfirmRemove(false);
          await onReload();
        }}
      />
    </>
  );
}

function LenderCard({ bundle, onOpen, onReload }: { bundle: HomeownerBundle; onOpen: () => void; onReload: () => Promise<void> }) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [toftId, setToftId] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [graceDays, setGraceDays] = useState(7);
  return (
    <>
      <div className="sl" id="lender-connect">Mortgage lender</div>
      {bundle.lenderConnected && bundle.lender ? (
        <div className="card">
          <button type="button" onClick={onOpen} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
            <div className="contact-header">
              <div className="contact-av" style={{ background: "#185FA5" }}>
                {initials(bundle.lender.name, "RB")}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#22303E" }}>{bundle.lender.name}</div>
                <div style={{ fontSize: 11, color: "#8C8478", marginTop: 1 }}>
                  {bundle.lender.company} · {bundle.lender.toft_id}
                </div>
              </div>
              <span style={{ fontSize: 10, fontWeight: 600, background: "#EAF3DE", color: "#3B6D11", padding: "2px 7px", borderRadius: 20 }}>Connected</span>
            </div>
            <div className="info-row">
              <span className="info-label">View full profile</span>
              <span style={{ color: "#C4C0B8" }}>›</span>
            </div>
          </button>
          <div style={{ padding: "0 16px 10px" }}>
            <button
              type="button"
              data-testid="remove-lender"
              onClick={() => {
                void fetchCoverage(bundle.home?.id).then((coverage) => setGraceDays(coverage.graceDays)).catch(() => undefined);
                setConfirmRemove(true);
              }}
              style={{ fontSize: 11, color: "#8C8478", background: "none", border: "none", textDecoration: "underline" }}
            >
              Remove lender
            </button>
          </div>
        </div>
      ) : (
        <ConnectCard
          title="Connect your mortgage lender"
          subtitle="Enter your lender's Toft ID to connect. Unlock the auto-fill refinance message and equity alerts."
          placeholder="Lender ID  e.g. HW-LND-7392"
          value={toftId}
          onChange={setToftId}
          inviteLabel="Invite my lender to Toft"
          inviteOpen={inviteOpen}
          onToggleInvite={() => setInviteOpen((value) => !value)}
          inviteMessage="Hey! I'm using Toft to track my home equity and mortgage. If you join as a Pro lender you'll get auto-fill refinance inquiries from me and other clients. Here's the link: toft.com/lenders"
          onConnect={async (code) => {
            await setLenderConnected(true, code);
            await onReload();
          }}
        />
      )}
      <ConfirmModal
        open={confirmRemove}
        title="Remove lender?"
        body={removeCoverageExplanation({
          kind: "lender",
          agentConnected: bundle.agentConnected,
          lenderConnected: bundle.lenderConnected,
          agentName: bundle.agent?.full_name,
          lenderName: bundle.lender?.name,
          graceDays,
        })}
        confirmLabel="Remove lender"
        onCancel={() => setConfirmRemove(false)}
        onConfirm={async () => {
          await setLenderConnected(false);
          setConfirmRemove(false);
          await onReload();
        }}
      />
    </>
  );
}

function ConnectCard({
  title,
  subtitle,
  placeholder,
  value,
  onChange,
  onConnect,
  inviteLabel,
  inviteOpen,
  onToggleInvite,
  inviteMessage,
  freeBadge,
}: {
  title: string;
  subtitle: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onConnect: (code?: string) => Promise<void>;
  inviteLabel: string;
  inviteOpen: boolean;
  onToggleInvite: () => void;
  inviteMessage: string;
  freeBadge?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  return (
    <div className="connect-card">
      <div className="connect-card-inner">
        {freeBadge ? <div className="connect-free-badge">✓ Free subscription when connected</div> : null}
        <div className="connect-card-title">{title}</div>
        <div className="connect-card-sub">{subtitle}</div>
        <div className="connect-id-row">
          <input className="connect-id-input" data-testid={placeholder.toLowerCase().includes("lender") ? "lender-connect-id" : "agent-connect-id"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
          <button
            type="button"
            className="connect-id-btn"
            data-testid={placeholder.toLowerCase().includes("lender") ? "lender-connect-btn" : "agent-connect-btn"}
            onClick={() => {
              const kind = placeholder.toLowerCase().includes("lender") ? "lender" : "agent";
              if (!isValidConnectCode(value, kind)) {
                setScanError(connectCodeError(kind));
                return;
              }
              setScanError(null);
              void onConnect(value.trim()).catch((err) => {
                setScanError(err instanceof Error ? err.message : connectCodeError(kind));
              });
            }}
          >
            Connect
          </button>
        </div>
        {scanError ? <p style={{ color: "#993C1D", fontSize: 12, marginTop: 6 }}>{scanError}</p> : null}
        <button type="button" className="connect-qr-btn" onClick={() => setScanOpen(true)}>
          Scan QR code
        </button>
        {scanOpen ? (
          <ScanCodeSheet
            kind={placeholder.toLowerCase().includes("lender") ? "lender" : "agent"}
            onClose={() => setScanOpen(false)}
            onValid={async (code) => {
              onChange(code);
              setScanOpen(false);
              await onConnect(code);
            }}
          />
        ) : null}
        <div className="connect-divider">
          <div className="connect-divider-line" />
          <div className="connect-divider-text">Not on Toft yet?</div>
          <div className="connect-divider-line" />
        </div>
        <button type="button" className="connect-invite-btn" onClick={onToggleInvite}>
          {inviteLabel}
        </button>
        <div className={`invite-sheet ${inviteOpen ? "open" : ""}`}>
          <div className="invite-msg-box">{inviteMessage}</div>
          <div className="invite-actions" style={{ display: "flex", gap: 8 }}>
            <a className="invite-action-btn" href={`sms:?body=${encodeURIComponent(inviteMessage)}`}>
              Text
            </a>
            <a className="invite-action-btn" href={`mailto:?subject=Join me on Toft&body=${encodeURIComponent(inviteMessage)}`}>
              Email
            </a>
            <button
              type="button"
              className="invite-action-btn"
              onClick={async () => {
                if (navigator.share) await navigator.share({ text: inviteMessage });
                else await navigator.clipboard.writeText(inviteMessage);
              }}
            >
              Share
            </button>
            <button
              type="button"
              className="invite-action-btn"
              onClick={async () => {
                await navigator.clipboard.writeText(inviteMessage);
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DocumentVault({
  home,
  documents,
  onReload,
  onOpen,
}: {
  home: Home | null;
  documents: HomeDocument[];
  onReload: () => Promise<void>;
  onOpen: (doc: HomeDocument) => void;
}) {
  const [open, setOpen] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const standard = ["Home Inspection Report", "Closing Disclosure", "Homeowners Insurance"];
  const rows = [
    ...documents,
    ...standard
      .filter((name) => !documents.some((doc) => doc.name === name))
      .map(
        (name) =>
          ({
            id: `missing-${name}`,
            home_id: home?.id ?? "",
            name,
            category: name,
            file_name: null,
            file_size: null,
            mime_type: null,
            uploaded_at: "",
            notes: "Not uploaded yet",
            created_at: "",
          }) as HomeDocument,
      ),
  ];
  return (
    <>
      <div className="sl">Document vault</div>
      <div className="section-card">
        <button type="button" className="section-toggle" onClick={() => setOpen((value) => !value)} style={{ width: "100%", background: "transparent", border: "none" }}>
          <div className="section-toggle-title">Document vault</div>
          <span className="section-edit-label">{open ? "Hide" : "View"}</span>
        </button>
        <div className={`section-body ${open ? "open" : ""}`} style={{ padding: 0 }}>
          {rows.map((doc) => (
            <div key={doc.id} className="doc-row">
              <span className="pdf-badge">{doc.mime_type?.startsWith("image/") ? "IMG" : "PDF"}</span>
              <button type="button" className="doc-info" onClick={() => doc.file_name && onOpen(doc)} style={{ background: "none", border: "none", textAlign: "left" }}>
                <div className="doc-name">{doc.name}</div>
                <div className="doc-meta">{doc.file_size ? `${doc.file_size} · ${doc.notes ?? ""}` : doc.notes || "Not uploaded yet"}</div>
              </button>
              {doc.file_name ? (
                <button
                  type="button"
                  className="doc-btn"
                  title="Download"
                  onClick={() => downloadDocument(doc)}
                >
                  ↓
                </button>
              ) : null}
              {doc.file_name && !doc.id.startsWith("missing-") ? (
                <button
                  type="button"
                  className="doc-btn"
                  title="Delete"
                  onClick={async () => {
                    if (!confirm(`Delete ${doc.name}?`)) return;
                    await deleteDocument(doc.id);
                    await onReload();
                  }}
                >
                  ×
                </button>
              ) : null}
              <button
                type="button"
                className="doc-btn"
                title="Email"
                onClick={() => {
                  window.location.href = `mailto:?subject=${encodeURIComponent(doc.name)}&body=${encodeURIComponent(`Sharing ${doc.name} for ${home?.address ?? "my home"}.`)}`;
                }}
              >
                ✉
              </button>
            </div>
          ))}
          {!documents.some((doc) => doc.name === "Warranty") ? (
            <div className="doc-row">
              <span className="pdf-badge">PDF</span>
              <div className="doc-info">
                <div className="doc-name">Warranty</div>
                <div className="doc-meta">Not uploaded yet</div>
              </div>
              <button type="button" className="doc-btn" title="Upload" onClick={() => setUploadOpen(true)}>
                ↑
              </button>
            </div>
          ) : null}
          <div style={{ padding: "10px 14px" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#22303E", marginBottom: 6 }}>Other Documents</div>
            <button type="button" className="add-btn-dashed" onClick={() => setUploadOpen(true)}>
              Upload a document
            </button>
          </div>
        </div>
      </div>
      {uploadOpen && home ? (
        <UploadDocModal
          homeId={home.id}
          onClose={() => setUploadOpen(false)}
          onSaved={async () => {
            setUploadOpen(false);
            await onReload();
          }}
        />
      ) : null}
    </>
  );
}

function UploadDocModal({ homeId, onClose, onSaved }: { homeId: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState("Other document");
  const [fileName, setFileName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>Upload a document</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>
          <label className="input-label">Document name</label>
          <input className="login-input" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="input-label" style={{ marginTop: 8 }}>
            File
          </label>
          <input
            className="login-input"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
            onChange={(e) => {
              const next = e.target.files?.[0] ?? null;
              setFile(next);
              setFileName(next?.name ?? "");
            }}
          />
          {error ? <p style={{ color: "#993C1D", fontSize: 12 }}>{error}</p> : null}
          <button
            type="button"
            className="login-btn"
            onClick={async () => {
              if (file && file.size > 5 * 1024 * 1024) {
                setError("Files must be 5 MB or smaller.");
                return;
              }
              const fileData = file ? await readFileAsDataUrl(file) : null;
              await addDocument({
                homeId,
                name,
                fileName: fileName || `${name}.pdf`,
                fileSize: file ? `${Math.max(1, Math.round(file.size / 1024))} KB` : "Uploaded",
                mimeType: file?.type || "application/pdf",
                category: name === "Warranty" ? "Warranty" : "Other",
                fileData,
              });
              await onSaved();
            }}
          >
            Save to vault
          </button>
        </div>
      </div>
    </div>
  );
}

function PdfDrawer({ doc, home, onClose }: { doc: HomeDocument; home: Home | null; onClose: () => void }) {
  return (
    <div className="pdf-viewer open" id="pdf-viewer" style={{ display: "flex" }}>
      <div className="pdf-viewer-header">
        <button type="button" className="pdf-viewer-back" onClick={onClose} aria-label="Close">
          ←
        </button>
        <div className="pdf-viewer-title">{doc.name}</div>
        <div className="pdf-viewer-actions">
          <button
            type="button"
            className="pdf-viewer-btn"
            onClick={() => {
              window.location.href = `mailto:?subject=${encodeURIComponent(doc.name)}`;
            }}
          >
            Email
          </button>
          <button
            type="button"
            className="pdf-viewer-btn"
            onClick={async () => {
              if (navigator.share) {
                try {
                  await navigator.share({ title: doc.name, text: `${doc.name} for ${home?.address ?? "my home"}` });
                  return;
                } catch {
                  // Fall through to download when share is cancelled or unavailable.
                }
              }
              downloadDocument(doc);
            }}
          >
            Save / Share
          </button>
        </div>
      </div>
      <div className="pdf-viewer-scroll">
        <div className="pdf-page">
          <div className="pdf-page-header">
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#22303E" }}>{doc.name}</div>
              <div style={{ fontSize: 11, color: "#8C8478" }}>
                {home?.address}, {home?.city} {home?.state}
              </div>
            </div>
            <div className="pdf-page-num">Page 1 of 1</div>
          </div>
          <DocumentPreview doc={doc} />
        </div>
      </div>
    </div>
  );
}

function SharedAccessView({
  bundle,
  onBack,
  onOpenMember,
  onReload,
}: {
  bundle: HomeownerBundle;
  onBack: () => void;
  onOpenMember: (id: string) => void;
  onReload: () => Promise<void>;
}) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const inviteLink = `${getLiveAppUrl()}/signup?household=${encodeURIComponent(bundle.inviteCode)}`;
  const grouped = useMemo(() => {
    return bundle.homes.map((home) => ({
      home,
      members: bundle.members.filter((member) => member.home_id === home.id),
    }));
  }, [bundle.homes, bundle.members]);

  return (
    <div className="tab active" id="tab-profile">
      <div className="phd-back" style={{ paddingBottom: 12 }}>
        <button type="button" className="back-btn" onClick={onBack}>
          ← Back to profile
        </button>
        <div style={{ color: "#fff", fontSize: 18, fontWeight: 600 }}>Shared Access</div>
        <div style={{ color: "rgba(255,255,255,.55)", fontSize: 12, marginTop: 2 }}>{bundle.home?.address}</div>
      </div>
      <div style={{ margin: "10px 14px 8px", background: "#fff", borderRadius: 10, border: ".5px solid rgba(0,0,0,.1)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px" }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#C4694A" }} />
          <span style={{ fontSize: 13, fontWeight: 500, color: "#22303E", flex: 1 }}>Invite link · {bundle.inviteCode}</span>
          <button
            type="button"
            onClick={async () => {
              if (navigator.share) await navigator.share({ title: "Join my Toft household", url: inviteLink });
              else await navigator.clipboard.writeText(inviteLink);
            }}
            style={{ fontSize: 11, fontWeight: 500, color: "#C4694A", background: "#FFF7F5", border: ".5px solid rgba(196,105,74,.2)", borderRadius: 20, padding: "3px 9px" }}
          >
            Share
          </button>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(`${bundle.inviteCode} ${inviteLink}`);
              setCopied(true);
            }}
            style={{ fontSize: 11, fontWeight: 500, color: "#C4694A", background: "#FFF7F5", border: ".5px solid rgba(196,105,74,.2)", borderRadius: 20, padding: "3px 9px" }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
      <div style={{ margin: "0 14px 8px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div className="sl" style={{ padding: 0 }}>
          Members
        </div>
        <button type="button" className="invite-btn" onClick={() => setInviteOpen(true)}>
          + Invite
        </button>
      </div>
      {grouped.map(({ home, members }) => (
        <div className="card" key={home.id} style={{ marginTop: 0 }}>
          <div className="prop-mem-header">
            <span className="prop-mem-label">
              {home.address}
              {home.property_type && home.property_type !== "Primary" ? ` (${home.property_type})` : ""}
            </span>
          </div>
          {members.map((member) => {
            const access = accessSummary(member);
            return (
              <button
                key={member.id}
                type="button"
                className="member-row"
                onClick={() => onOpenMember(member.id)}
                style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}
              >
                <div className="mem-av" style={{ background: member.role === "Tenant" ? "#854F0B" : "#3D4B5C" }}>
                  {initials(member.name, "HW")}
                </div>
                <div className="mem-info">
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div className="mem-name">{member.name}</div>
                    <span className={`role-chip ${roleChipClass(member.role)}`}>{member.role}</span>
                  </div>
                  <div className="mem-role">
                    {member.status === "pending" ? "Invite pending" : member.lease_note || (member.joined_at ? `Joined ${new Date(member.joined_at).toLocaleDateString("en-US", { month: "short", year: "numeric" })}` : "Joined")}
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                  <span className={`access-chip ${access.className}`}>{access.label}</span>
                  {member.access_expires ? <span className="expiry-chip">Expires {member.access_expires}</span> : null}
                </div>
              </button>
            );
          })}
          {members.length === 0 ? <div style={{ padding: 14, fontSize: 12, color: "#8C8478" }}>No members on this property yet.</div> : null}
        </div>
      ))}
      {inviteOpen ? (
        <InviteMemberModal
          homes={bundle.homes}
          defaultHomeId={bundle.home?.id ?? bundle.homes[0]?.id ?? ""}
          onClose={() => setInviteOpen(false)}
          onSaved={async () => {
            setInviteOpen(false);
            await onReload();
          }}
        />
      ) : null}
    </div>
  );
}

function InviteMemberModal({
  homes,
  defaultHomeId,
  onClose,
  onSaved,
}: {
  homes: Home[];
  defaultHomeId: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [homeId, setHomeId] = useState(defaultHomeId);
  const [role, setRole] = useState<MemberRole>("Family");
  const [expires, setExpires] = useState("");
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>Invite a member</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>
          <input className="login-input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="login-input" style={{ marginTop: 8 }} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select className="login-input" style={{ marginTop: 8 }} value={homeId} onChange={(e) => setHomeId(e.target.value)}>
            {homes.map((home) => (
              <option key={home.id} value={home.id}>
                {propertyLabel(home)}
              </option>
            ))}
          </select>
          <select className="login-input" style={{ marginTop: 8 }} value={role} onChange={(e) => setRole(e.target.value as MemberRole)}>
            {MEMBER_ROLES.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <label className="input-label" style={{ marginTop: 8 }}>
            Lease / access expiry (optional)
          </label>
          <input className="login-input" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} />
          <button
            type="button"
            className="login-btn"
            onClick={async () => {
              if (!name.trim() || !email.trim() || !homeId) return;
              await inviteMember({ name, email, homeId, role, accessExpires: expires || null });
              await onSaved();
            }}
          >
            Send invite
          </button>
        </div>
      </div>
    </div>
  );
}

function MemberEditor({
  member,
  home,
  agentName,
  onBack,
  onReload,
}: {
  member: SharedAccessMember;
  home: Home | null;
  agentName: string;
  onBack: () => void;
  onReload: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(member);
  const [resent, setResent] = useState(false);
  function setRole(role: MemberRole) {
    setDraft({ ...draft, role, ...defaultsForRole(role) });
  }
  return (
    <div className="tab active" id="tab-profile">
      <div className="phd-back">
        <button type="button" className="back-btn" onClick={onBack}>
          ← Back to members
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="mem-av" style={{ width: 46, height: 46, fontSize: 14, background: "#3D4B5C" }}>
            {initials(member.name, "HW")}
          </div>
          <div>
            <div style={{ color: "#fff", fontSize: 16, fontWeight: 600 }}>{member.name}</div>
            <div style={{ color: "rgba(255,255,255,.6)", fontSize: 12, marginTop: 2 }}>
              {home?.address} · {member.status === "pending" ? "Invite pending" : member.role}
            </div>
          </div>
        </div>
      </div>
      {member.status === "pending" ? (
        <div style={{ margin: "10px 14px 0", background: "#FFF3E0", borderRadius: 10, padding: "10px 12px" }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#854F0B" }}>Invite not yet accepted</div>
          <button
            type="button"
            onClick={async () => {
              await resendMemberInvite(member.id);
              setResent(true);
            }}
            style={{ fontSize: 11, color: "#854F0B", background: "none", border: "none", textDecoration: "underline", padding: 0, marginTop: 2 }}
          >
            {resent ? "Invite resent" : `Sent to ${member.email} · Resend invite`}
          </button>
        </div>
      ) : null}
      <div className="sl">Role</div>
      <div className="card" style={{ padding: "12px 14px" }}>
        <div style={{ fontSize: 12, color: "#8C8478", marginBottom: 8 }}>Defines default access level. You can override individual tabs below.</div>
        <div className="role-selector">
          {MEMBER_ROLES.map((role) => (
            <button key={role} type="button" className={`role-opt ${draft.role === role ? "sel" : ""}`} onClick={() => setRole(role)}>
              {role}
            </button>
          ))}
        </div>
      </div>
      <div className="sl">Tab access</div>
      <div className="card">
        <ToggleRow label="Home dashboard" sub="Agent info, home value snapshot, coming up tasks" checked={draft.tab_home} onChange={(tab_home) => setDraft({ ...draft, tab_home })} />
        <ToggleRow label="Maintenance" sub="View and complete maintenance tasks, appliance details" checked={draft.tab_maint} onChange={(tab_maint) => setDraft({ ...draft, tab_maint })} />
        <ToggleRow label="Home Value" sub="Estimated value, equity calculator, mortgage details" checked={draft.tab_value} onChange={(tab_value) => setDraft({ ...draft, tab_value })} />
        <ToggleRow label="Trusted Partners" sub="View and contact vetted contractors" checked={draft.tab_partners} onChange={(tab_partners) => setDraft({ ...draft, tab_partners })} />
        <ToggleRow label="Profile & settings" sub="View home details and mortgage info (read-only)" checked={draft.tab_profile} onChange={(tab_profile) => setDraft({ ...draft, tab_profile })} />
      </div>
      <div className="sl">Document access</div>
      <div className="card">
        <ToggleRow label="Inspection report" sub="Home inspection PDF" checked={draft.doc_inspection} onChange={(doc_inspection) => setDraft({ ...draft, doc_inspection })} />
        <ToggleRow
          label="Closing disclosure"
          sub={draft.role === "Tenant" ? "Sensitive · Not recommended for tenants" : "Sensitive"}
          checked={draft.doc_closing}
          onChange={(doc_closing) => setDraft({ ...draft, doc_closing })}
        />
        <ToggleRow label="Homeowner's insurance" sub="Policy declarations" checked={draft.doc_insurance} onChange={(doc_insurance) => setDraft({ ...draft, doc_insurance })} />
      </div>
      <div className="sl">Notifications</div>
      <div className="card">
        <ToggleRow label="Maintenance reminders" sub="Forward task due reminders to this member" checked={draft.notify_maint} onChange={(notify_maint) => setDraft({ ...draft, notify_maint })} />
        <ToggleRow label="Agent tips & posts" sub={`Forward market updates from ${agentName || "Rylar Masco"}`} checked={draft.notify_agent} onChange={(notify_agent) => setDraft({ ...draft, notify_agent })} />
        <ToggleRow label="Equity alerts" sub="Notify when home value changes significantly" checked={draft.notify_equity} onChange={(notify_equity) => setDraft({ ...draft, notify_equity })} />
      </div>
      {member.status === "joined" ? (
        <div style={{ margin: "10px 14px 0" }}>
          <button
            type="button"
            className="login-btn"
            onClick={async () => {
              await updateMember(member.id, draft);
              await setPreviewMember(member.id);
              await onReload();
              onBack();
            }}
          >
            Preview as member
          </button>
        </div>
      ) : null}
      <div style={{ margin: "10px 14px 20px", display: "flex", gap: 8 }}>
        <button
          type="button"
          style={{ flex: 1, background: "#C4694A", color: "#fff", border: "none", borderRadius: 9, padding: 11, fontSize: 13, fontWeight: 600 }}
          onClick={async () => {
            await updateMember(member.id, draft);
            await onReload();
            onBack();
          }}
        >
          Save changes
        </button>
        {member.status === "pending" ? (
          <button
            type="button"
            style={{ background: "#F7F4EF", color: "#993C1D", border: "none", borderRadius: 9, padding: "11px 14px", fontSize: 13 }}
            onClick={async () => {
              await cancelMemberInvite(member.id);
              await onReload();
              onBack();
            }}
          >
            Cancel invite
          </button>
        ) : (
          <button
            type="button"
            style={{ background: "#F7F4EF", color: "#993C1D", border: "none", borderRadius: 9, padding: "11px 14px", fontSize: 13 }}
            onClick={async () => {
              await removeMember(member.id);
              await onReload();
              onBack();
            }}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

function ToggleRow({ label, sub, checked, onChange }: { label: string; sub: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="toggle-row">
      <div className="toggle-info">
        <div className="toggle-label">{label}</div>
        <div className="toggle-sublabel">{sub}</div>
      </div>
      <label className="hw-toggle">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="hw-toggle-slider" />
      </label>
    </div>
  );
}

function isDemoRylar(agent: HomeownerBundle["agent"]) {
  return !agent || agent.id === "demo-agent" || agent.email === "rylar@mascorealty.com" || agent.full_name === "Rylar Masco";
}

function displayAgentPhone(phone?: string | null) {
  if (!phone || phone === "801-555-0199" || phone === "(801) 555-0182" || phone === "(801) 555-0199") return "(435) 340-1453";
  return phone;
}

function agentTelHref(phone?: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits || digits === "8015550199" || digits === "8015550182" || digits === "4353401453") return "tel:+14353401453";
  if (digits.length === 10) return `tel:+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `tel:+${digits}`;
  return `tel:${digits}`;
}

function agentSmsHref(phone?: string | null) {
  return agentTelHref(phone).replace("tel:", "sms:");
}

function AgentProfileView({ agent, onBack }: { agent: HomeownerBundle["agent"]; onBack: () => void }) {
  const [copied, setCopied] = useState(false);
  const id = "HW-AGT-4821";
  const demoRylar = isDemoRylar(agent);
  const phone = displayAgentPhone(agent?.phone);
  const website = agent?.website || "https://www.mascorealty.com/";
  const websiteLabel = website.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const office = agent?.office_address || (demoRylar ? "10459 S Temple Dr #102, South Jordan, UT 84095" : null);
  const serviceAreas = agent?.service_areas || (demoRylar ? "South Jordan, Salt Lake, Utah, Davis & Weber counties" : null);
  const showEmail = Boolean(agent?.email) && !demoRylar;
  const firstName = (agent?.full_name ?? "Rylar Masco").split(" ")[0] || "Rylar";
  return (
    <div className="tab active" id="tab-profile">
      <div className="phd-back">
        <button type="button" className="back-btn" onClick={onBack}>
          ← Back to profile
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="contact-av" style={{ width: 46, height: 46, fontSize: 14 }}>
            {initials(agent?.full_name, "RM")}
          </div>
          <div>
            <div style={{ color: "#fff", fontSize: 16, fontWeight: 600 }}>{agent?.full_name ?? "Rylar Masco"}</div>
            <div style={{ color: "rgba(255,255,255,.6)", fontSize: 12, marginTop: 2 }}>{agent?.company ?? "Masco Realty | Utah Key Real Estate"}</div>
          </div>
        </div>
      </div>
      <div className="sl">Contact info</div>
      <div className="card">
        <div className="info-row">
          <span className="info-label">Phone</span>
          <span className="info-val">{phone}</span>
        </div>
        {showEmail ? (
          <div className="info-row">
            <span className="info-label">Email</span>
            <span className="info-val">{agent?.email}</span>
          </div>
        ) : null}
        <a className="info-row" href={website.startsWith("http") ? website : `https://${website}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
          <span className="info-label">Website</span>
          <span className="info-val" style={{ color: "#C4694A", fontSize: 12 }}>
            {websiteLabel}
          </span>
        </a>
        {office ? (
          <div className="info-row">
            <span className="info-label">Office</span>
            <span className="info-val" style={{ fontSize: 12, textAlign: "right" }}>
              {office.includes(",") ? (
                <>
                  {office.split(",")[0]}
                  <br />
                  {office.split(",").slice(1).join(",").trim()}
                </>
              ) : (
                office
              )}
            </span>
          </div>
        ) : null}
        {serviceAreas ? (
          <div className="info-row">
            <span className="info-label">Service areas</span>
            <span className="info-val" style={{ fontSize: 12, textAlign: "right", maxWidth: "62%" }}>
              {serviceAreas}
            </span>
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", gap: 8, margin: "0 14px 10px" }}>
        <a className="pill-btn" href={agentTelHref(agent?.phone)} style={{ textDecoration: "none" }}>
          Call
        </a>
        <a className="pill-btn" href={agentSmsHref(agent?.phone)} style={{ textDecoration: "none" }}>
          Text
        </a>
        <a className="pill-btn" href={website.startsWith("http") ? website : `https://${website}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
          Website
        </a>
      </div>
      <div className="sl">Toft agent ID</div>
      <div className="card card-pad">
        <QrBlock value={`${getLiveAppUrl()}/signup?agent=${id}`} size={140} label={`Scan to connect with ${firstName}`} />
        <div className="qr-id" style={{ textAlign: "center", marginTop: 8 }}>
          {id}
        </div>
        <button
          type="button"
          className="qr-btn"
          onClick={async () => {
            await navigator.clipboard.writeText(id);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy ID"}
        </button>
      </div>
    </div>
  );
}

function LenderProfileView({ lender, home, onBack }: { lender: ConnectedLender | null; home: Home | null; onBack: () => void }) {
  return (
    <div className="tab active" id="tab-profile">
      <div className="phd-back">
        <button type="button" className="back-btn" onClick={onBack}>
          ← Back to profile
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div className="contact-av" style={{ width: 46, height: 46, fontSize: 14, background: "#185FA5" }}>
            {initials(lender?.name, "RB")}
          </div>
          <div>
            <div style={{ color: "#fff", fontSize: 16, fontWeight: 600 }}>{lender?.name ?? "Rachel Barnes"}</div>
            <div style={{ color: "rgba(255,255,255,.6)", fontSize: 12, marginTop: 2 }}>{lender?.company ?? "First National Bank"}</div>
          </div>
        </div>
      </div>
      <div className="sl">Contact info</div>
      <div className="card">
        <div className="info-row">
          <span className="info-label">Phone</span>
          <span className="info-val">{lender?.phone ?? "(801) 555-0294"}</span>
        </div>
        <div className="info-row">
          <span className="info-label">Email</span>
          <span className="info-val">{lender?.email ?? "rachel@firstnational.com"}</span>
        </div>
        <div className="info-row">
          <span className="info-label">NMLS #</span>
          <span className="info-val">{lender?.nmls ?? "204817"}</span>
        </div>
        <div className="info-row">
          <span className="info-label">Website</span>
          <span className="info-val" style={{ color: "#C4694A" }}>
            {lender?.website ?? "firstnational.com"}
          </span>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, margin: "0 14px 10px" }}>
        <a className="pill-btn" href={`tel:${lender?.phone ?? "8015550294"}`}>
          Call
        </a>
        <a className="pill-btn" href={`sms:${lender?.phone ?? "8015550294"}`}>
          Text
        </a>
        <a className="pill-btn" href={`mailto:${lender?.email ?? "rachel@firstnational.com"}`}>
          Email
        </a>
        <a className="pill-btn" href={`https://${lender?.website ?? "firstnational.com"}`} target="_blank" rel="noreferrer">
          Website
        </a>
      </div>
      <div className="sl">Current loan</div>
      <div className="card">
        <div className="info-row">
          <span className="info-label">Rate</span>
          <span className="info-val">{pct(home?.interest_rate ?? 4.875)}</span>
        </div>
        <div className="info-row">
          <span className="info-label">Term</span>
          <span className="info-val">{home?.loan_term_years ?? home?.loan_term ?? 30}-year fixed</span>
        </div>
        <div className="info-row">
          <span className="info-label">Monthly</span>
          <span className="info-val">{money(monthlyPayment(home?.mortgage_balance ?? 300000, home?.interest_rate ?? 4.875, home?.loan_term_years ?? 30))}/mo</span>
        </div>
        <div className="info-row">
          <span className="info-label">Balance</span>
          <span className="info-val">{money(home?.mortgage_balance ?? 300000)}</span>
        </div>
      </div>
    </div>
  );
}

function ScanCodeSheet({
  kind,
  onClose,
  onValid,
}: {
  kind: "agent" | "lender";
  onClose: () => void;
  onValid: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>Scan or enter code</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>
          <div style={{ background: "#22303E", color: "#fff", borderRadius: 12, padding: 18, textAlign: "center", marginBottom: 12 }}>
            Camera preview
            <div style={{ fontSize: 12, opacity: 0.7, marginTop: 6 }}>Point at a Toft QR code, or type the ID below.</div>
          </div>
          <input
            className="login-input"
            placeholder={kind === "agent" ? "HW-AGT-4821" : "HW-LND-7392"}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          {error ? <p style={{ color: "#993C1D", fontSize: 12 }}>{error}</p> : null}
          <button
            type="button"
            className="login-btn"
            onClick={async () => {
              if (!isValidConnectCode(code, kind)) {
                setError(kind === "agent" ? "That is not a valid agent code. Use HW-AGT-…" : "That is not a valid lender code. Use HW-LND-…");
                return;
              }
              await onValid(code.trim().toUpperCase());
            }}
          >
            Connect with this code
          </button>
        </div>
      </div>
    </div>
  );
}

function DocumentPreview({ doc }: { doc: HomeDocument }) {
  if (doc.file_data?.startsWith("data:image/")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={doc.file_data} alt={doc.name} style={{ width: "100%", borderRadius: 8 }} />
    );
  }
  if (doc.file_data?.startsWith("data:application/pdf") || doc.mime_type === "application/pdf") {
    if (doc.file_data) {
      return <iframe title={doc.name} src={doc.file_data} style={{ width: "100%", height: 360, border: "none" }} />;
    }
  }
  if (doc.file_data?.startsWith("data:text/") || doc.mime_type?.startsWith("text/")) {
    const text = doc.file_data ? decodeDataUrl(doc.file_data) : doc.notes || "";
    return <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, color: "#3D4B5C" }}>{text}</pre>;
  }
  return (
    <p style={{ fontSize: 12, color: "#3D4B5C", lineHeight: 1.6 }}>
      {doc.file_data ? `${doc.file_name ?? doc.name} is ready to download.` : `${doc.name} preview. ${doc.notes || "Upload a file to see the real document here."}`}
    </p>
  );
}

function downloadDocument(doc: HomeDocument) {
  const link = document.createElement("a");
  if (doc.file_data) {
    link.href = doc.file_data;
  } else {
    const blob = new Blob([`${doc.name}\n${doc.notes ?? ""}`], { type: "text/plain" });
    link.href = URL.createObjectURL(blob);
  }
  link.download = doc.file_name || `${doc.name}.pdf`;
  link.click();
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function decodeDataUrl(value: string) {
  try {
    const payload = value.split(",")[1] ?? "";
    return atob(payload);
  } catch {
    return value;
  }
}
