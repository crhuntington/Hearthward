import { createId } from "@/lib/ids";
import type {
  AgentClient,
  Broadcast,
  ClientHealth,
  ConnectionStatus,
  DemoRole,
  Home,
  Inquiry,
  MessageThread,
  Partner,
  Profile,
} from "@/lib/types";

const STORE_KEY = "toft.portal.extras.v1";

export type PartnerRecord = Partner & {
  assignedCount: number;
  status: "Active" | "Draft";
};

export type PartnerTemplate = {
  id: string;
  name: string;
  category: string;
  partners: string[];
  notes: string;
};

export type PendingConnection = {
  id: string;
  name: string;
  address: string;
  daysLeft: number;
};

export type AgentPortalExtras = {
  clients: AgentClient[];
  messages: MessageThread[];
  broadcasts: Broadcast[];
  partners: PartnerRecord[];
  templates: PartnerTemplate[];
  plan: "Starter" | "Growth" | "Team";
  invoices: { id: string; date: string; amount: string; status: string }[];
};

export type LenderPortalExtras = {
  clients: AgentClient[];
  inquiries: Inquiry[];
  messages: MessageThread[];
  broadcasts: Broadcast[];
  pending: PendingConnection[];
  plan: "Starter" | "Growth" | "Team";
  invoices: { id: string; date: string; amount: string; status: string }[];
  marketRate: number;
};

export type AdminCustomer = {
  id: string;
  accountId: string;
  name: string;
  email: string;
  phone: string;
  role: "homeowner" | "agent" | "lender";
  plan: string;
  status: "Active" | "Trial" | "Suspended" | "Covered" | "Past Due" | "Cancelled";
  propertiesOrClients: number;
  referrer: string;
  joined: string;
  lastActive: string;
  trialEnds?: string | null;
  address?: string;
  homeValue?: number;
  rate?: number;
  balance?: number;
  connectedAgent?: string;
  connectedLender?: string;
  audit: { at: string; actor: string; action: string }[];
};

export type AdminTicket = {
  id: string;
  ticketId: string;
  customerId: string;
  customerName: string;
  customerRole: "homeowner" | "agent" | "lender";
  subject: string;
  status: "Open" | "In progress" | "Resolved";
  priority: "Urgent" | "Normal";
  assignedTo: string;
  created: string;
  lastReply: string;
  messages: { from: "customer" | "admin"; body: string; at: string; author: string }[];
  notes: string;
};

export type AdminReferral = {
  id: string;
  code: string;
  owner: string;
  kind: "Agent" | "Lender" | "Household";
  conversions: number;
  attributed: number;
  disabled: boolean;
};

export type AdminInvoice = {
  id: string;
  date: string;
  customer: string;
  type: string;
  plan: string;
  amount: string;
  status: "Paid" | "Failed" | "Refunded" | "Credited";
  stripeId: string;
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
  role: "Super Admin" | "Support" | "Billing" | "Read-only";
  status: "Active" | "Revoked";
  lastLogin: string;
  created: string;
};

export type AdminSettings = {
  trialDays: number;
  graceDays: number;
  autoApproveDays: number;
  marketRateOverride: number | null;
  maintenanceMode: boolean;
  supportEmail: string;
  featureFlags: { id: string; label: string; enabled: boolean }[];
};

export type AdminState = {
  customers: AdminCustomer[];
  tickets: AdminTicket[];
  referrals: AdminReferral[];
  invoices: AdminInvoice[];
  activity: AdminActivity[];
  users: AdminUser[];
  settings: AdminSettings;
};

type StoreShape = {
  agent?: AgentPortalExtras;
  lender?: LenderPortalExtras;
  admin?: AdminState;
};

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

function homeSeed(
  id: string,
  ownerId: string,
  address: string,
  city: string,
  value: number,
  balance: number,
  rate: number,
  extras?: Partial<Home>,
): Home {
  return {
    id,
    owner_id: ownerId,
    agent_id: "demo-agent",
    name: address,
    address,
    city,
    state: "UT",
    zip: "84100",
    year_built: 2004,
    sqft: 1892,
    home_type: "Single family",
    created_at: new Date().toISOString(),
    estimated_value: value,
    purchase_price: Math.round(value * 0.72),
    mortgage_balance: balance,
    interest_rate: rate,
    monthly_payment: Math.round(balance * 0.006),
    bedrooms: 3,
    bathrooms: 2,
    loan_term_years: extras?.loan_term_years ?? 30,
    lender_name: "First National Bank",
    ...extras,
  };
}

