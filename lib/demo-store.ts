import { HOME_SYSTEMS, templatesForSystems } from "@/lib/catalog";
import { addDays, withComputedStatus } from "@/lib/dates";
import { createId, createInviteToken } from "@/lib/ids";
import { TRUSTED_PARTNERS } from "@/lib/partners";
import type {
  AgentClient,
  AgentInvite,
  Appliance,
  Broadcast,
  DemoRole,
  DemoState,
  Home,
  HomeSystem,
  Inquiry,
  MaintenanceTask,
  MessageThread,
  Profile,
} from "@/lib/types";

const STORAGE_KEY = "toft.demo.state";
const SESSION_KEY = "toft.demo.session";
const INVITE_KEY = "toft.pendingInvite";

function nowISO() {
  return new Date().toISOString();
}

const DEFAULT_POSTS = [
  {
    id: "post-1",
    text: "Spring market update — Inventory up 18% vs last year. Your home is sitting at ~$487k. Great time to check your equity.",
    time: "2 days ago",
  },
];

function seedMessages(): MessageThread[] {
  return [
    {
      id: "msg-sc",
      name: "Sarah Chen",
      initials: "SC",
      preview: "Auto-filled refinance inquiry: 123 Maple St...",
      type: "refinance",
      unread: true,
      messages: [
        {
          from: "them",
          body: "Hi James — Toft filled this in for me. Value $487,200, balance $300,000, equity $187,200, rate 4.875%. Can we talk refinance options?",
          at: "Today 9:30 AM",
        },
      ],
    },
    {
      id: "msg-mr",
      name: "Mike Rodriguez",
      initials: "MR",
      preview: "Viewed home value trends 4x this week...",
      type: "sell",
      unread: true,
      messages: [{ from: "them", body: "I've been watching the value tab. Is this a good time to list?", at: "Today 7:12 AM" }],
    },
    {
      id: "msg-jl",
      name: "Jennifer Liu",
      initials: "JL",
      preview: "Hi James, I need a licensed plumber...",
      type: "contractor",
      unread: false,
      messages: [
        { from: "them", body: "Hi James, I need a licensed plumber for the water heater.", at: "Yesterday 2:44 PM" },
        { from: "me", body: "Try Flow Pro Plumbing — they're on your Partners tab with a Toft discount.", at: "Yesterday 3:10 PM" },
      ],
    },
  ];
}

function seedBroadcasts(): Broadcast[] {
  return [
    {
      id: "bc-1",
      title: "Spring market update",
      body: "Inventory is up 18% versus last year. Happy to walk through what that means for your equity.",
      audience: "All clients",
      status: "sent",
      created_at: nowISO(),
    },
  ];
}

function seedInquiries(): Inquiry[] {
  return [
    {
      id: "inq-1",
      name: "Sarah Chen",
      initials: "SC",
      type: "Refinance",
      detail: "Auto-filled inquiry · $487,200 value · 4.875% rate · $187,200 equity",
      status: "new",
      created_at: nowISO(),
    },
    {
      id: "inq-2",
      name: "Mike Rodriguez",
      initials: "MR",
      type: "Cash-out Refi",
      detail: "Auto-filled inquiry · $632,000 value · 6.25% rate · $245,000 equity",
      status: "contacted",
      created_at: nowISO(),
    },
    {
      id: "inq-3",
      name: "Jennifer Liu",
      initials: "JL",
      type: "HELOC",
      detail: "Viewed equity calculator 8 times this month",
      status: "new",
      created_at: nowISO(),
    },
  ];
}

