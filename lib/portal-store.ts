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
import type { AgentTask, BulkMessage, TextConsent } from "@/lib/phase5-types";
import { withSmsOptOut } from "@/lib/sms-compliance";
import { hydrateDemoPartners } from "@/lib/partners";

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
  plan: "Essentials" | "Pro" | "Elite" | "Brokerage";
  invoices: { id: string; date: string; amount: string; status: string }[];
  tasks: AgentTask[];
  bulkMessages: BulkMessage[];
  textConsents: TextConsent[];
};

export type LenderPortalExtras = {
  clients: AgentClient[];
  inquiries: Inquiry[];
  messages: MessageThread[];
  broadcasts: Broadcast[];
  pending: PendingConnection[];
  plan: "Tier 1" | "Tier 2" | "Tier 3";
  invoices: { id: string; date: string; amount: string; status: string }[];
  marketRate: number;
};

export type {
  AdminActivity,
  AdminCustomer,
  AdminInvoice,
  AdminSettings,
  AdminState,
  AdminTicket,
  AdminUser,
} from "@/lib/admin-store";
export {
  appendAdminActivity,
  loadAdminState,
  mutateAdminState,
  saveAdminState,
} from "@/lib/admin-store";

type StoreShape = {
  agent?: AgentPortalExtras;
  lender?: LenderPortalExtras;
  admin?: unknown;
};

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
      messages: [{ from: "them", body: "Hi Rylar — Toft filled this in for me. Value $487,200, balance $300,000, equity $187,200, rate 4.875%. Can we talk refinance options?", at: "Today 9:30 AM" }],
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
      preview: "Hi Rylar, I need a licensed plumber...",
      type: "contractor",
      category: "maintenance",
      unread: false,
      replied: true,
      clientId: "jl",
      messages: [
        { from: "them", body: "Hi Rylar, I need a licensed plumber for the water heater.", at: "Yesterday 2:44 PM" },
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
        { from: "them", body: "Hi Rylar, when should I schedule my roof inspection?", at: "2d ago" },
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
      messages: [{ from: "them", body: "Hi Rylar, just flagging that Mike Rodriguez, David Kim, and Ryan Brooks are all over 6.5%.", at: "Jun 1 3:05 PM" }],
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
    { id: "arctic", name: "Arctic Comfort HVAC", category: "HVAC", initials: "AC", phone: "801-555-0142", website: "arcticcomfort.com", rating: 0, reviews: 0, discount: "10% off", meta: "Licensed · Insured", about: "Family-owned HVAC.", endorsement: null, assignedCount: 15, status: "Active", googlePlaceId: "demo-place-arctic", sampleData: true },
    { id: "flowpro", name: "Flow Pro Plumbing", category: "Plumber", initials: "FP", phone: "801-555-0287", website: "flowpro.com", rating: 0, reviews: 0, discount: "15% off", meta: "Licensed", about: "Master plumbers.", endorsement: null, assignedCount: 15, status: "Active", googlePlaceId: "demo-place-flowpro", sampleData: true },
    { id: "summit", name: "Summit Roofing Co.", category: "Roofer", initials: "SR", phone: "801-555-0394", website: "summitroofing.com", rating: 0, reviews: 0, discount: null, meta: "Licensed", about: "Roof inspections.", endorsement: null, assignedCount: 8, status: "Active", googlePlaceId: "demo-place-summit", sampleData: true },
    { id: "greenleaf", name: "Green Leaf Landscaping", category: "Landscaper", initials: "GL", phone: "801-555-0521", website: "greenleafslc.com", rating: 0, reviews: 0, discount: null, meta: "Insured", about: "Seasonal landscaping.", endorsement: null, assignedCount: 6, status: "Draft", googlePlaceId: null, sampleData: true },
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

export function seedAgentTasks(): AgentTask[] {
  const today = new Date();
  const iso = (offset: number) => {
    const next = new Date(today);
    next.setDate(today.getDate() + offset);
    return next.toISOString().slice(0, 10);
  };
  return [
    { id: "task-1", client_id: "dk", client_name: "David Kim", text: "Call about the 7.125% ARM", due_date: iso(-1), done_at: null, created_at: new Date().toISOString() },
    { id: "task-2", client_id: "demo-homeowner-2", client_name: "Mike Rodriguez", text: "Follow up on listing timeline", due_date: iso(0), done_at: null, created_at: new Date().toISOString() },
    { id: "task-3", client_id: "jl", client_name: "Jennifer Liu", text: "Send plumber intro", due_date: iso(2), done_at: null, created_at: new Date().toISOString() },
    { id: "task-4", client_id: null, client_name: null, text: "Review this week's new inquiries", due_date: iso(1), done_at: null, created_at: new Date().toISOString() },
  ];
}

export function seedTextConsents(): TextConsent[] {
  const clients = seedPortalClients();
  return clients.map((client, index) => ({
    id: `consent-${client.owner?.id ?? index}`,
    client_id: client.owner?.id ?? "",
    phone: client.owner?.phone ?? null,
    client_timezone: "America/Denver",
    agreed_at: index === 3 || index === 9 ? null : new Date().toISOString(),
    source: "demo",
    opted_out_at: index === 13 ? new Date().toISOString() : null,
  }));
}

export function seedBulkMessages(): BulkMessage[] {
  return [
    {
      id: "bulk-s1",
      title: "Spring market update",
      body: "Hi [First name], the spring market is showing strong buyer demand.",
      audience: "Everyone",
      channels: ["in_app", "email"],
      status: "scheduled",
      send_at: "2026-06-01T16:00:00.000Z",
      idempotency_key: "seed-spring",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: "bulk-d1",
      title: "Rate check-in",
      body: "Hi [First name], want me to review refinance options?",
      audience: "Rate above 6.5%",
      channels: ["in_app"],
      status: "draft",
      send_at: null,
      idempotency_key: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
}

function seedAgentExtras(): AgentPortalExtras {
  return {
    clients: seedPortalClients(),
    messages: seedAgentMessages(),
    broadcasts: seedAgentBroadcasts(),
    partners: seedPartners(),
    templates: [{ id: "tpl-1", name: "Move-in starter pack", category: "General", partners: ["Arctic Comfort HVAC", "Flow Pro Plumbing"], notes: "Assign on close." }],
    plan: "Pro",
    invoices: [
      { id: "ainv-1", date: "Jun 1", amount: "$149.00", status: "Paid" },
      { id: "ainv-2", date: "May 1", amount: "$149.00", status: "Paid" },
    ],
    tasks: seedAgentTasks(),
    bulkMessages: seedBulkMessages(),
    textConsents: seedTextConsents(),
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
    plan: "Tier 1",
    invoices: [
      { id: "linv-1", date: "Jun 1", amount: "$30.00", status: "Paid" },
      { id: "linv-2", date: "May 1", amount: "$30.00", status: "Paid" },
    ],
    marketRate: 6.45,
  };
}

function normalizeAgentPlan(plan: string | undefined): AgentPortalExtras["plan"] {
  if (plan === "Essentials" || plan === "Starter") return "Essentials";
  if (plan === "Elite" || plan === "Team") return "Elite";
  if (plan === "Brokerage") return "Brokerage";
  return "Pro";
}

function normalizeLenderPlan(plan: string | undefined): LenderPortalExtras["plan"] {
  if (plan === "Tier 2" || plan === "Growth") return "Tier 2";
  if (plan === "Tier 3" || plan === "Team") return "Tier 3";
  return "Tier 1";
}

export function loadAgentExtras(): AgentPortalExtras {
  const store = readStore();
  if (store.agent) {
    const seeded = seedAgentExtras();
    const next: AgentPortalExtras = {
      ...seeded,
      ...store.agent,
      plan: normalizeAgentPlan(store.agent.plan),
      tasks: store.agent.tasks?.length ? store.agent.tasks : seeded.tasks,
      bulkMessages: store.agent.bulkMessages?.length ? store.agent.bulkMessages : seeded.bulkMessages,
      textConsents: store.agent.textConsents?.length ? store.agent.textConsents : seeded.textConsents,
      partners: hydrateDemoPartners(store.agent.partners?.length ? store.agent.partners : seeded.partners).map((partner) =>
        partner.id === "summit" && partner.assignedCount === 11 ? { ...partner, assignedCount: 8 } : partner,
      ),
    };
    if (next.plan !== store.agent.plan || !store.agent.tasks || !store.agent.bulkMessages || !store.agent.textConsents || store.agent.partners?.some((partner) => partner.id === "summit" && partner.assignedCount === 11)) {
      writeStore({ ...store, agent: next });
    }
    return next;
  }
  const seeded = seedAgentExtras();
  writeStore({ ...store, agent: seeded });
  return seeded;
}

export function audienceClients(clients: AgentClient[], audience: string, chosen: string[] = []): AgentClient[] {
  if (audience === "Active") return clients.filter((item) => item.health === "healthy");
  if (audience === "Dormant") return clients.filter((item) => item.health === "attention");
  if (audience === "At-risk") return clients.filter((item) => item.health === "atrisk");
  if (audience === "Rate above 6.5%") return clients.filter((item) => (item.home.interest_rate ?? 0) > 6.5);
  if (audience === "Choose people") return clients.filter((item) => chosen.includes(item.owner?.id ?? ""));
  return clients;
}

export function previewFirstName(body: string, firstName: string) {
  return body.replace(/\[First name\]/gi, firstName);
}

export function demoSendBulk(input: {
  extras: AgentPortalExtras;
  title: string;
  body: string;
  audience: string;
  channels: string[];
  recipients: AgentClient[];
  sendAt?: string | null;
  status: BulkMessage["status"];
  idempotencyKey: string;
}): { extras: AgentPortalExtras; message: BulkMessage; deduped: boolean } {
  const existing = input.extras.bulkMessages.find((item) => item.idempotency_key && item.idempotency_key === input.idempotencyKey);
  if (existing) return { extras: input.extras, message: existing, deduped: true };

  const now = new Date().toISOString();
  const textChannel = input.channels.some((item) => /text|sms/i.test(item));
  const message: BulkMessage = {
    id: `bulk-${Date.now()}`,
    title: input.title,
    body: textChannel ? withSmsOptOut(input.body) : input.body,
    audience: input.audience,
    channels: input.channels,
    status: input.status,
    send_at: input.sendAt ?? null,
    idempotency_key: input.idempotencyKey,
    created_at: now,
    updated_at: now,
    recipient_ids: input.recipients.map((item) => item.owner?.id ?? ""),
  };

  if (input.status !== "sent") {
    return {
      extras: { ...input.extras, bulkMessages: [message, ...input.extras.bulkMessages] },
      message,
      deduped: false,
    };
  }

  const threads = input.recipients.map((client) => {
    const first = client.owner?.full_name?.split(" ")[0] || "there";
    const body = previewFirstName(message.body, first);
    return {
      id: `bulk-${message.id}-${client.owner?.id}`,
      name: client.owner?.full_name || "Client",
      initials: (client.owner?.full_name || "CL")
        .split(" ")
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
      preview: body,
      type: "general",
      unread: false,
      replied: true,
      clientId: client.owner?.id,
      messages: [{ from: "me" as const, body, at: "Just now" }],
    };
  });

  return {
    extras: {
      ...input.extras,
      bulkMessages: [message, ...input.extras.bulkMessages],
      messages: [...threads, ...input.extras.messages],
    },
    message,
    deduped: false,
  };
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
  if (store.lender) {
    const next = { ...store.lender, plan: normalizeLenderPlan(store.lender.plan) };
    if (next.plan !== store.lender.plan) writeStore({ ...store, lender: next });
    return next;
  }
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