function ownerSeed(id: string, name: string, email: string, phone: string): Profile {
  return {
    id,
    email,
    full_name: name,
    role: "homeowner",
    company: null,
    phone,
    onboarding_completed: true,
    created_at: new Date().toISOString(),
  };
}

function clientSeed(
  id: string,
  name: string,
  email: string,
  phone: string,
  address: string,
  city: string,
  value: number,
  balance: number,
  rate: number,
  health: ClientHealth,
  tags: string[],
  lastActive: string,
  lastActiveDays: number,
  connection: ConnectionStatus,
  loanType: string,
  loanTerm: string,
  contractors: string[],
): AgentClient {
  const owner = ownerSeed(id, name, email, phone);
  return {
    owner,
    home: homeSeed(`home-${id}`, id, address, city, value, balance, rate, {
      loan_term_years: loanTerm.startsWith("15") ? 15 : loanTerm.startsWith("20") ? 20 : 30,
    }),
    health,
    tags,
    lastActive,
    lastActiveDays,
    connection,
    assignedContractors: contractors,
    maintenanceDone: health === "atrisk" ? 2 : health === "attention" ? 5 : 8,
    maintenanceTotal: 12,
    sessions: health === "healthy" ? 14 : health === "attention" ? 4 : 0,
    equityViews: health === "attention" ? 6 : 2,
    loanType,
    loanTerm,
  };
}

export function seedPortalClients(): AgentClient[] {
  return [
    clientSeed("demo-homeowner", "Sarah Chen", "sarah@email.com", "801-555-0148", "123 Maple Street", "Salt Lake City", 487200, 300000, 4.875, "healthy", ["High value", "Active"], "Today", 0, "connected", "Fixed", "30yr", ["Arctic Comfort HVAC"]),
    clientSeed("demo-homeowner-2", "Mike Rodriguez", "mike.r@email.com", "801-555-0172", "456 Oak Avenue", "Park City", 632000, 387000, 6.25, "attention", ["Sell signal"], "3 days ago", 3, "connected", "Fixed", "30yr", ["Summit Roofing Co."]),
    clientSeed("jl", "Jennifer Liu", "jliu@email.com", "801-555-0211", "789 Pine Road", "Draper", 512000, 350000, 5.5, "healthy", ["First-time buyer"], "Yesterday", 1, "connected", "Fixed", "15yr", ["Flow Pro Plumbing"]),
    clientSeed("dk", "David Kim", "dkim@email.com", "801-555-0188", "321 Cedar Lane", "Murray", 398000, 300000, 7.125, "atrisk", ["At-risk", "High rate"], "32 days ago", 32, "inactive", "ARM", "30yr", []),
    clientSeed("al", "Amanda Lee", "alee@email.com", "801-555-0164", "654 Willow Way", "Provo", 445000, 250000, 3.75, "healthy", ["High value", "Low rate"], "2 days ago", 2, "connected", "Fixed", "30yr", ["Green Leaf Landscaping"]),
    clientSeed("tw", "Tom Williams", "twilliams@email.com", "801-555-0191", "98 Birch Ct", "Sandy", 521000, 340000, 6.75, "attention", ["High rate"], "5 days ago", 5, "connected", "Fixed", "30yr", []),
    clientSeed("kp", "Karen Park", "kpark@email.com", "801-555-0133", "202 Aspen Dr", "Ogden", 369000, 240000, 5.125, "healthy", ["First-time buyer"], "1 day ago", 1, "pending", "Fixed", "15yr", []),
    clientSeed("rb2", "Ryan Brooks", "rbrooks@email.com", "801-555-0220", "714 Spruce Ave", "Lehi", 598000, 410000, 6.875, "attention", ["High rate", "Sell signal"], "4 days ago", 4, "connected", "ARM", "30yr", []),
    clientSeed("ns", "Nina Scott", "nscott@email.com", "801-555-0244", "331 Elm St", "Orem", 474000, 280000, 4.5, "healthy", ["Low rate"], "Today", 0, "connected", "Fixed", "30yr", ["Arctic Comfort HVAC"]),
    clientSeed("bh", "Brian Hughes", "bhughes@email.com", "801-555-0277", "55 Cottonwood Ln", "Midvale", 411000, 305000, 7.25, "atrisk", ["At-risk", "High rate"], "38 days ago", 38, "inactive", "ARM", "30yr", []),
    clientSeed("lm", "Laura Martinez", "lmartinez@email.com", "801-555-0288", "877 Poplar Blvd", "West Valley City", 557000, 360000, 5.75, "healthy", ["High value"], "2 days ago", 2, "connected", "Fixed", "20yr", []),
    clientSeed("cc", "Chris Collins", "ccollins@email.com", "801-555-0299", "190 Maple Ct", "Taylorsville", 432000, 290000, 6.5, "attention", ["Sell signal"], "6 days ago", 6, "connected", "Fixed", "30yr", []),
    clientSeed("ep", "Emma Patterson", "epatterson@email.com", "801-555-0310", "46 Redwood Dr", "Herriman", 489000, 270000, 3.99, "healthy", ["Low rate", "High value"], "Today", 0, "connected", "Fixed", "30yr", []),
    clientSeed("jw", "Jake Walsh", "jwalsh@email.com", "801-555-0321", "312 Walnut Ave", "Cottonwood Heights", 363000, 280000, 7.0, "atrisk", ["At-risk"], "41 days ago", 41, "inactive", "ARM", "30yr", []),
    clientSeed("so", "Sophia Okafor", "sokafor@email.com", "801-555-0332", "60 Cedar Hills Blvd", "Cedar Hills", 615000, 390000, 5.25, "healthy", ["High value", "Active"], "Yesterday", 1, "connected", "Fixed", "15yr", ["Summit Roofing Co."]),
  ];
}