function seedHomeowner(): DemoState {
  const profile: Profile = {
    id: "demo-homeowner",
    email: "sarah@email.com",
    full_name: "Sarah Chen",
    role: "homeowner",
    company: null,
    phone: "801-555-0148",
    onboarding_completed: true,
    created_at: nowISO(),
  };

  const agent: Profile = {
    id: "demo-agent",
    email: "james@monroerealty.com",
    full_name: "James Monroe",
    role: "agent",
    company: "Monroe Realty Group",
    phone: "801-555-0199",
    onboarding_completed: true,
    created_at: nowISO(),
  };

  const home: Home = {
    id: "demo-home",
    owner_id: profile.id,
    agent_id: agent.id,
    name: "The Maple House",
    address: "123 Maple Street",
    city: "Salt Lake City",
    state: "UT",
    zip: "84105",
    year_built: 1998,
    sqft: 2340,
    home_type: "Single family",
    created_at: nowISO(),
    estimated_value: 487200,
    purchase_price: 399000,
    mortgage_balance: 300000,
    interest_rate: 4.875,
    monthly_payment: 1584,
    bedrooms: 4,
    bathrooms: 2.5,
    lot_size: "0.18 acres",
    lender_name: "First National Bank",
    loan_term: 30,
    origination_date: "March 15, 2019",
    property_tax: 2440,
    insurance: 1044,
  };

  const enabled = new Set(
    HOME_SYSTEMS.filter((item) => item.defaultEnabled || item.key === "chimney" || item.key === "sprinkler").map(
      (item) => item.key,
    ),
  );

  const systems: HomeSystem[] = HOME_SYSTEMS.map((item) => ({
    id: `sys-${item.key}`,
    home_id: home.id,
    system_key: item.key,
    name: item.name,
    category: item.category,
    enabled: enabled.has(item.key),
    install_year: item.key === "furnace" ? 2019 : item.key === "waterheater" ? 2016 : 1998,
    brand: item.key === "furnace" ? "Carrier" : item.key === "ac" ? "Trane" : null,
    model: item.key === "furnace" ? "59TP6060V17" : null,
    notes: item.key === "furnace" ? "Tune-up done last fall." : null,
    is_custom: false,
    created_at: nowISO(),
  }));

  const tasks: MaintenanceTask[] = templatesForSystems([...enabled]).map((template, index) => {
    const system = systems.find((item) => item.system_key === template.systemKey)!;
    const due = addDays(template.dueInDays);
    return withComputedStatus({
      id: `task-${index + 1}`,
      home_id: home.id,
      system_id: system.id,
      title: template.title,
      description: template.description,
      season: template.season,
      frequency: template.frequency,
      due_date: due,
      status: "upcoming",
      completed_at: null,
      completed_notes: null,
      completed_cost: null,
      created_at: nowISO(),
    });
  });

  tasks.push(
    withComputedStatus({
      id: "task-history-1",
      home_id: home.id,
      system_id: "sys-furnace",
      title: "Furnace filter replaced",
      description: "Replaced the 16x25 filter and checked the blower.",
      season: "Winter",
      frequency: "Every 90 days",
      due_date: addDays(-20),
      status: "completed",
      completed_at: addDays(-18) + "T15:00:00.000Z",
      completed_notes: "Used a MERV-11 filter from the garage shelf.",
      completed_cost: 28,
      created_at: nowISO(),
    }),
  );

  const appliances: Appliance[] = [
    {
      id: "app-1",
      home_id: home.id,
      name: "Kitchen refrigerator",
      category: "Appliances",
      brand: "LG",
      model: "LRFVS3006S",
      serial_number: "LG-88421",
      purchase_date: "2021-06-12",
      warranty_expiry: "2026-06-12",
      notes: "Water filter last changed in March.",
      created_at: nowISO(),
    },
  ];

  return {
    role: "homeowner",
    profile,
    home,
    systems,
    tasks,
    appliances,
    invites: [],
    clients: [],
    agent,
    partners: TRUSTED_PARTNERS,
    posts: DEFAULT_POSTS,
    messages: seedMessages(),
    broadcasts: seedBroadcasts(),
    inquiries: [],
  };
}

function seedAgent(): DemoState {
  const homeowner = seedHomeowner();
  const profile: Profile = {
    id: "demo-agent",
    email: "james@monroerealty.com",
    full_name: "James Monroe",
    role: "agent",
    company: "Monroe Realty Group",
    phone: "801-555-0199",
    onboarding_completed: true,
    created_at: nowISO(),
  };

  const sarah: Profile = homeowner.profile;
  const mike: Profile = {
    id: "demo-homeowner-2",
    email: "mike.r@email.com",
    full_name: "Mike Rodriguez",
    role: "homeowner",
    company: null,
    phone: "801-555-0172",
    onboarding_completed: true,
    created_at: nowISO(),
  };

  const clients: AgentClient[] = [
    { owner: sarah, home: homeowner.home! },
    {
      owner: mike,
      home: {
        id: "demo-home-2",
        owner_id: mike.id,
        agent_id: profile.id,
        name: "Canyon Road",
        address: "88 Canyon Rd",
        city: "Sandy",
        state: "UT",
        zip: "84070",
        year_built: 2006,
        sqft: 1980,
        home_type: "Single family",
        created_at: nowISO(),
        estimated_value: 632000,
        purchase_price: 510000,
        mortgage_balance: 387000,
        interest_rate: 6.25,
        monthly_payment: 2380,
      },
    },
  ];

  const invites: AgentInvite[] = [
    {
      id: "invite-1",
      agent_id: profile.id,
      homeowner_name: "Jennifer Liu",
      homeowner_email: "jliu@email.com",
      home_address: "410 Elm Ave, Salt Lake City, UT",
      invite_token: "demoinvitetokenjliu",
      status: "pending",
      created_at: nowISO(),
    },
  ];

  return {
    role: "agent",
    profile,
    home: null,
    systems: [],
    tasks: [],
    appliances: [],
    invites,
    clients,
    agent: profile,
    partners: TRUSTED_PARTNERS,
    posts: DEFAULT_POSTS,
    messages: seedMessages(),
    broadcasts: seedBroadcasts(),
    inquiries: [],
  };
}

