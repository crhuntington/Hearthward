export type BillingPlanKey =
  | "homeowner_basic"
  | "agent_essentials"
  | "agent_pro"
  | "agent_elite"
  | "agent_brokerage"
  | "lender_t1"
  | "lender_t2"
  | "lender_t3";

export type BillingRole = "homeowner" | "agent" | "lender";

export type BillingPlan = {
  key: BillingPlanKey;
  role: BillingRole;
  label: string;
  shortLabel: string;
  priceLabel: string;
  priceCents: number | null;
  detail: string;
  clientLimit: number | null;
  seats?: number;
  trialDays: number;
  stripePriceEnv: string | null;
  contactSales: boolean;
};

export const BILLING_PLANS: Record<BillingPlanKey, BillingPlan> = {
  homeowner_basic: {
    key: "homeowner_basic",
    role: "homeowner",
    label: "Homeowner Basic",
    shortLabel: "HO Basic",
    priceLabel: "$15.99/mo",
    priceCents: 1599,
    detail: "Free / Covered when their agent or lender is on Toft",
    clientLimit: null,
    trialDays: 0,
    stripePriceEnv: "STRIPE_PRICE_HOMEOWNER_BASIC",
    contactSales: false,
  },
  agent_essentials: {
    key: "agent_essentials",
    role: "agent",
    label: "Agent Essentials",
    shortLabel: "Essentials",
    priceLabel: "$79/mo",
    priceCents: 7900,
    detail: "Up to 75 past clients",
    clientLimit: 75,
    trialDays: 14,
    stripePriceEnv: "STRIPE_PRICE_AGENT_ESSENTIALS",
    contactSales: false,
  },
  agent_pro: {
    key: "agent_pro",
    role: "agent",
    label: "Agent Pro",
    shortLabel: "Pro",
    priceLabel: "$149/mo",
    priceCents: 14900,
    detail: "Up to 250 past clients",
    clientLimit: 250,
    trialDays: 14,
    stripePriceEnv: "STRIPE_PRICE_AGENT_PRO",
    contactSales: false,
  },
  agent_elite: {
    key: "agent_elite",
    role: "agent",
    label: "Agent Elite",
    shortLabel: "Elite",
    priceLabel: "$299/mo",
    priceCents: 29900,
    detail: "Up to 750 past clients · 3 agent seats",
    clientLimit: 750,
    seats: 3,
    trialDays: 14,
    stripePriceEnv: "STRIPE_PRICE_AGENT_ELITE",
    contactSales: false,
  },
  agent_brokerage: {
    key: "agent_brokerage",
    role: "agent",
    label: "Agent Brokerage",
    shortLabel: "Brokerage",
    priceLabel: "Custom",
    priceCents: null,
    detail: "750+ past clients",
    clientLimit: null,
    trialDays: 0,
    stripePriceEnv: null,
    contactSales: true,
  },
  lender_t1: {
    key: "lender_t1",
    role: "lender",
    label: "Lender Tier 1",
    shortLabel: "Tier 1",
    priceLabel: "$30/mo",
    priceCents: 3000,
    detail: "0 to 200 borrowers",
    clientLimit: 200,
    trialDays: 14,
    stripePriceEnv: "STRIPE_PRICE_LENDER_T1",
    contactSales: false,
  },
  lender_t2: {
    key: "lender_t2",
    role: "lender",
    label: "Lender Tier 2",
    shortLabel: "Tier 2",
    priceLabel: "$40/mo",
    priceCents: 4000,
    detail: "200 to 500 borrowers",
    clientLimit: 500,
    trialDays: 14,
    stripePriceEnv: "STRIPE_PRICE_LENDER_T2",
    contactSales: false,
  },
  lender_t3: {
    key: "lender_t3",
    role: "lender",
    label: "Lender Tier 3",
    shortLabel: "Tier 3",
    priceLabel: "$50/mo",
    priceCents: 5000,
    detail: "500+ borrowers",
    clientLimit: null,
    trialDays: 14,
    stripePriceEnv: "STRIPE_PRICE_LENDER_T3",
    contactSales: false,
  },
};

export const AGENT_PLAN_KEYS: BillingPlanKey[] = ["agent_essentials", "agent_pro", "agent_elite", "agent_brokerage"];
export const LENDER_PLAN_KEYS: BillingPlanKey[] = ["lender_t1", "lender_t2", "lender_t3"];

export const PLAN_PRICING_ROWS: Array<[string, string]> = [
  ["Homeowner Basic", "$15.99/mo"],
  ["Agent Essentials", "$79/mo"],
  ["Agent Pro", "$149/mo"],
  ["Agent Elite", "$299/mo"],
  ["Agent Brokerage", "Custom"],
  ["Lender Tier 1", "$30/mo"],
  ["Lender Tier 2", "$40/mo"],
  ["Lender Tier 3", "$50/mo"],
];

export function isBillingPlanKey(value: unknown): value is BillingPlanKey {
  return typeof value === "string" && value in BILLING_PLANS;
}

export function planForRole(role: BillingRole, key: BillingPlanKey): BillingPlan | null {
  const plan = BILLING_PLANS[key];
  if (!plan || plan.role !== role) return null;
  return plan;
}

export function displayPlanName(plan: BillingPlan): string {
  if (plan.priceCents == null) return `${plan.label} Custom`;
  return `${plan.label} ${plan.priceLabel.replace("/mo", "")}`;
}

export function formatUsdFromCents(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function agentPlanFromStored(value: string | null | undefined): BillingPlanKey {
  const text = (value || "").toLowerCase();
  if (text.includes("brokerage") || text.includes("team") || text.includes("custom")) return "agent_brokerage";
  if (text.includes("elite")) return "agent_elite";
  if (text.includes("pro") || text.includes("growth") || text.includes("professional")) return "agent_pro";
  return "agent_essentials";
}

export function lenderPlanFromStored(value: string | null | undefined): BillingPlanKey {
  const text = (value || "").toLowerCase();
  if (text.includes("t3") || text.includes("tier 3") || text.includes("team") || text.includes("500+")) return "lender_t3";
  if (text.includes("t2") || text.includes("tier 2") || text.includes("growth")) return "lender_t2";
  return "lender_t1";
}

export function billingQuerySuffix(search: string | null | undefined): string {
  if (!search) return "";
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const billing = params.get("billing");
  if (billing === "success" || billing === "cancel") return `?billing=${billing}`;
  return "";
}