export function seedAgentMessages(): MessageThread[] {
  return [
    {
      id: "msg-sc",
      name: "Sarah Chen",
      initials: "SC",
      preview: "Auto-filled refinance inquiry: 123 Maple St...",
      type: "refinance",
      category: "value",
      unread: true,
      replied: false,
      clientId: "demo-homeowner",
      context: { Address: "123 Maple St, SLC", "Home value": "$487,200", "Current rate": "4.875%", Balance: "$300,000", Equity: "$187,200" },
      messages: [{ from: "them", body: "Hi James — Toft filled this in for me. Value $487,200, balance $300,000, equity $187,200, rate 4.875%. Can we talk refinance options?", at: "Today 9:30 AM" }],
    },
    {
      id: "msg-mr",
      name: "Mike Rodriguez",
      initials: "MR",
      preview: "Viewed home value trends 4x this week...",
      type: "sell",
      category: "value",
      unread: true,
      replied: false,
      clientId: "demo-homeowner-2",
      engagement: "Mike viewed his home value trends 4 times this week and used the equity calculator twice. This pattern often indicates a homeowner considering selling or refinancing.",
      messages: [{ from: "them", body: "I've been watching the value tab. Is this a good time to list?", at: "Today 7:12 AM" }],
    },
    {
      id: "msg-jl",
      name: "Jennifer Liu",
      initials: "JL",
      preview: "Hi James, I need a licensed plumber...",
      type: "contractor",
      category: "maintenance",
      unread: false,
      replied: true,
      clientId: "jl",
      messages: [
        { from: "them", body: "Hi James, I need a licensed plumber for the water heater.", at: "Yesterday 2:44 PM" },
        { from: "me", body: "Try Flow Pro Plumbing — they're on your Partners tab with a Toft discount.", at: "Yesterday 3:10 PM" },
      ],
    },
    {
      id: "msg-dk",
      name: "David Kim",
      initials: "DK",
      preview: "When should I schedule my roof inspection?",
      type: "general",
      category: "maintenance",
      unread: false,
      replied: true,
      clientId: "dk",
      messages: [
        { from: "them", body: "Hi James, when should I schedule my roof inspection?", at: "2d ago" },
        { from: "me", body: "A professional inspection every 2–3 years is a good cadence. Summit Roofing Co. is excellent.", at: "2d ago" },
      ],
    },
    {
      id: "msg-rb",
      name: "Rachel Barnes (Lender)",
      initials: "RB",
      preview: "3 of your clients have rates above 6.5%...",
      type: "refinance",
      category: "value",
      unread: true,
      replied: false,
      lenderAlert: "3 of your clients have interest rates above 6.5%. Current market rate is 6.45%. This may be a good time to discuss refinancing.",
      messages: [{ from: "them", body: "Hi James, just flagging that Mike Rodriguez, David Kim, and Ryan Brooks are all over 6.5%.", at: "Jun 1 3:05 PM" }],
    },
  ];
}

