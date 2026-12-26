import { createId } from "@/lib/ids";
import { AA_STEPS, setupLabelsForAdminRole, toSafeCsv } from "@/lib/admin-setup";
import type { Home, Profile } from "@/lib/types";

export const ADMIN_SCHEMA_VERSION = 6;
const STORE_KEY = "toft.portal.extras.v1";

export type AdminRole = "homeowner" | "agent" | "lender";
export type AdminCustomerStatus =
  | "Active"
  | "Covered"
  | "Setting Up"
  | "Trial"
  | "Past Due"
  | "Suspended"
  | "Cancelled";

export type AdminSetupStep = {
  label: string;
  done: boolean;
};

export type AdminAuditEntry = {
  at: string;
  actor: string;
  action: string;
};

export type AdminCustomer = {
  id: string;
  accountId: string;
  name: string;
  email: string;
  phone: string;
  role: AdminRole;
  plan: string;
  status: AdminCustomerStatus;
  propertiesOrClients: number;
  referrer: string;
  joined: string;
  lastActive: string;
  trialEnds?: string | null;
  trialDaysLeft?: number | null;
  address?: string;
  homeValue?: number;
  rate?: number;
  balance?: number;
  connectedAgent?: string;
  connectedLender?: string;
  coveredBy?: string;
  stripeCustomerId?: string;
  brokerage?: string;
  licenseNumber?: string;
  company?: string;
  nmls?: string;
  clientsConnected?: number;
  passwordSet: boolean;
  twoFactorEnabled: boolean;
  signedInDevices: number;
  setupSteps: AdminSetupStep[];
  stalledDays?: number | null;
  deletedAt?: string | null;
  source?: "seed" | "supabase";
  audit: AdminAuditEntry[];
};

export type AdminTicket = {
  id: string;
  ticketId: string;
  customerId: string;
  customerName: string;
  customerRole: AdminRole;
  subject: string;
  status: "Open" | "In Progress" | "Resolved";
  priority: "High" | "Normal" | "Low";
  assignedTo: string;
  created: string;
  lastReply: string;
  messages: { from: "customer" | "admin"; body: string; at: string; author: string }[];
  notes: string;
};

export type AdminSalesRep = {
  id: string;
  name: string;
  email: string;
  added: string;
  homeowners: number;
  agents: number;
  lenders: number;
  total: number;
  totalReferrals: number;
  mrr: string;
};

export type AdminInvoice = {
  id: string;
  date: string;
  customer: string;
  email?: string;
  customerId?: string;
  type: "Homeowner" | "Agent" | "Lender";
  plan: string;
  amount: string;
  amountCents?: number;
  amountRefundedCents?: number;
  status: "Paid" | "Failed" | "Refunded" | "Credited" | "Retrying";
  stripeId: string;
  card?: string;
  cardBrand?: string;
  cardLast4?: string;
  createdAt?: string;
  failureReason?: string;
  hostedInvoiceUrl?: string;
  chargeId?: string;
  paymentIntentId?: string;
  history?: { at: string; actor: string; action: string }[];
};

export type AdminActivity = {
  id: string;
  at: string;
  user: string;
  action: string;
  details: string;
  actor: string;
  category: string;
};

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: "Super Admin" | "CS Rep";
  status: "Active" | "Revoked";
  lastLogin: string;
  created: string;
};

export type AdminSettings = {
  trialDays: number;
  graceDays: number;
  coverageGraceDays: number;
  autoApproveDays: number;
  adminEmail: string;
  twoFactorEnabled: boolean;
};

export type AdminNotification = {
  id: string;
  title: string;
  detail: string;
  at: string;
};

export type AdminState = {
  schemaVersion: number;
  customers: AdminCustomer[];
  tickets: AdminTicket[];
  salesReps: AdminSalesRep[];
  invoices: AdminInvoice[];
  activity: AdminActivity[];
  users: AdminUser[];
  settings: AdminSettings;
  notifications: AdminNotification[];
};

