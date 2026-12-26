import type { SupabaseClient } from "@supabase/supabase-js";
import { BILLING_PLANS, agentPlanFromStored, lenderPlanFromStored } from "@/lib/billing-plans";
import {
  DEFAULT_COVERAGE_GRACE_DAYS,
  buildCoverageSnapshot,
  isPaidPlanStatus,
  type CoverageSnapshot,
} from "@/lib/coverage";
import { getStripe, stripeSandboxStatus } from "@/lib/stripe-server";
import { isTestMode } from "@/lib/test-mode";
import type { Home, Profile } from "@/lib/types";

type BillingRow = {
  user_id: string;
  stripe_subscription_id: string | null;
  plan: string | null;
  status: string | null;
};

function paidFromBilling(row: BillingRow | null | undefined, profile: Profile | null | undefined): boolean {
  if (row && isPaidPlanStatus(row.status)) return true;
  if (profile && isPaidPlanStatus(profile.status) && profile.plan) return true;
  return false;
}

export async function loadCoverageGraceDays(service: SupabaseClient): Promise<number> {
  const { data } = await service.from("app_settings").select("coverage_grace_days").eq("id", "default").maybeSingle();
  const fromApp = Number(data?.coverage_grace_days);
  if (Number.isFinite(fromApp) && fromApp > 0) return Math.floor(fromApp);
  const { data: support } = await service.from("support_settings").select("coverage_grace_days").eq("id", "default").maybeSingle();
  const fromSupport = Number(support?.coverage_grace_days);
  if (Number.isFinite(fromSupport) && fromSupport > 0) return Math.floor(fromSupport);
  return DEFAULT_COVERAGE_GRACE_DAYS;
}

async function loadBilling(service: SupabaseClient, userId: string): Promise<BillingRow | null> {
  const { data } = await service.from("billing_customers").select("user_id, stripe_subscription_id, plan, status").eq("user_id", userId).maybeSingle();
  return (data as BillingRow | null) ?? null;
}

async function findProfileByCode(service: SupabaseClient, code: string | null | undefined, role: "agent" | "lender"): Promise<Profile | null> {
  const value = (code || "").trim().toUpperCase();
  if (!value) return null;
  const { data } = await service.from("profiles").select("*").eq("role", role).eq("account_code", value).is("deleted_at", null).maybeSingle();
  return (data as Profile | null) ?? null;
}