export function seedAgentBroadcasts(): Broadcast[] {
  return [
    { id: "bc-s1", title: "Spring market update", body: "The spring market is showing strong buyer demand...", audience: "All clients", status: "scheduled", created_at: new Date().toISOString(), recipients: 15, channels: ["In-app", "Email"], scheduledFor: "2026-06-01", subject: "Spring market update" },
    { id: "bc-s2", title: "Summer maintenance reminder", body: "Time to service the AC and clean gutters.", audience: "All clients", status: "scheduled", created_at: new Date().toISOString(), recipients: 15, channels: ["In-app"], scheduledFor: "2026-07-15" },
    { id: "bc-1", title: "April tip of the month", body: "Replace HVAC filters this month.", audience: "All clients", status: "sent", created_at: new Date().toISOString(), recipients: 14, openRate: 78, channels: ["In-app"] },
    { id: "bc-2", title: "Refinance opportunity alert", body: "Rates moved — reply if you want a review.", audience: "Rate > 6%", status: "sent", created_at: new Date().toISOString(), recipients: 6, openRate: 91, channels: ["In-app", "Email"] },
  ];
}

export function seedPartners(): PartnerRecord[] {
  return [
    { id: "arctic", name: "Arctic Comfort HVAC", category: "HVAC", initials: "AC", phone: "801-555-0142", website: "arcticcomfort.com", rating: 4.9, reviews: 214, discount: "10% off", meta: "Licensed · Insured", about: "Family-owned HVAC.", endorsement: null, assignedCount: 15, status: "Active" },
    { id: "flowpro", name: "Flow Pro Plumbing", category: "Plumber", initials: "FP", phone: "801-555-0287", website: "flowpro.com", rating: 4.9, reviews: 158, discount: "15% off", meta: "Licensed", about: "Master plumbers.", endorsement: null, assignedCount: 15, status: "Active" },
    { id: "summit", name: "Summit Roofing Co.", category: "Roofer", initials: "SR", phone: "801-555-0394", website: "summitroofing.com", rating: 4.8, reviews: 121, discount: null, meta: "Licensed", about: "Roof inspections.", endorsement: null, assignedCount: 11, status: "Active" },
    { id: "greenleaf", name: "Green Leaf Landscaping", category: "Landscaper", initials: "GL", phone: "801-555-0521", website: "greenleafslc.com", rating: 4.7, reviews: 88, discount: null, meta: "Insured", about: "Seasonal landscaping.", endorsement: null, assignedCount: 6, status: "Draft" },
  ];
}