type StoreShape = {
  agent?: unknown;
  lender?: unknown;
  admin?: AdminState | Record<string, unknown>;
};

export const REFERRER_OPTIONS = ["Jake Mills", "Sarah Moore", "Chris Davis", "Unattributed"] as const;

export const PLAN_OPTIONS: Record<AdminRole, string[]> = {
  homeowner: ["Covered (agent)", "Homeowner Basic $15.99", "Trial", "Paused", "Cancelled"],
  agent: ["Agent Essentials $79", "Agent Pro $149", "Agent Elite $299", "Agent Brokerage Custom", "Trial", "Paused", "Cancelled"],
  lender: ["Lender T1 $30", "Lender T2 $40", "Lender T3 $50", "Trial", "Paused", "Cancelled"],
};

export const HOMEOWNER_SETUP_STEPS = AA_STEPS.Homeowner;
export const AGENT_SETUP_STEPS = AA_STEPS.Agent;
export const LENDER_SETUP_STEPS = AA_STEPS.Lender;
export const PARTNER_SETUP_STEPS = AA_STEPS.Agent;

export function setupLabelsForRole(role: AdminRole): readonly string[] {
  return setupLabelsForAdminRole(role);
}

export function defaultSetupSteps(role: AdminRole, doneCount = 0): AdminSetupStep[] {
  return setupLabelsForRole(role).map((label, index) => ({ label, done: index < doneCount }));
}

export function completedSetupCount(customer: AdminCustomer): number {
  return customer.setupSteps.filter((step) => step.done).length;
}

export function roleLabel(role: AdminRole): string {
  if (role === "agent") return "Agent";
  if (role === "lender") return "Lender";
  return "Homeowner";
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

function nowLabel() {
  return new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function readStore(): StoreShape {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as StoreShape) : {};
  } catch {
    return {};
  }
}

function writeStore(next: StoreShape) {
  window.localStorage.setItem(STORE_KEY, JSON.stringify(next));
}

function customer(partial: Omit<AdminCustomer, "setupSteps" | "passwordSet" | "twoFactorEnabled" | "signedInDevices" | "audit"> & Partial<AdminCustomer>): AdminCustomer {
  const setupDone = partial.status === "Setting Up" ? 1 : 5;
  return {
    passwordSet: partial.status !== "Setting Up",
    twoFactorEnabled: partial.status === "Active" || partial.status === "Covered",
    signedInDevices: partial.status === "Setting Up" ? 0 : 2,
    setupSteps: defaultSetupSteps(partial.role, setupDone),
    stalledDays: null,
    source: "seed",
    audit: [{ at: partial.joined, actor: "System", action: "Account created" }],
    ...partial,
  };
}