async function cancelHomeownerSubscription(service: SupabaseClient, userId: string): Promise<void> {
  const billing = await loadBilling(service, userId);
  if (!billing?.stripe_subscription_id) return;
  if (!isPaidPlanStatus(billing.status) && billing.status !== "past_due") return;

  const sandbox = stripeSandboxStatus();
  if (sandbox.configured) {
    try {
      const stripe = getStripe();
      await stripe.subscriptions.cancel(billing.stripe_subscription_id);
    } catch {
      // Keep going so coverage can still switch. Never start a new charge here.
    }
  }

  await service
    .from("billing_customers")
    .update({
      status: "canceled",
      cancel_at_period_end: false,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
}

async function queueCoverageNotice(service: SupabaseClient, homeownerId: string, body: string): Promise<void> {
  await service.from("coverage_notifications").insert({
    homeowner_id: homeownerId,
    kind: "coverage_ended",
    body,
    test_mode: isTestMode(),
    sent_at: null,
  });
}

export async function reconcileHomeownerCoverage(
  service: SupabaseClient,
  homeownerId: string,
  homeId?: string | null,
): Promise<CoverageSnapshot> {
  const graceDays = await loadCoverageGraceDays(service);
  const { data: profile } = await service.from("profiles").select("*").eq("id", homeownerId).maybeSingle();
  const typedProfile = (profile as Profile | null) ?? null;

  let homeQuery = service.from("homes").select("*").eq("owner_id", homeownerId);
  if (homeId) homeQuery = homeQuery.eq("id", homeId);
  const { data: homes } = await homeQuery.order("created_at", { ascending: true });
  const home = ((homes ?? []) as Home[])[0] ?? null;

  const agentConnected = Boolean(home?.agent_connected && home.agent_id);
  let agent: Profile | null = null;
  if (agentConnected && home?.agent_id) {
    const { data } = await service.from("profiles").select("*").eq("id", home.agent_id).maybeSingle();
    agent = (data as Profile | null) ?? null;
  }
  const agentBilling = agent ? await loadBilling(service, agent.id) : null;
  const agentPaid = Boolean(agent && paidFromBilling(agentBilling, agent));

  const lenderConnected = Boolean(home?.lender_connected);
  const lender = lenderConnected ? await findProfileByCode(service, home?.lender_toft_id, "lender") : null;
  const lenderBilling = lender ? await loadBilling(service, lender.id) : null;
  const lenderPaid = Boolean(lender && paidFromBilling(lenderBilling, lender));

  const ownBilling = await loadBilling(service, homeownerId);
  const ownPlanActive = paidFromBilling(ownBilling, typedProfile);

  const coveredByPartner = (agentConnected && agentPaid) || (lenderConnected && lenderPaid);
  if (coveredByPartner && ownPlanActive) {
    await cancelHomeownerSubscription(service, homeownerId);
  }

  const previouslyCovered = Boolean(
    typedProfile?.coverage_grace_ends_at ||
      home?.coverage_grace_ends_at ||
      ownPlanActive ||
      agentConnected ||
      lenderConnected,
  );

  let graceEndsAt = typedProfile?.coverage_grace_ends_at || home?.coverage_grace_ends_at || null;
  const snapshotNow = buildCoverageSnapshot({
    agentConnected,
    lenderConnected,
    agentName: agent?.full_name ?? null,
    lenderName: lender?.full_name || home?.lender_name || null,
    agentPaid,
    lenderPaid,
    ownPlanActive: coveredByPartner ? false : ownPlanActive,
    graceEndsAt,
    graceDays,
  });

  if (snapshotNow.source === "agent" || snapshotNow.source === "lender" || snapshotNow.source === "own") {
    if (graceEndsAt) {
      await service.from("profiles").update({ coverage_grace_ends_at: null }).eq("id", homeownerId);
      if (home) await service.from("homes").update({ coverage_grace_ends_at: null }).eq("id", home.id);
      graceEndsAt = null;
    }
  } else if (!graceEndsAt && previouslyCovered && !ownPlanActive) {
    const ends = new Date(Date.now() + graceDays * 86_400_000).toISOString();
    graceEndsAt = ends;
    await service.from("profiles").update({ coverage_grace_ends_at: ends }).eq("id", homeownerId);
    if (home) await service.from("homes").update({ coverage_grace_ends_at: ends }).eq("id", home.id);
    await queueCoverageNotice(
      service,
      homeownerId,
      `Coverage ended. Toft stays open for ${graceDays} days. You will not be charged unless you pick the paid plan.`,
    );
  }

  return buildCoverageSnapshot({
    agentConnected,
    lenderConnected,
    agentName: agent?.full_name ?? null,
    lenderName: lender?.full_name || home?.lender_name || null,
    agentPaid,
    lenderPaid,
    ownPlanActive: coveredByPartner ? false : Boolean(ownPlanActive && snapshotNow.source !== "agent" && snapshotNow.source !== "lender"),
    graceEndsAt,
    graceDays,
  });
}

export function agentCapacity(plan: string | null | undefined): number | null {
  const key = agentPlanFromStored(plan);
  return BILLING_PLANS[key].clientLimit;
}

export function lenderCapacity(plan: string | null | undefined): number | null {
  const key = lenderPlanFromStored(plan);
  return BILLING_PLANS[key].clientLimit;
}

export async function agentHasCapacity(service: SupabaseClient, agent: Profile): Promise<boolean> {
  const billing = await loadBilling(service, agent.id);
  if (!paidFromBilling(billing, agent)) return false;
  const limit = agentCapacity(agent.plan);
  if (limit == null) return true;
  const { count } = await service.from("homes").select("id", { count: "exact", head: true }).eq("agent_id", agent.id);
  return (count ?? 0) < limit;
}