export function seedLenderInquiries(): Inquiry[] {
  return [
    { id: "inq-1", name: "Sarah Chen", initials: "SC", type: "Refi Quote", detail: "Auto-filled · $487,200 value · 4.875% rate · $187,200 equity", status: "new", created_at: new Date().toISOString(), archived: false, unread: true, clientId: "demo-homeowner", phone: "801-555-0148", email: "sarah@email.com", messages: [{ from: "them", body: "Hi Rachel, I've been thinking about refinancing. My equity is at $187k.", at: "Today 9:30 AM" }] },
    { id: "inq-2", name: "Mike Rodriguez", initials: "MR", type: "HELOC", detail: "Auto-filled · $632,000 value · 6.25% rate · $245,000 equity", status: "contacted", created_at: new Date().toISOString(), archived: false, unread: true, clientId: "demo-homeowner-2", phone: "801-555-0172", email: "mike.r@email.com", messages: [{ from: "them", body: "Could a HELOC make sense for a kitchen remodel?", at: "Today 7:40 AM" }] },
    { id: "inq-3", name: "Jennifer Liu", initials: "JL", type: "Pre-Approval", detail: "Viewed equity calculator 8 times this month", status: "application", created_at: new Date().toISOString(), archived: false, unread: false, clientId: "jl", phone: "801-555-0211", email: "jliu@email.com", messages: [{ from: "them", body: "We're looking at a second property and need a pre-approval.", at: "Yesterday" }, { from: "me", body: "I'll send a pre-approval packet this afternoon.", at: "Yesterday" }] },
    { id: "inq-4", name: "Amanda Lee", initials: "AL", type: "Rate Watch", detail: "Question about cash-out refinance process", status: "new", created_at: new Date().toISOString(), archived: false, unread: true, clientId: "al", phone: "801-555-0164", email: "alee@email.com", messages: [{ from: "them", body: "Can you watch rates and ping me if they drop below 5.5%?", at: "2d ago" }] },
    { id: "inq-5", name: "David Kim", initials: "DK", type: "Refi Quote", detail: "Archived after no response", status: "closed", created_at: new Date().toISOString(), archived: true, unread: false, clientId: "dk", phone: "801-555-0188", email: "dkim@email.com", messages: [{ from: "them", body: "Is 7.125% worth refinancing?", at: "Last month" }] },
  ];
}

export function seedLenderMessages(): MessageThread[] {
  return [
    {
      id: "msg-sc-l",
      name: "Sarah Chen",
      initials: "SC",
      preview: "Thanks Rachel, I'd love to...",
      type: "refinance",
      unread: true,
      replied: false,
      clientId: "demo-homeowner",
      messages: [
        { from: "them", body: "Hi Rachel, I submitted a refinance inquiry through the app. I have $187k in equity and my rate is 4.875%.", at: "Today 9:30 AM" },
        { from: "me", body: "Hi Sarah! With your equity position there are options worth exploring.", at: "Today 10:15 AM" },
        { from: "them", body: "What would the new monthly payment look like if rates drop to around 5.5%?", at: "Today 11:02 AM" },
      ],
    },
    {
      id: "msg-jl-l",
      name: "Jennifer Liu",
      initials: "JL",
      preview: "I'll review your HELOC options",
      type: "heloc",
      unread: false,
      replied: true,
      clientId: "jl",
      messages: [
        { from: "them", body: "Can you walk me through HELOC options?", at: "5d ago" },
        { from: "me", body: "I'll review your HELOC options and send a summary.", at: "5d ago" },
      ],
    },
  ];
}

export function seedLenderBroadcasts(): Broadcast[] {
  return [
    { id: "lbc-1", title: "Rates dropped — refinance opportunity", subject: "Rates dropped — refinance opportunity", body: "You may qualify for a lower rate.", audience: "Rate > 6.5%", status: "sent", created_at: new Date().toISOString(), recipients: 6, openRate: 91, channels: ["Email", "In-app"] },
    { id: "lbc-2", title: "Spring home value update", subject: "Spring home value update", body: "Your latest equity snapshot is ready.", audience: "All clients", status: "sent", created_at: new Date().toISOString(), recipients: 15, openRate: 76, channels: ["In-app"] },
    { id: "lbc-3", title: "Summer market check-in", subject: "Summer market check-in", body: "Checking in on your loan and equity.", audience: "All clients", status: "scheduled", created_at: new Date().toISOString(), recipients: 15, channels: ["Email"], scheduledFor: "2026-06-01" },
  ];
}