export function seedAdmin(): AdminState {
  return {
    schemaVersion: ADMIN_SCHEMA_VERSION,
    customers: [
      customer({
        id: "ec",
        accountId: "HW-HO-00518",
        name: "Emily Carter",
        email: "emily@example.com",
        phone: "(801) 555-0167",
        role: "homeowner",
        plan: "Covered (agent)",
        status: "Setting Up",
        propertiesOrClients: 0,
        referrer: "Unattributed",
        joined: "4 days ago",
        lastActive: "Never",
        connectedAgent: "Rylar Masco",
        connectedLender: "None",
        passwordSet: false,
        twoFactorEnabled: false,
        signedInDevices: 0,
        setupSteps: defaultSetupSteps("homeowner", 1),
        stalledDays: 4,
        audit: [{ at: "4 days ago", actor: "System", action: "Account created" }],
      }),
      customer({
        id: "mr2",
        accountId: "HW-AGT-5230",
        name: "Marcus Reed",
        email: "marcus@example.com",
        phone: "(801) 555-0193",
        role: "agent",
        plan: "Agent Essentials",
        status: "Setting Up",
        propertiesOrClients: 0,
        referrer: "Jake Mills",
        joined: "2 days ago",
        lastActive: "Yesterday",
        brokerage: "Reed Realty",
        passwordSet: true,
        twoFactorEnabled: false,
        signedInDevices: 1,
        setupSteps: defaultSetupSteps("agent", 3),
        stalledDays: 1,
        audit: [{ at: "2 days ago", actor: "System", action: "Account created" }],
      }),
      customer({
        id: "pn",
        accountId: "HW-LND-9021",
        name: "Priya Nair",
        email: "priya@example.com",
        phone: "(801) 555-0129",
        role: "lender",
        plan: "Lender T1",
        status: "Setting Up",
        propertiesOrClients: 0,
        referrer: "Unattributed",
        joined: "Today",
        lastActive: "Today",
        company: "Nair Lending",
        passwordSet: false,
        twoFactorEnabled: false,
        signedInDevices: 0,
        setupSteps: defaultSetupSteps("lender", 2),
        stalledDays: 0,
        audit: [{ at: "Today", actor: "System", action: "Account created" }],
      }),
      customer({
        id: "sc",
        accountId: "HW-HO-00142",
        name: "Sarah Chen",
        email: "sarah@email.com",
        phone: "(801) 555-0141",
        role: "homeowner",
        plan: "Covered (agent)",
        status: "Covered",
        propertiesOrClients: 1,
        referrer: "Jake Mills",
        joined: "Mar 14, 2019",
        lastActive: "Today, 9:41 AM",
        address: "123 Maple St, SLC UT",
        homeValue: 487200,
        rate: 4.875,
        balance: 300000,
        connectedAgent: "Rylar Masco",
        connectedLender: "Rachel Barnes",
        coveredBy: "Rylar Masco (Agent)",
        stripeCustomerId: "cus_abc123...",
        passwordSet: true,
        twoFactorEnabled: true,
        signedInDevices: 2,
        setupSteps: defaultSetupSteps("homeowner", 5),
        audit: [
          { at: "Today 8:12 AM", actor: "Alex Rivera", action: "Trial extended +14 days" },
          { at: "Mar 14, 2019", actor: "System", action: "Account created" },
        ],
      }),
      customer({
        id: "mr",
        accountId: "HW-HO-00289",
        name: "Mike Rodriguez",
        email: "mike.r@email.com",
        phone: "(801) 555-0172",
        role: "homeowner",
        plan: "Homeowner Basic $15.99",
        status: "Trial",
        propertiesOrClients: 1,
        referrer: "Sarah Moore",
        joined: "May 12, 2025",
        lastActive: "3 days ago",
        trialEnds: "in 9 days",
        trialDaysLeft: 9,
        address: "456 Oak Avenue, Park City UT",
        homeValue: 632000,
        rate: 6.25,
        balance: 387000,
        connectedAgent: "Rylar Masco",
        connectedLender: "Rachel Barnes",
        stripeCustomerId: "cus_mike289",
        passwordSet: true,
        twoFactorEnabled: false,
        signedInDevices: 1,
      }),
      customer({
        id: "jl",
        accountId: "HW-HO-00341",
        name: "Jennifer Liu",
        email: "jliu@email.com",
        phone: "(801) 555-0211",
        role: "homeowner",
        plan: "Homeowner Basic $15.99",
        status: "Active",
        propertiesOrClients: 1,
        referrer: "Unattributed",
        joined: "Jan 8, 2024",
        lastActive: "Yesterday",
        address: "789 Pine Road, Draper UT",
        homeValue: 512000,
        rate: 5.5,
        balance: 350000,
        connectedAgent: "Rylar Masco",
        connectedLender: "None",
        stripeCustomerId: "cus_jl341",
        passwordSet: true,
        twoFactorEnabled: true,
        signedInDevices: 2,
      }),
      customer({
        id: "dk",
        accountId: "HW-HO-00412",
        name: "David Kim",
        email: "dkim@email.com",
        phone: "(801) 555-0188",
        role: "homeowner",
        plan: "Homeowner Basic $15.99",
        status: "Past Due",
        propertiesOrClients: 1,
        referrer: "Unattributed",
        joined: "Aug 3, 2023",
        lastActive: "32 days ago",
        address: "321 Cedar Lane, Murray UT",
        homeValue: 398000,
        rate: 7.125,
        balance: 300000,
        connectedAgent: "None",
        connectedLender: "None",
        stripeCustomerId: "cus_dk412",
        passwordSet: true,
        twoFactorEnabled: false,
        signedInDevices: 1,
      }),
      customer({
        id: "rm",
        accountId: "HW-AGT-4821",
        name: "Rylar Masco",
        email: "rylar@mascorealty.com",
        phone: "(435) 340-1453",
        role: "agent",
        plan: "Agent Pro $149",
        status: "Active",
        propertiesOrClients: 15,
        referrer: "Jake Mills",
        joined: "Feb 2, 2019",
        lastActive: "Today, 9:35 AM",
        connectedAgent: "None",
        connectedLender: "Rachel Barnes",
        stripeCustomerId: "cus_rm4821",
        brokerage: "Masco Realty | Utah Key Real Estate",
        licenseNumber: "UT-5482190",
        clientsConnected: 15,
        passwordSet: true,
        twoFactorEnabled: true,
        signedInDevices: 3,
      }),
      customer({
        id: "lp",
        accountId: "HW-AGT-5103",
        name: "Lisa Park",
        email: "lisa@parkrealty.com",
        phone: "(801) 555-0401",
        role: "agent",
        plan: "Agent Essentials $79",
        status: "Trial",
        propertiesOrClients: 8,
        referrer: "Sarah Moore",
        joined: "May 18, 2025",
        lastActive: "2 days ago",
        trialEnds: "in 5 days",
        trialDaysLeft: 5,
        stripeCustomerId: "cus_lp5103",
        brokerage: "Park Realty",
        licenseNumber: "UT-6612044",
        clientsConnected: 8,
        passwordSet: true,
        twoFactorEnabled: false,
        signedInDevices: 1,
      }),
      customer({
        id: "rb",
        accountId: "HW-LND-7392",
        name: "Rachel Barnes",
        email: "rachel@firstnational.com",
        phone: "(801) 555-0294",
        role: "lender",
        plan: "Lender T1 $30",
        status: "Active",
        propertiesOrClients: 15,
        referrer: "Unattributed",
        joined: "Mar 14, 2019",
        lastActive: "Today, 8:50 AM",
        stripeCustomerId: "cus_rb7392",
        company: "First National Bank",
        nmls: "204817",
        clientsConnected: 15,
        passwordSet: true,
        twoFactorEnabled: true,
        signedInDevices: 2,
      }),
      customer({
        id: "tw",
        accountId: "HW-LND-8814",
        name: "Tom Wilson",
        email: "tom@wilsonlending.com",
        phone: "(801) 555-0412",
        role: "lender",
        plan: "Cancelled",
        status: "Cancelled",
        propertiesOrClients: 4,
        referrer: "Jake Mills",
        joined: "Oct 9, 2024",
        lastActive: "45 days ago",
        stripeCustomerId: "cus_tw8814",
        company: "Wilson Lending",
        nmls: "198334",
        clientsConnected: 4,
        passwordSet: true,
        twoFactorEnabled: false,
        signedInDevices: 0,
        audit: [
          { at: "May 26", actor: "Tom Wilson", action: "Subscription cancelled" },
          { at: "Oct 9, 2024", actor: "System", action: "Account created" },
        ],
      }),
    ],
    tickets: [
      {
        id: "t289",
        ticketId: "TKT-0289",
        customerId: "sc",
        customerName: "Sarah Chen",
        customerRole: "homeowner",
        subject: "Can't see my agent's profile",
        status: "Open",
        priority: "High",
        assignedTo: "Unassigned",
        created: "2h ago",
        lastReply: "1h ago",
        notes: "",
        messages: [
          { from: "customer", body: "Hi, I linked my real estate agent Rylar Masco but I can't see his profile card on my home screen. It just shows a placeholder. Can you help?", at: "2h ago", author: "Sarah Chen" },
          { from: "admin", body: "Hi Sarah! Thanks for reaching out. Can you try logging out and back in? If that doesn't work, try going to Profile → scroll to Real Estate Agent → disconnect and reconnect using Rylar's agent code. Let me know how it goes!", at: "1h ago", author: "Alex Rivera" },
        ],
      },
      {
        id: "t288",
        ticketId: "TKT-0288",
        customerId: "rm",
        customerName: "Rylar Masco",
        customerRole: "agent",
        subject: "Billing question — double charged",
        status: "Open",
        priority: "High",
        assignedTo: "Alex Rivera",
        created: "3h ago",
        lastReply: "1h ago",
        notes: "",
        messages: [{ from: "customer", body: "I was charged twice this month.", at: "3h ago", author: "Rylar Masco" }],
      },
      {
        id: "t287",
        ticketId: "TKT-0287",
        customerId: "jl",
        customerName: "Jennifer Liu",
        customerRole: "homeowner",
        subject: "App crashing on maintenance tab",
        status: "In Progress",
        priority: "Normal",
        assignedTo: "Casey Thompson",
        created: "1d ago",
        lastReply: "4h ago",
        notes: "Reproduced on iOS 18.",
        messages: [{ from: "customer", body: "The maintenance tab crashes when I open a system.", at: "1d ago", author: "Jennifer Liu" }],
      },
      {
        id: "t286",
        ticketId: "TKT-0286",
        customerId: "rb",
        customerName: "Rachel Barnes",
        customerRole: "lender",
        subject: "How do I export my client list?",
        status: "In Progress",
        priority: "Normal",
        assignedTo: "Casey Thompson",
        created: "2d ago",
        lastReply: "1d ago",
        notes: "",
        messages: [{ from: "customer", body: "Where is CSV export?", at: "2d ago", author: "Rachel Barnes" }],
      },
      {
        id: "t285",
        ticketId: "TKT-0285",
        customerId: "mr",
        customerName: "Mike Rodriguez",
        customerRole: "homeowner",
        subject: "Wrong home value showing",
        status: "Resolved",
        priority: "Low",
        assignedTo: "Alex Rivera",
        created: "3d ago",
        lastReply: "2d ago",
        notes: "",
        messages: [{ from: "customer", body: "Value looks too low.", at: "3d ago", author: "Mike Rodriguez" }],
      },
    ],
    salesReps: [
      { id: "rep-jm", name: "Jake Mills", email: "jake@salesteam.com", added: "Jan 2024", homeowners: 12, agents: 4, lenders: 2, total: 18, totalReferrals: 47, mrr: "$1,240/mo" },
      { id: "rep-sm", name: "Sarah Moore", email: "sarah@salesteam.com", added: "Mar 2024", homeowners: 8, agents: 3, lenders: 1, total: 12, totalReferrals: 31, mrr: "$826/mo" },
      { id: "rep-cd", name: "Chris Davis", email: "chris@salesteam.com", added: "May 2024", homeowners: 5, agents: 1, lenders: 0, total: 6, totalReferrals: 12, mrr: "$299/mo" },
      { id: "rep-un", name: "Unattributed", email: "—", added: "—", homeowners: 687, agents: 90, lenders: 34, total: 811, totalReferrals: 811, mrr: "$2,455/mo" },
    ],
    invoices: [
      { id: "inv-1", date: "May 28", customer: "Rylar Masco", email: "rylar@mascorealty.com", customerId: "rm", type: "Agent", plan: "Agent Pro", amount: "$149.00", amountCents: 14900, amountRefundedCents: 0, status: "Paid", stripeId: "in_1AbcPro149", card: "Visa ···· 4242", cardBrand: "Visa", cardLast4: "4242", createdAt: "2026-05-28T12:00:00.000Z", history: [{ at: "May 28", actor: "Stripe", action: "Invoice paid" }] },
      { id: "inv-2", date: "May 28", customer: "Rachel Barnes", email: "rachel@firstnational.com", customerId: "rb", type: "Lender", plan: "Lender T1", amount: "$30.00", amountCents: 3000, amountRefundedCents: 0, status: "Paid", stripeId: "in_1BcdT1", card: "Visa ···· 1881", cardBrand: "Visa", cardLast4: "1881", createdAt: "2026-05-28T11:00:00.000Z" },
      { id: "inv-3", date: "May 27", customer: "David Kim", email: "david.kim@email.com", customerId: "dk", type: "Homeowner", plan: "HO Basic", amount: "$15.99", amountCents: 1599, amountRefundedCents: 0, status: "Failed", stripeId: "in_1DefHo1599", card: "Mastercard ···· 4444", cardBrand: "Mastercard", cardLast4: "4444", createdAt: "2026-05-27T15:00:00.000Z", failureReason: "Your card was declined." },
      { id: "inv-4", date: "May 26", customer: "Lisa Park", email: "lisa@parkrealty.com", customerId: "lp", type: "Agent", plan: "Agent Essentials", amount: "$79.00", amountCents: 7900, amountRefundedCents: 0, status: "Paid", stripeId: "in_1EfgEss79", card: "Visa ···· 1111", cardBrand: "Visa", cardLast4: "1111", createdAt: "2026-05-26T10:00:00.000Z" },
      { id: "inv-5", date: "May 25", customer: "Tom Wilson", email: "tom.wilson@email.com", customerId: "tw", type: "Lender", plan: "Lender T1", amount: "$30.00", amountCents: 3000, amountRefundedCents: 3000, status: "Refunded", stripeId: "in_1GhiT1", card: "Visa ···· 4242", cardBrand: "Visa", cardLast4: "4242", createdAt: "2026-05-25T09:00:00.000Z" },
      { id: "inv-6", date: "May 24", customer: "Jennifer Liu", email: "jliu@email.com", customerId: "jl", type: "Homeowner", plan: "HO Basic", amount: "$15.99", amountCents: 1599, amountRefundedCents: 0, status: "Paid", stripeId: "in_1JliHoA", card: "Visa ···· 4242", cardBrand: "Visa", cardLast4: "4242", createdAt: "2026-05-24T12:00:00.000Z" },
      { id: "inv-7", date: "May 25", customer: "Jennifer Liu", email: "jliu@email.com", customerId: "jl", type: "Homeowner", plan: "HO Basic", amount: "$15.99", amountCents: 1599, amountRefundedCents: 0, status: "Paid", stripeId: "in_1JliHoB", card: "Visa ···· 4242", cardBrand: "Visa", cardLast4: "4242", createdAt: "2026-05-25T12:00:00.000Z" },
      { id: "inv-8", date: "May 23", customer: "Priya Shah", email: "priya@shahhomes.com", customerId: "ps", type: "Agent", plan: "Agent Elite", amount: "$299.00", amountCents: 29900, amountRefundedCents: 0, status: "Paid", stripeId: "in_1Elite299", card: "Amex ···· 0005", cardBrand: "Amex", cardLast4: "0005", createdAt: "2026-05-23T12:00:00.000Z" },
      { id: "inv-9", date: "May 22", customer: "Marcus Hale", email: "marcus@halelending.com", customerId: "mh", type: "Lender", plan: "Lender T2", amount: "$40.00", amountCents: 4000, amountRefundedCents: 0, status: "Paid", stripeId: "in_1T2Forty", card: "Visa ···· 2222", cardBrand: "Visa", cardLast4: "2222", createdAt: "2026-05-22T12:00:00.000Z" },
      { id: "inv-10", date: "May 21", customer: "Elena Ruiz", email: "elena@ruizlending.com", customerId: "er", type: "Lender", plan: "Lender T3", amount: "$50.00", amountCents: 5000, amountRefundedCents: 0, status: "Failed", stripeId: "in_1T3Fifty", card: "Visa ···· 9995", cardBrand: "Visa", cardLast4: "9995", createdAt: "2026-05-21T12:00:00.000Z", failureReason: "Insufficient funds." },
    ],
    activity: [
      { id: "act-1", at: "Today 9:41 AM", user: "Sarah Chen", action: "Login", details: "Homeowner app login", actor: "Sarah Chen", category: "Logins" },
      { id: "act-2", at: "Today 9:35 AM", user: "Rylar Masco", action: "Client linked", details: "HW-HO-00142 connected to agent", actor: "Rylar Masco", category: "Account Changes" },
      { id: "act-3", at: "Today 8:12 AM", user: "David Kim", action: "Subscription change", details: "Basic → Trial extended +14 days", actor: "Alex Rivera (Admin)", category: "Admin Actions" },
      { id: "act-4", at: "Yesterday", user: "Rachel Barnes", action: "Inquiry", details: "Refinance inquiry submitted", actor: "Rachel Barnes", category: "Support" },
      { id: "act-5", at: "Yesterday", user: "TKT-0287", action: "Support reply", details: "Reply sent to Jennifer Liu", actor: "Casey Thompson (Admin)", category: "Support" },
      { id: "act-6", at: "May 26", user: "Tom Wilson", action: "Cancellation", details: "Lender T1 subscription cancelled", actor: "Tom Wilson", category: "Subscription Changes" },
      { id: "act-7", at: "May 26", user: "Tom Wilson", action: "Refund", details: "$30.00 refund issued", actor: "Alex Rivera (Admin)", category: "Admin Actions" },
    ],
    users: [
      { id: "u-ar", name: "Alex Rivera", email: "alex@toft.com", role: "Super Admin", status: "Active", lastLogin: "Today", created: "Jan 2024" },
      { id: "u-ct", name: "Casey Thompson", email: "casey@toft.com", role: "CS Rep", status: "Active", lastLogin: "Yesterday", created: "Mar 2024" },
      { id: "u-jl", name: "Jordan Lee", email: "jordan@toft.com", role: "CS Rep", status: "Active", lastLogin: "3 days ago", created: "May 2024" },
    ],
    settings: {
      trialDays: 14,
      graceDays: 7,
      coverageGraceDays: 7,
      autoApproveDays: 7,
      adminEmail: "alex@toft.com",
      twoFactorEnabled: true,
    },
    notifications: [
      { id: "n1", title: "Failed payments", detail: "6 payments failed this month and need attention.", at: "Today" },
      { id: "n2", title: "Emily Carter stalled", detail: "HW-HO-00518 has made no setup progress in 4 days.", at: "Today" },
      { id: "n3", title: "Trials ending", detail: "14 trials end in the next 7 days.", at: "Today" },
      { id: "n4", title: "Open support tickets", detail: "12 tickets are still open.", at: "2h ago" },
    ],
  };
}

