import Stripe from "stripe";
import { BILLING_PLANS, isBillingPlanKey, type BillingPlan, type BillingPlanKey } from "@/lib/billing-plans";

export const SANDBOX_GUARD_ERROR =
  "Stripe sandbox mode is enforced. Live keys (sk_live_ or pk_live_) are not allowed.";

export class StripeSandboxError extends Error {
  status: 400 | 503;
  constructor(message: string, status: 400 | 503 = 400) {
    super(message);
    this.name = "StripeSandboxError";
    this.status = status;
  }
}

export type StripePlanConfig = BillingPlan & {
  priceId: string | null;
};

function readEnv(name: string): string {
  return (process.env[name] || "").trim();
}

export function detectLiveStripeKey(): boolean {
  const secret = readEnv("STRIPE_SECRET_KEY");
  const publishable = readEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
  return secret.startsWith("sk_live_") || publishable.startsWith("pk_live_");
}

export function stripeSandboxStatus(): {
  configured: boolean;
  sandbox: boolean;
  liveKeyDetected: boolean;
  error: string | null;
} {
  const secret = readEnv("STRIPE_SECRET_KEY");
  const publishable = readEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
  const liveKeyDetected = detectLiveStripeKey();
  if (liveKeyDetected) {
    return { configured: false, sandbox: true, liveKeyDetected: true, error: SANDBOX_GUARD_ERROR };
  }
  const secretOk = secret.startsWith("sk_test_");
  const publishableOk = !publishable || publishable.startsWith("pk_test_");
  if (!secretOk || !publishableOk) {
    return {
      configured: false,
      sandbox: true,
      liveKeyDetected: false,
      error: "Stripe sandbox is not configured. Set test keys that start with sk_test_ and pk_test_.",
    };
  }
  return { configured: true, sandbox: true, liveKeyDetected: false, error: null };
}

export function assertStripeSandbox(): void {
  const status = stripeSandboxStatus();
  if (status.liveKeyDetected) {
    throw new StripeSandboxError(SANDBOX_GUARD_ERROR, 400);
  }
  if (!status.configured) {
    throw new StripeSandboxError(status.error || "Stripe sandbox is not configured.", 503);
  }
}

export function getStripeSecretKey(): string {
  assertStripeSandbox();
  return readEnv("STRIPE_SECRET_KEY");
}

let cached: Stripe | null = null;
let cachedKey: string | null = null;

export function getStripe(): Stripe {
  const key = getStripeSecretKey();
  if (!cached || cachedKey !== key) {
    cached = new Stripe(key);
    cachedKey = key;
  }
  return cached;
}

export function getWebhookSecret(): string {
  const secret = readEnv("STRIPE_WEBHOOK_SECRET");
  if (!secret.startsWith("whsec_")) {
    throw new StripeSandboxError("STRIPE_WEBHOOK_SECRET is missing or invalid.", 503);
  }
  return secret;
}

export function resolvePlan(planKey: unknown): StripePlanConfig | null {
  if (!isBillingPlanKey(planKey)) return null;
  const plan = BILLING_PLANS[planKey];
  const priceId = plan.stripePriceEnv ? readEnv(plan.stripePriceEnv) || null : null;
  return { ...plan, priceId };
}

export function requireCheckoutPlan(planKey: unknown): StripePlanConfig {
  const plan = resolvePlan(planKey);
  if (!plan) throw new StripeSandboxError("Choose a valid plan.", 400);
  if (plan.contactSales || !plan.stripePriceEnv) {
    throw new StripeSandboxError("Brokerage plans are set up with sales. Use Contact sales.", 400);
  }
  if (!plan.priceId) {
    throw new StripeSandboxError(`Stripe price is not configured for ${plan.label}.`, 503);
  }
  return plan;
}

export function planKeyFromPriceId(priceId: string | null | undefined): BillingPlanKey | null {
  if (!priceId) return null;
  for (const plan of Object.values(BILLING_PLANS)) {
    if (!plan.stripePriceEnv) continue;
    if (readEnv(plan.stripePriceEnv) === priceId) return plan.key;
  }
  return null;
}

export function stripeErrorResponse(error: unknown): { message: string; status: number } {
  if (error instanceof StripeSandboxError) {
    return { message: error.message, status: error.status };
  }
  return { message: "Unable to complete the billing request.", status: 500 };
}