function seedAdmin(): AdminState {
  return {
    customers: [
      { id: "sc", accountId: "HW-HO-00142", name: "Sarah Chen", email: "sarah@email.com", phone: "801-555-0148", role: "homeowner", plan: "Covered", status: "Covered", propertiesOrClients: 1, referrer: "Jake Mills", joined: "Mar 2019", lastActive: "Today", address: "123 Maple St, SLC UT", homeValue: 487200, rate: 4.875, balance: 300000, connectedAgent: "James Monroe", connectedLender: "Rachel Barnes", audit: [{ at: "Today 8:12 AM", actor: "Alex Rivera", action: "Trial extended +14 days" }, { at: "Mar 14, 2019", actor: "System", action: "Account created" }] },
      { id: "mr", accountId: "HW-HO-00289", name: "Mike Rodriguez", email: "mike.r@email.com", phone: "801-555-0172", role: "homeowner", plan: "Basic $9.99", status: "Trial", propertiesOrClients: 1, referrer: "Sarah Moore", joined: "May 2025", lastActive: "3 days ago", trialEnds: "in 9 days", audit: [{ at: "May 2025", actor: "System", action: "Account created" }] },
      { id: "jl", accountId: "HW-HO-00341", name: "Jennifer Liu", email: "jliu@email.com", phone: "801-555-0211", role: "homeowner", plan: "Basic $9.99", status: "Active", propertiesOrClients: 1, referrer: "—", joined: "Jan 2024", lastActive: "Yesterday", audit: [{ at: "Jan 2024", actor: "System", action: "Account created" }] },
      { id: "dk", accountId: "HW-HO-00412", name: "David Kim", email: "dkim@email.com", phone: "801-555-0188", role: "homeowner", plan: "Basic $9.99", status: "Past Due", propertiesOrClients: 1, referrer: "—", joined: "Aug 2023", lastActive: "32 days ago", audit: [{ at: "Aug 2023", actor: "System", action: "Account created" }] },
      { id: "jm", accountId: "HW-AGT-4821", name: "James Monroe", email: "james@monroerealty.com", phone: "801-555-0199", role: "agent", plan: "Agent Pro $49", status: "Active", propertiesOrClients: 15, referrer: "Jake Mills", joined: "Feb 2019", lastActive: "Today", audit: [{ at: "Feb 2019", actor: "System", action: "Account created" }] },
      { id: "lp", accountId: "HW-AGT-5103", name: "Lisa Park", email: "lisa@parkrealty.com", phone: "801-555-0401", role: "agent", plan: "Agent Starter $49", status: "Trial", propertiesOrClients: 8, referrer: "Sarah Moore", joined: "May 2025", lastActive: "2 days ago", trialEnds: "in 5 days", audit: [{ at: "May 2025", actor: "System", action: "Account created" }] },
      { id: "rb", accountId: "HW-LND-7392", name: "Rachel Barnes", email: "rachel@firstnational.com", phone: "801-555-0294", role: "lender", plan: "Lender T1 $30", status: "Active", propertiesOrClients: 15, referrer: "—", joined: "Mar 2019", lastActive: "Today", audit: [{ at: "Mar 2019", actor: "System", action: "Account created" }] },
      { id: "tw", accountId: "HW-LND-8814", name: "Tom Wilson", email: "tom@wilsonlending.com", phone: "801-555-0412", role: "lender", plan: "Lender T1 $30", status: "Cancelled", propertiesOrClients: 4, referrer: "Jake Mills", joined: "Oct 2024", lastActive: "45 days ago", audit: [{ at: "May 26", actor: "Tom Wilson", action: "Subscription cancelled" }] },
    ],
    tickets: [
      { id: "t289", ticketId: "TKT-0289", customerId: "sc", customerName: "Sarah Chen", customerRole: "homeowner", subject: "Can't see my agent's profile", status: "Open", priority: "Urgent", assignedTo: "Unassigned", created: "2h ago", lastReply: "—", notes: "", messages: [{ from: "customer", body: "Hi, I linked my real estate agent James Monroe but I can't see his profile card on my home screen.", at: "2h ago", author: "Sarah Chen" }, { from: "admin", body: "Hi Sarah! Can you try logging out and back in, then reconnect using James's agent code?", at: "1h ago", author: "Alex Rivera" }] },
      { id: "t288", ticketId: "TKT-0288", customerId: "jm", customerName: "James Monroe", customerRole: "agent", subject: "Billing question — double charged", status: "Open", priority: "Urgent", assignedTo: "Alex Rivera", created: "3h ago", lastReply: "1h ago", notes: "", messages: [{ from: "customer", body: "I was charged twice this month.", at: "3h ago", author: "James Monroe" }] },
      { id: "t287", ticketId: "TKT-0287", customerId: "jl", customerName: "Jennifer Liu", customerRole: "homeowner", subject: "App crashing on maintenance tab", status: "In progress", priority: "Normal", assignedTo: "Casey Thompson", created: "1d ago", lastReply: "4h ago", notes: "Reproduced on iOS 18.", messages: [{ from: "customer", body: "The maintenance tab crashes when I open a system.", at: "1d ago", author: "Jennifer Liu" }] },
      { id: "t286", ticketId: "TKT-0286", customerId: "rb", customerName: "Rachel Barnes", customerRole: "lender", subject: "How do I export my client list?", status: "In progress", priority: "Normal", assignedTo: "Casey Thompson", created: "2d ago", lastReply: "1d ago", notes: "", messages: [{ from: "customer", body: "Where is CSV export?", at: "2d ago", author: "Rachel Barnes" }] },
      { id: "t285", ticketId: "TKT-0285", customerId: "mr", customerName: "Mike Rodriguez", customerRole: "homeowner", subject: "Wrong home value showing", status: "Resolved", priority: "Normal", assignedTo: "Alex Rivera", created: "3d ago", lastReply: "2d ago", notes: "", messages: [{ from: "customer", body: "Value looks too low.", at: "3d ago", author: "Mike Rodriguez" }] },
    ],
    referrals: [
      { id: "ref-1", code: "JM-4821", owner: "James Monroe", kind: "Agent", conversions: 15, attributed: 18, disabled: false },
      { id: "ref-2", code: "RB-7392", owner: "Rachel Barnes", kind: "Lender", conversions: 12, attributed: 14, disabled: false },
      { id: "ref-3", code: "HW-HH-9214", owner: "Sarah Chen household", kind: "Household", conversions: 2, attributed: 3, disabled: false },
      { id: "ref-4", code: "LP-5103", owner: "Lisa Park", kind: "Agent", conversions: 4, attributed: 6, disabled: true },
    ],
    invoices: [
      { id: "inv-1", date: "May 28", customer: "James Monroe", type: "Agent", plan: "Agent Pro", amount: "$49.00", status: "Paid", stripeId: "in_1Abc" },
      { id: "inv-2", date: "May 28", customer: "Rachel Barnes", type: "Lender", plan: "Lender T1", amount: "$30.00", status: "Paid", stripeId: "in_1Bcd" },
      { id: "inv-3", date: "May 27", customer: "David Kim", type: "Homeowner", plan: "HO Basic", amount: "$9.99", status: "Failed", stripeId: "in_1Def" },
      { id: "inv-4", date: "May 26", customer: "Lisa Park", type: "Agent", plan: "Agent Starter", amount: "$49.00", status: "Paid", stripeId: "in_1Efg" },
      { id: "inv-5", date: "May 25", customer: "Tom Wilson", type: "Lender", plan: "Lender T1", amount: "$30.00", status: "Refunded", stripeId: "in_1Ghi" },
    ],
    activity: [
      { id: "act-1", at: "Today 9:41 AM", user: "Sarah Chen", action: "Login", details: "Homeowner app login", actor: "Sarah Chen", category: "Logins" },
      { id: "act-2", at: "Today 9:35 AM", user: "James Monroe", action: "Client linked", details: "HW-HO-00142 connected to agent", actor: "James Monroe", category: "Account Changes" },
      { id: "act-3", at: "Today 8:12 AM", user: "David Kim", action: "Subscription change", details: "Basic → Trial extended +14 days", actor: "Alex Rivera (Admin)", category: "Admin Actions" },
      { id: "act-4", at: "Yesterday", user: "Rachel Barnes", action: "Inquiry", details: "Refinance inquiry submitted", actor: "Rachel Barnes", category: "Support" },
      { id: "act-5", at: "Yesterday", user: "TKT-0287", action: "Support reply", details: "Reply sent to Jennifer Liu", actor: "Casey Thompson (Admin)", category: "Support" },
      { id: "act-6", at: "May 26", user: "Tom Wilson", action: "Cancellation", details: "Lender T1 subscription cancelled", actor: "Tom Wilson", category: "Subscription Changes" },
    ],
    users: [
      { id: "u-ar", name: "Alex Rivera", email: "alex@toft.com", role: "Super Admin", status: "Active", lastLogin: "Today", created: "Jan 2024" },
      { id: "u-ct", name: "Casey Thompson", email: "casey@toft.com", role: "Support", status: "Active", lastLogin: "Yesterday", created: "Mar 2024" },
      { id: "u-jl", name: "Jordan Lee", email: "jordan@toft.com", role: "Billing", status: "Active", lastLogin: "3 days ago", created: "May 2024" },
    ],
    settings: {
      trialDays: 14,
      graceDays: 7,
      autoApproveDays: 7,
      marketRateOverride: null,
      maintenanceMode: false,
      supportEmail: "support@toft.com",
      featureFlags: [
        { id: "broadcasts", label: "Agent and lender broadcasts", enabled: true },
        { id: "qr-invite", label: "QR invite codes", enabled: true },
        { id: "shared-access", label: "Household shared access", enabled: true },
        { id: "rate-watch", label: "Lender rate-watch alerts", enabled: true },
      ],
    },
  };
}