function isCurrentAdminState(value: unknown): value is AdminState {
  if (!value || typeof value !== "object") return false;
  const state = value as AdminState;
  return state.schemaVersion === ADMIN_SCHEMA_VERSION && Array.isArray(state.customers) && Array.isArray(state.salesReps);
}

export function loadAdminState(): AdminState {
  const store = readStore();
  if (isCurrentAdminState(store.admin)) {
    return {
      ...store.admin,
      settings: {
        ...store.admin.settings,
        coverageGraceDays: store.admin.settings.coverageGraceDays ?? 7,
      },
    };
  }
  const seeded = seedAdmin();
  writeStore({ ...store, admin: seeded });
  return seeded;
}

export function saveAdminState(next: AdminState) {
  writeStore({ ...readStore(), admin: next });
}

export function mutateAdminState(mutator: (state: AdminState) => AdminState) {
  const next = mutator(loadAdminState());
  saveAdminState(next);
  return next;
}

export function appendAdminActivity(entry: Omit<AdminActivity, "id" | "at"> & { at?: string }) {
  return mutateAdminState((state) => ({
    ...state,
    activity: [{ id: createId(), at: entry.at ?? nowLabel(), ...entry }, ...state.activity],
  }));
}

export function mergeLiveCustomers(seeded: AdminCustomer[], live: AdminCustomer[]): AdminCustomer[] {
  const emails = new Set(seeded.map((item) => item.email.toLowerCase()));
  const ids = new Set(seeded.map((item) => item.id));
  const extras = live.filter((item) => !ids.has(item.id) && !emails.has(item.email.toLowerCase()));
  return [...extras, ...seeded];
}