function seedLender(): DemoState {
  const agent = seedAgent();
  const profile: Profile = {
    id: "demo-lender",
    email: "rachel@firstnational.com",
    full_name: "Rachel Barnes",
    role: "lender",
    company: "First National Bank",
    phone: "801-555-0294",
    onboarding_completed: true,
    created_at: nowISO(),
  };

  return {
    ...agent,
    role: "lender",
    profile,
    inquiries: seedInquiries(),
    messages: [
      {
        id: "msg-sc-l",
        name: "Sarah Chen",
        initials: "SC",
        preview: "Auto-filled refinance inquiry",
        type: "refinance",
        unread: true,
        messages: [
          {
            from: "them",
            body: "Value $487,200 · balance $300,000 · equity $187,200 · rate 4.875%. I'd like a refinance quote.",
            at: "Today 9:32 AM",
          },
        ],
      },
    ],
  };
}

function seedFor(role: DemoRole): DemoState {
  if (role === "agent") return seedAgent();
  if (role === "lender") return seedLender();
  return seedHomeowner();
}

export function isDemoSession(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.localStorage.getItem(SESSION_KEY));
}

export function getDemoRole(): DemoRole | null {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(SESSION_KEY);
  if (value === "homeowner" || value === "agent" || value === "lender") return value;
  return null;
}

export function startDemoSession(role: DemoRole) {
  window.localStorage.setItem(SESSION_KEY, role);
  const existing = readRaw();
  if (!existing || existing.role !== role) {
    writeState(seedFor(role));
  }
}

export function switchDemoRole(role: DemoRole) {
  startDemoSession(role);
}

export function clearDemoSession() {
  window.localStorage.removeItem(SESSION_KEY);
}

export function readDemoState(): DemoState | null {
  const role = getDemoRole();
  if (!role) return null;
  const state = readRaw();
  if (!state || state.role !== role) {
    const seeded = seedFor(role);
    writeState(seeded);
    return seeded;
  }
  return hydrate(state);
}

export function writeDemoState(state: DemoState) {
  writeState(state);
}

export function resetDemoState() {
  const role = getDemoRole() ?? "homeowner";
  writeState(seedFor(role));
}

export function setPendingInviteToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(INVITE_KEY, token);
  else window.localStorage.removeItem(INVITE_KEY);
}

export function getPendingInviteToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(INVITE_KEY);
}

export function lookupDemoInvite(token: string) {
  const agentState = seedAgent();
  const invite = agentState.invites.find((item) => item.invite_token === token);
  if (!invite) return null;
  return {
    ...invite,
    agent_name: agentState.profile.full_name,
    agent_company: agentState.profile.company,
  };
}

function hydrate(state: DemoState): DemoState {
  const seeded = seedFor(state.role);
  return {
    ...seeded,
    ...state,
    partners: state.partners?.length ? state.partners : seeded.partners,
    posts: state.posts?.length ? state.posts : seeded.posts,
    messages: state.messages?.length ? state.messages : seeded.messages,
    broadcasts: state.broadcasts ?? seeded.broadcasts,
    inquiries: state.inquiries ?? seeded.inquiries,
    tasks: (state.tasks ?? []).map((task) => withComputedStatus(task)),
  };
}

function readRaw(): DemoState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DemoState) : null;
  } catch {
    return null;
  }
}

function writeState(state: DemoState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function mutateDemo(mutator: (state: DemoState) => DemoState): DemoState {
  const current = readDemoState();
  if (!current) throw new Error("Demo session is not active.");
  const next = mutator(current);
  writeState(next);
  return next;
}

export function newDemoId() {
  return createId();
}

export function newDemoInviteToken() {
  return createInviteToken();
}