function seedAgentExtras(): AgentPortalExtras {
  return {
    clients: seedPortalClients(),
    messages: seedAgentMessages(),
    broadcasts: seedAgentBroadcasts(),
    partners: seedPartners(),
    templates: [{ id: "tpl-1", name: "Move-in starter pack", category: "General", partners: ["Arctic Comfort HVAC", "Flow Pro Plumbing"], notes: "Assign on close." }],
    plan: "Growth",
    invoices: [
      { id: "ainv-1", date: "Jun 1", amount: "$49.00", status: "Paid" },
      { id: "ainv-2", date: "May 1", amount: "$49.00", status: "Paid" },
    ],
  };
}

function seedLenderExtras(): LenderPortalExtras {
  return {
    clients: seedPortalClients(),
    inquiries: seedLenderInquiries(),
    messages: seedLenderMessages(),
    broadcasts: seedLenderBroadcasts(),
    pending: [
      { id: "pend-1", name: "Tom Wilson", address: "890 Birch St, Sandy UT", daysLeft: 5 },
      { id: "pend-2", name: "Karen Park", address: "445 Aspen Dr, Ogden UT", daysLeft: 1 },
    ],
    plan: "Growth",
    invoices: [
      { id: "linv-1", date: "Jun 1", amount: "$30.00", status: "Paid" },
      { id: "linv-2", date: "May 1", amount: "$30.00", status: "Paid" },
    ],
    marketRate: 6.45,
  };
}