export function mapProfileToCustomer(profile: Profile, home: Home | null, agentName: string | null, lenderName: string | null): AdminCustomer | null {
  if (profile.role === "admin") return null;
  const role: AdminRole = profile.role === "agent" || profile.role === "lender" ? profile.role : "homeowner";
  const prefix = role === "agent" ? "AGT" : role === "lender" ? "LND" : "HO";
  const suffix = profile.id.replace(/-/g, "").slice(-5).toUpperCase() || "00000";
  const setupDone = [
    true,
    Boolean(profile.email),
    true,
    role === "homeowner" ? Boolean(home) : Boolean(profile.company || profile.full_name),
    role === "homeowner" ? Boolean(home?.agent_id || home?.lender_connected) : false,
  ].filter(Boolean).length;
  const status: AdminCustomerStatus = profile.onboarding_completed ? "Active" : "Setting Up";
  const address = home ? [home.address, home.city, home.state].filter(Boolean).join(", ") : undefined;
  return {
    id: profile.id,
    accountId: `HW-${prefix}-${suffix}`,
    name: profile.full_name || profile.email || "New account",
    email: profile.email || "",
    phone: profile.phone || "—",
    role,
    plan: profile.plan || (role === "homeowner" ? "Homeowner Basic" : role === "agent" ? "Agent Essentials" : "Lender T1"),
    status: (profile.status as AdminCustomerStatus) || status,
    propertiesOrClients: home ? 1 : 0,
    referrer: profile.referrer || "Unattributed",
    joined: new Date(profile.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    lastActive: "Unknown",
    address,
    homeValue: home?.estimated_value ?? undefined,
    rate: home?.interest_rate ?? undefined,
    balance: home?.mortgage_balance ?? undefined,
    connectedAgent: agentName ?? "None",
    connectedLender: lenderName ?? (home?.lender_name || "None"),
    brokerage: role === "agent" ? profile.company ?? undefined : undefined,
    licenseNumber: profile.license_number ?? undefined,
    company: role === "lender" ? profile.company ?? undefined : undefined,
    nmls: profile.nmls_number ?? undefined,
    clientsConnected: 0,
    passwordSet: true,
    twoFactorEnabled: Boolean(profile.two_factor_enabled),
    signedInDevices: 1,
    setupSteps: defaultSetupSteps(role, profile.setup_step ?? (status === "Setting Up" ? Math.min(setupDone, 4) : 5)),
    stalledDays: status === "Setting Up" ? 0 : null,
    deletedAt: profile.deleted_at ?? null,
    source: "supabase",
    audit: [{ at: "Just now", actor: "System", action: "Loaded from live account" }],
  };
}

export function downloadFile(filename: string, contents: string, mime = "text/plain") {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function toCsv(rows: Record<string, string | number | null | undefined>[]) {
  return toSafeCsv(rows);
}

export function nextAccountId(role: AdminRole, existing: AdminCustomer[]): string {
  const prefix = role === "agent" ? "AGT" : role === "lender" ? "LND" : "HO";
  const nums = existing
    .filter((item) => item.role === role)
    .map((item) => Number(item.accountId.split("-").pop()))
    .filter((value) => Number.isFinite(value));
  const next = (nums.length ? Math.max(...nums) : 100) + 1;
  return `HW-${prefix}-${String(next).padStart(5, "0")}`;
}

export function nextTicketId(existing: AdminTicket[]): string {
  const nums = existing.map((item) => Number(item.ticketId.replace("TKT-", ""))).filter((value) => Number.isFinite(value));
  const next = (nums.length ? Math.max(...nums) : 289) + 1;
  return `TKT-${String(next).padStart(4, "0")}`;
}
