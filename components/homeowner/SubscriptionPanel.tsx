"use client";

import { useEffect, useState } from "react";
import { RequestAgentForm, RequestStatus } from "@/components/homeowner/RequestAgentFlow";
import { canCallBillingApi, openBillingPortal, startCheckout } from "@/lib/billing-client";
import type { AgentRequest, CoverageSnapshot } from "@/lib/coverage";
import { fetchCoverage, fetchHomeownerAgentRequest, markDemoOwnPlan } from "@/lib/coverage-client";
import type { HomeownerBundle } from "@/lib/types";

export function SubscriptionPanel({
  bundle,
  onReload,
  onConnectLender,
}: {
  bundle: HomeownerBundle;
  onReload: () => Promise<void>;
  onConnectLender?: () => void;
}) {
  const [coverage, setCoverage] = useState<CoverageSnapshot | null>(null);
  const [request, setRequest] = useState<AgentRequest | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);

  async function reload() {
    try {
      const [nextCoverage, nextRequest] = await Promise.all([fetchCoverage(bundle.home?.id), fetchHomeownerAgentRequest()]);
      setCoverage(nextCoverage);
      setRequest(nextRequest);
    } catch {
      setCoverage(null);
    }
  }

  useEffect(() => {
    void reload();
    // Reload when connection flags change after Profile actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle.agentConnected, bundle.lenderConnected, bundle.home?.id]);

  const source = coverage?.source ?? (bundle.agentConnected ? "agent" : bundle.lenderConnected ? "lender" : "none");
  const tone = coverage?.boxTone ?? (source === "agent" || source === "lender" ? "green" : source === "own" ? "white" : "amber");
  const title =
    coverage?.boxTitle ??
    (source === "agent"
      ? `Free. Covered by ${bundle.agent?.full_name ?? "your agent"}`
      : source === "lender"
        ? `Free. Covered by ${bundle.lender?.name ?? "your lender"}`
        : source === "own"
          ? "Homeowner plan, $15.99/mo"
          : "Choose how to keep Toft");
  const body =
    coverage?.boxBody ??
    (source === "agent"
      ? "Your agent's Toft plan pays for yours. You pay $0/mo as long as you stay connected."
      : source === "lender"
        ? "Your lender's Toft plan pays for yours. You pay $0/mo as long as you stay connected."
        : source === "own"
          ? "You pay for Toft yourself. Connect an agent or lender on Toft and it becomes free."
          : "No agent or lender is covering you. You won't be charged unless you pick the paid plan.");

  const boxStyle =
    tone === "green"
      ? { background: "#EAF3DE", color: "#3B6D11", border: ".5px solid rgba(59,109,17,.2)" }
      : tone === "amber"
        ? { background: "#FAEEDA", color: "#854F0B", border: ".5px solid rgba(133,79,11,.2)" }
        : { background: "#fff", color: "#22303E", border: ".5px solid rgba(0,0,0,.08)" };

  async function choosePlan() {
    setBillingError(null);
    if (!canCallBillingApi()) {
      await markDemoOwnPlan();
      await reload();
      return;
    }
    try {
      window.location.href = await startCheckout("homeowner_basic");
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : "Unable to start checkout.");
    }
  }

  async function manageBilling() {
    setBillingError(null);
    if (!canCallBillingApi()) {
      setBillingError("Practice billing portal: Demo Mode never opens Stripe.");
      return;
    }
    try {
      window.location.href = await openBillingPortal();
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : "Unable to open billing.");
    }
  }

  return (
    <div data-testid="homeowner-subscription">
      <div className="sl">Subscription</div>
      <div className="coverage-status-box" data-testid="coverage-status-box" style={{ ...boxStyle, borderRadius: 12, margin: "0 14px 10px", padding: "12px 14px" }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: 12, lineHeight: 1.5 }}>{body}</div>
      </div>

      <div className="card" data-testid="all-plans-list" style={{ margin: "0 14px 10px" }}>
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#22303E" }}>All plans</div>
          <div style={{ fontSize: 12, color: "#8C8478", marginTop: 4 }}>Same full app on every plan. Only who pays is different.</div>
        </div>

        <PlanRow
          title="Covered by your agent"
          price="$0"
          active={source === "agent"}
          detail={
            bundle.agentConnected
              ? `${bundle.agent?.full_name ?? "Your agent"} is covering your plan.`
              : request?.status === "invited"
                ? `${request.agent_name || "An agent"} wants to connect.`
                : "Request a local agent or connect one you already know."
          }
        >
          {!bundle.agentConnected && request && ["new", "matched", "invited"].includes(request.status) ? (
            <RequestStatus
              request={request}
              onChanged={async () => {
                await reload();
                await onReload();
              }}
            />
          ) : !bundle.agentConnected ? (
            <button type="button" className="login-btn" data-testid="plan-request-agent" onClick={() => setFormOpen(true)}>
              Request an agent
            </button>
          ) : null}
        </PlanRow>

        <PlanRow
          title="Covered by your lender"
          price="$0"
          active={source === "lender"}
          detail={
            bundle.agentConnected && bundle.lenderConnected
              ? `${bundle.lender?.name ?? "Your lender"} is connected too, so you stay free if your agent leaves.`
              : bundle.lenderConnected
                ? `${bundle.lender?.name ?? "Your lender"} is covering your plan.`
                : "Connect your lender on Toft and your plan stays free."
          }
        >
          {!bundle.lenderConnected ? (
            <button type="button" className="login-btn" data-testid="plan-connect-lender" onClick={onConnectLender}>
              Connect my lender
            </button>
          ) : null}
        </PlanRow>

        <PlanRow
          title="Homeowner"
          price="$15.99/mo"
          active={source === "own"}
          detail="Pay for Toft yourself if no agent or lender is covering you."
        >
          {source === "none" || source === "grace" ? (
            <button type="button" className="login-btn" data-testid="plan-choose-homeowner" onClick={() => void choosePlan()}>
              Choose this plan
            </button>
          ) : null}
          {source === "own" ? (
            <button type="button" className="login-btn" data-testid="plan-manage-billing" onClick={() => void manageBilling()}>
              Manage billing
            </button>
          ) : null}
        </PlanRow>
        {billingError ? <p style={{ padding: "0 16px 12px", fontSize: 12, color: "#854F0B" }}>{billingError}</p> : null}
      </div>

      {formOpen ? (
        <RequestAgentForm
          bundle={bundle}
          onClose={() => setFormOpen(false)}
          onSent={async () => {
            setFormOpen(false);
            await reload();
            await onReload();
          }}
        />
      ) : null}
    </div>
  );
}

function PlanRow({
  title,
  price,
  detail,
  active,
  children,
}: {
  title: string;
  price: string;
  detail: string;
  active: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div style={{ padding: "12px 16px", borderTop: ".5px solid rgba(0,0,0,.08)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: "#22303E" }}>{title}</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {active ? (
            <span data-testid="your-plan-pill" style={{ fontSize: 10, fontWeight: 700, background: "#EAF3DE", color: "#3B6D11", padding: "2px 7px", borderRadius: 20 }}>
              Your plan
            </span>
          ) : null}
          <span style={{ fontSize: 12, fontWeight: 600, color: "#22303E" }}>{price}</span>
        </div>
      </div>
      <div style={{ fontSize: 12, color: "#8C8478", marginTop: 4, lineHeight: 1.45 }}>{detail}</div>
      {children ? <div style={{ marginTop: 10 }}>{children}</div> : null}
    </div>
  );
}

export function coverageBadgeFromBundle(bundle: HomeownerBundle, coverage?: CoverageSnapshot | null): string {
  if (coverage?.badge) return coverage.badge;
  if (bundle.agentConnected) return "Covered by agent · Free";
  if (bundle.lenderConnected) return "Covered by lender · Free";
  return "No plan yet";
}