export function loadAgentExtras(): AgentPortalExtras {
  const store = readStore();
  if (store.agent) return store.agent;
  const seeded = seedAgentExtras();
  writeStore({ ...store, agent: seeded });
  return seeded;
}

export function saveAgentExtras(next: AgentPortalExtras) {
  writeStore({ ...readStore(), agent: next });
}

export function mutateAgentExtras(mutator: (state: AgentPortalExtras) => AgentPortalExtras) {
  const next = mutator(loadAgentExtras());
  saveAgentExtras(next);
  return next;
}

export function loadLenderExtras(): LenderPortalExtras {
  const store = readStore();
  if (store.lender) return store.lender;
  const seeded = seedLenderExtras();
  writeStore({ ...store, lender: seeded });
  return seeded;
}

export function saveLenderExtras(next: LenderPortalExtras) {
  writeStore({ ...readStore(), lender: next });
}

export function mutateLenderExtras(mutator: (state: LenderPortalExtras) => LenderPortalExtras) {
  const next = mutator(loadLenderExtras());
  saveLenderExtras(next);
  return next;
}

export function loadAdminState(): AdminState {
  const store = readStore();
  if (store.admin) return store.admin;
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

export function portalPath(role: DemoRole) {
  if (role === "agent") return "/agent";
  if (role === "lender") return "/lender";
  if (role === "admin") return "/admin";
  return "/dashboard";
}

export function equityOf(client: AgentClient) {
  return Math.max(0, (client.home.estimated_value ?? 0) - (client.home.mortgage_balance ?? 0));
}

export function equityPct(client: AgentClient) {
  const value = client.home.estimated_value ?? 0;
  if (!value) return 0;
  return Math.round((equityOf(client) / value) * 100);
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
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const escape = (value: string | number | null | undefined) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  return [headers.join(","), ...rows.map((row) => headers.map((key) => escape(row[key])).join(","))].join("\n");
}
