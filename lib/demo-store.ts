import { HOME_SYSTEMS, templatesForSystems } from "@/lib/catalog";
import { addDays, daysFromFrequency, withComputedStatus } from "@/lib/dates";
import { createId, createInviteToken } from "@/lib/ids";
import { hydrateDemoPartners, TRUSTED_PARTNERS } from "@/lib/partners";
import type {
  AgentClient,
  AgentInvite,
  Appliance,
  Broadcast,
  ConnectedLender,
  DemoRole,
  DemoState,
  Home,
  HomeDocument,
  HomeSystem,
  MaintenanceTask,
  MessageThread,
  Profile,
  ServiceLog,
  SharedAccessMember,
} from "@/lib/types";
import { defaultsForRole } from "@/lib/access";
import { seedAgentBroadcasts, seedAgentMessages, seedLenderInquiries, seedLenderMessages, seedPortalClients } from "@/lib/portal-store";

const STORAGE_KEY = "toft.demo.state.v6";
const SESSION_KEY = "toft.demo.session";
const INVITE_KEY = "toft.pendingInvite";

function roleStorageKey(role: DemoRole) {
  return `${STORAGE_KEY}.${role}`;
}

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
          body: "Hi Rylar — Toft filled this in for me. Value $487,200, balance $300,000, equity $187,200, rate 4.875%. Can we talk refinance options?",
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
      preview: "Hi Rylar, I need a licensed plumber...",
      type: "contractor",
      unread: false,
      messages: [
        { from: "them", body: "Hi Rylar, I need a licensed plumber for the water heater.", at: "Yesterday 2:44 PM" },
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
    email: "rylar@mascorealty.com",
    full_name: "Rylar Masco",
    role: "agent",
    company: "Masco Realty | Utah Key Real Estate",
    phone: "(435) 340-1453",
    title: "Real Estate Agent",
    website: "https://www.mascorealty.com/",
    bio: "Serving South Jordan and Salt Lake, Utah, Davis, and Weber counties.",
    office_address: "10459 S Temple Dr #102, South Jordan, UT 84095",
    service_areas: "South Jordan, Salt Lake, Utah, Davis & Weber counties",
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
    loan_term_years: 30,
    origination_date: "March 15, 2019",
    loan_origination_date: "March 15, 2019",
    property_tax: 2440,
    annual_property_tax: 2440,
    insurance: 1044,
    annual_insurance: 1044,
    nickname: "The Maple House",
    property_type: "Primary",
    invite_code: "HW-HH-9214",
    lender_toft_id: "HW-LND-7392",
    lender_connected: true,
    agent_connected: true,
  };

  const rental: Home = {
    id: "demo-home-rental",
    owner_id: profile.id,
    agent_id: agent.id,
    name: "Oak Avenue Rental",
    nickname: "Oak Avenue Rental",
    address: "456 Oak Avenue",
    city: "Salt Lake City",
    state: "UT",
    zip: "84102",
    year_built: 2011,
    sqft: 1680,
    home_type: "Townhome",
    created_at: nowISO(),
    estimated_value: 412000,
    purchase_price: 355000,
    mortgage_balance: 248000,
    interest_rate: 5.125,
    monthly_payment: 1420,
    bedrooms: 3,
    bathrooms: 2,
    lot_size: "0.08 acres",
    lender_name: "First National Bank",
    loan_term: 30,
    loan_term_years: 30,
    origination_date: "June 2, 2021",
    loan_origination_date: "June 2, 2021",
    property_tax: 1980,
    annual_property_tax: 1980,
    insurance: 920,
    annual_insurance: 920,
    property_type: "Rental",
    invite_code: "HW-HH-9214",
    lender_toft_id: "HW-LND-7392",
    lender_connected: true,
    agent_connected: true,
  };

  const enabled = new Set(
    HOME_SYSTEMS.filter((item) => item.defaultEnabled || item.key === "chimney" || item.key === "sprinkler").map(
      (item) => item.key,
    ),
  );

  const systems: HomeSystem[] = [
    ...seedSystems(home.id, enabled, "sys"),
    ...seedSystems(rental.id, enabled, "sys-rental"),
  ];

  const tasks: MaintenanceTask[] = [
    ...seedTasks(home.id, systems.filter((item) => item.home_id === home.id), [...enabled], "task"),
    ...seedTasks(rental.id, systems.filter((item) => item.home_id === rental.id), [...enabled], "task-rental"),
  ];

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
      completed_by: "Sarah Chen",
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

  const members: SharedAccessMember[] = [
    memberSeed({
      id: "mem-mc",
      owner_id: profile.id,
      home_id: home.id,
      name: "Michael Chen",
      email: "michael@email.com",
      role: "Partner",
      status: "joined",
      joined_at: "2024-03-12T00:00:00.000Z",
    }),
    memberSeed({
      id: "mem-ec",
      owner_id: profile.id,
      home_id: home.id,
      name: "Emma Chen",
      email: "emma@email.com",
      role: "Family",
      status: "pending",
    }),
    memberSeed({
      id: "mem-jd",
      owner_id: profile.id,
      home_id: rental.id,
      name: "Jake Davis",
      email: "jake@email.com",
      role: "Tenant",
      status: "joined",
      joined_at: "2025-01-08T00:00:00.000Z",
      access_expires: "2025-12-31",
      lease_note: "Lease ends Dec 2025",
    }),
  ];

  const documents: HomeDocument[] = [
    docSeed(home.id, "doc-insp", "Home Inspection Report", "Inspection", "inspection.pdf", "4.2 MB", "Mar 2019"),
    docSeed(home.id, "doc-close", "Closing Disclosure", "Closing", "closing.pdf", "1.8 MB", "Mar 2019"),
    docSeed(home.id, "doc-ins", "Homeowners Insurance", "Insurance", "insurance.pdf", "2.1 MB", "Jan 2025"),
    docSeed(rental.id, "doc-rental-lease", "Lease agreement", "Other", "lease.pdf", "640 KB", "Jan 2025"),
  ];

  const serviceLogs: ServiceLog[] = [
    {
      id: "slog-1",
      home_id: home.id,
      system_id: "sys-furnace",
      system_key: "furnace",
      title: "Furnace tune-up",
      notes: "Cleaned heat exchanger, checked igniter, replaced capacitor.",
      service_date: "2023-10-14",
      cost: 189,
      cost_cents: 18900,
      provider: "Wasatch Heating",
      kind: "Pro service",
      type: "pro",
      files: [
        {
          id: "sfile-1",
          entry_id: "slog-1",
          home_id: home.id,
          storage_path: "demo/sample-receipt.svg",
          file_name: "furnace-tune-up-receipt.svg",
          mime_type: "image/svg+xml",
          size_bytes: 1800,
          created_at: nowISO(),
          signed_url: "/demo/sample-receipt.svg",
        },
      ],
      created_at: nowISO(),
    },
    {
      id: "slog-2",
      home_id: home.id,
      system_id: "sys-filter",
      system_key: "filter",
      title: "Filter replaced",
      notes: "3M Filtrete MERV-11.",
      service_date: "2024-01-08",
      cost: 24,
      cost_cents: 2400,
      kind: "DIY",
      type: "diy",
      files: [],
      created_at: nowISO(),
    },
    {
      id: "slog-3",
      home_id: home.id,
      system_id: "sys-ac",
      system_key: "ac",
      title: "AC tune-up",
      notes: "Rinsed condenser coils and checked refrigerant pressures.",
      service_date: "2024-05-20",
      cost: 165,
      cost_cents: 16500,
      provider: "Wasatch Heating",
      kind: "Pro service",
      type: "pro",
      files: [],
      created_at: nowISO(),
    },
  ];

  const lender: ConnectedLender = {
    name: "Rachel Barnes",
    company: "First National Bank",
    toft_id: "HW-LND-7392",
    nmls: "204817",
    phone: "801-555-0294",
    email: "rachel@firstnational.com",
    website: "firstnational.com",
  };

  return {
    role: "homeowner",
    profile,
    home,
    homes: [home, rental],
    activeHomeId: home.id,
    systems,
    tasks,
    appliances,
    invites: [],
    clients: [],
    agent,
    partners: TRUSTED_PARTNERS,
    posts: DEFAULT_POSTS,
    messages: [
      {
        id: "msg-agent",
        name: "Rylar Masco",
        initials: "RM",
        preview: "Welcome to Toft — message me anytime.",
        type: "agent",
        unread: false,
        messages: [{ from: "them", body: "Welcome to Toft. Message me anytime about the house, value, or next steps.", at: "2 days ago" }],
      },
      ...seedMessages(),
    ],
    broadcasts: seedBroadcasts(),
    inquiries: [],
    members,
    documents,
    documentLinks: [],
    serviceLogs,
    inviteCode: "HW-HH-9214",
    lender,
    agentConnected: true,
    lenderConnected: true,
    historyEvents: [
      {
        id: "hist-1",
        home_id: home.id,
        task_id: "task-history-1",
        title: "Furnace filter replaced",
        action: "completed",
        who: "Sarah Chen",
        notes: "Used a MERV-11 filter from the garage shelf.",
        cost: 28,
        created_at: addDays(-18) + "T15:00:00.000Z",
      },
    ],
    previewMemberId: null,
    householdCode: null,
    marketRate: 6.45,
    marketRatePrev: 6.53,
    marketRateAsOf: nowISO(),
    skippedOnboarding: [],
  };
}

function seedSystems(homeId: string, enabled: Set<string>, prefix: string): HomeSystem[] {
  return HOME_SYSTEMS.map((item) => ({
    id: `${prefix}-${item.key}`,
    home_id: homeId,
    system_key: item.key,
    name: item.name,
    category: item.category,
    enabled: enabled.has(item.key),
    install_year: item.key === "furnace" ? 2019 : item.key === "waterheater" ? 2016 : 1998,
    brand: item.key === "furnace" ? "Carrier" : item.key === "ac" ? "Trane" : item.key === "filter" ? "3M Filtrete" : null,
    model: item.key === "furnace" ? "59TP6060V17" : item.key === "filter" ? "20 x 25 x 1 in." : null,
    notes: item.key === "furnace" ? "Tune-up done last fall." : null,
    is_custom: false,
    created_at: nowISO(),
    photos: [],
    details: (item.key === "filter" ? { Size: "20 x 25 x 1 in.", "MERV Rating": "MERV 11" } : {}) as Record<string, string>,
  }));
}

function seedTasks(
  homeId: string,
  systems: HomeSystem[],
  enabledKeys: string[],
  prefix: string,
): MaintenanceTask[] {
  return templatesForSystems(enabledKeys).map((template, index) => {
    const system = systems.find((item) => item.system_key === template.systemKey)!;
    const due = addDays(template.dueInDays);
    return withComputedStatus({
      id: `${prefix}-${index + 1}`,
      home_id: homeId,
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
      frequency_days: template.frequencyDays ?? daysFromFrequency(template.frequency),
      reminder_lead_days: template.reminderLeadDays ?? 7,
      start_date: addDays(template.dueInDays - (template.frequencyDays ?? 30)),
      diy_or_pro: template.diyOrPro ?? "DIY",
      enabled: true,
      created_at: nowISO(),
    });
  });
}

function memberSeed(
  input: Partial<SharedAccessMember> & Pick<SharedAccessMember, "id" | "owner_id" | "home_id" | "name" | "role" | "status">,
): SharedAccessMember {
  return {
    email: null,
    joined_at: null,
    access_expires: null,
    lease_note: null,
    created_at: nowISO(),
    ...defaultsForRole(input.role),
    ...input,
  };
}

function docSeed(
  homeId: string,
  id: string,
  name: string,
  category: string,
  fileName: string,
  fileSize: string,
  note: string,
): HomeDocument {
  return {
    id,
    home_id: homeId,
    name,
    category,
    file_name: fileName,
    file_size: fileSize,
    mime_type: "application/pdf",
    uploaded_at: nowISO(),
    notes: note,
    created_at: nowISO(),
  };
}

function seedAgent(): DemoState {
  const profile: Profile = {
    id: "demo-agent",
    email: "rylar@mascorealty.com",
    full_name: "Rylar Masco",
    role: "agent",
    company: "Masco Realty | Utah Key Real Estate",
    phone: "(435) 340-1453",
    title: "Real Estate Agent",
    website: "https://www.mascorealty.com/",
    bio: "Serving South Jordan and Salt Lake, Utah, Davis, and Weber counties.",
    office_address: "10459 S Temple Dr #102, South Jordan, UT 84095",
    service_areas: "South Jordan, Salt Lake, Utah, Davis & Weber counties",
    onboarding_completed: true,
    created_at: nowISO(),
  };

  const clients: AgentClient[] = seedPortalClients();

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
    homes: [],
    activeHomeId: null,
    systems: [],
    tasks: [],
    appliances: [],
    invites,
    clients,
    agent: profile,
    partners: TRUSTED_PARTNERS,
    posts: DEFAULT_POSTS,
    messages: seedAgentMessages(),
    broadcasts: seedAgentBroadcasts(),
    inquiries: [],
    members: [],
    documents: [],
    documentLinks: [],
    serviceLogs: [],
    inviteCode: "HW-HH-9214",
    lender: null,
    agentConnected: false,
    lenderConnected: false,
    historyEvents: [],
    previewMemberId: null,
    householdCode: null,
    marketRate: 6.45,
    marketRatePrev: 6.53,
    marketRateAsOf: nowISO(),
    skippedOnboarding: [],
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
    inquiries: seedLenderInquiries(),
    messages: seedLenderMessages(),
    broadcasts: seedAgentBroadcasts(),
  };
}

function seedAdmin(): DemoState {
  const agent = seedAgent();
  const profile: Profile = {
    id: "demo-admin",
    email: "alex@toft.com",
    full_name: "Alex Rivera",
    role: "admin",
    company: "Toft",
    phone: "801-555-0100",
    onboarding_completed: true,
    created_at: nowISO(),
  };
  return {
    ...agent,
    role: "admin",
    profile,
  };
}

function seedFor(role: DemoRole): DemoState {
  if (role === "agent") return seedAgent();
  if (role === "lender") return seedLender();
  if (role === "admin") return seedAdmin();
  return seedHomeowner();
}

export function isDemoSession(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.localStorage.getItem(SESSION_KEY));
}

export function getDemoRole(): DemoRole | null {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(SESSION_KEY);
  if (value === "homeowner" || value === "agent" || value === "lender" || value === "admin") return value;
  return null;
}

export function startDemoSession(role: DemoRole, options?: { onboarding?: boolean; fullName?: string; email?: string }) {
  window.localStorage.setItem(SESSION_KEY, role);
  const existing = readRoleRaw(role) ?? (readRaw()?.role === role ? readRaw() : null);
  if (!existing || options?.onboarding) {
    const seeded = seedFor(role);
    writeState(
      options?.onboarding
        ? {
            ...seeded,
            profile: {
              ...seeded.profile,
              full_name: options.fullName || seeded.profile.full_name,
              email: options.email || seeded.profile.email,
              onboarding_completed: false,
              onboarding_tour_done: false,
              checklist_dismissed: false,
            },
          }
        : seeded,
    );
    return;
  }
  writeState(existing);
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
  const state = readRoleRaw(role) ?? (readRaw()?.role === role ? readRaw() : null);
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

function refreshDemoAgentProfile(profile: Profile | null | undefined, seeded: Profile | null | undefined): Profile | null {
  if (!profile) return seeded ?? null;
  if (profile.id !== "demo-agent" && profile.full_name !== "Rylar Masco") return profile;
  const next = { ...profile };
  if (!next.company || next.company === "Masco Realty") next.company = "Masco Realty | Utah Key Real Estate";
  if (!next.phone || next.phone === "801-555-0199" || next.phone === "(801) 555-0182" || next.phone === "(801) 555-0199") {
    next.phone = "(435) 340-1453";
  }
  if (!next.title || next.title === "Licensed Real Estate Agent") next.title = "Real Estate Agent";
  if (!next.website || next.website === "mascorealty.com") next.website = "https://www.mascorealty.com/";
  if (!next.bio || next.bio === "Helping families find their forever homes in the Salt Lake Valley.") {
    next.bio = "Serving South Jordan and Salt Lake, Utah, Davis, and Weber counties.";
  }
  if (!next.office_address) next.office_address = "10459 S Temple Dr #102, South Jordan, UT 84095";
  if (!next.service_areas) next.service_areas = "South Jordan, Salt Lake, Utah, Davis & Weber counties";
  return next;
}

function hydrate(state: DemoState): DemoState {
  const seeded = seedFor(state.role);
  const homes = state.homes?.length ? state.homes : state.home ? [state.home, ...(seeded.homes.filter((item) => item.id !== state.home?.id))] : seeded.homes;
  const activeHomeId = state.activeHomeId && homes.some((item) => item.id === state.activeHomeId) ? state.activeHomeId : homes[0]?.id ?? null;
  const home = homes.find((item) => item.id === activeHomeId) ?? state.home ?? seeded.home;
  const systems = state.systems?.length ? state.systems : seeded.systems;
  const missingRentalSystems =
    homes.some((item) => item.id === "demo-home-rental") && !systems.some((item) => item.home_id === "demo-home-rental");
  return {
    ...seeded,
    ...state,
    homes,
    activeHomeId,
    home,
    systems: missingRentalSystems ? [...systems, ...seeded.systems.filter((item) => item.home_id === "demo-home-rental")] : systems,
    partners: hydrateDemoPartners(state.partners?.length ? state.partners : seeded.partners),
    posts: state.posts?.length ? state.posts : seeded.posts,
    messages: state.messages?.length ? state.messages : seeded.messages,
    broadcasts: state.broadcasts ?? seeded.broadcasts,
    inquiries: state.inquiries ?? seeded.inquiries,
    members: state.members?.length ? state.members : seeded.members,
    documents: state.documents?.length ? state.documents : seeded.documents,
    documentLinks: state.documentLinks ?? seeded.documentLinks ?? [],
    serviceLogs: state.serviceLogs?.length ? state.serviceLogs : seeded.serviceLogs,
    inviteCode: state.inviteCode || seeded.inviteCode,
    lender: state.lender ?? seeded.lender,
    profile: refreshDemoAgentProfile(state.profile, seeded.profile) ?? seeded.profile,
    agent: refreshDemoAgentProfile(state.agent, seeded.agent),
    agentConnected: state.agentConnected ?? seeded.agentConnected,
    lenderConnected: state.lenderConnected ?? seeded.lenderConnected,
    tasks: (state.tasks?.length ? state.tasks : seeded.tasks).map((task) => withComputedStatus(task)),
    historyEvents: state.historyEvents ?? seeded.historyEvents ?? [],
    previewMemberId: state.previewMemberId ?? null,
    householdCode: state.householdCode ?? null,
    marketRate: state.marketRate ?? seeded.marketRate ?? 6.45,
    marketRatePrev: state.marketRatePrev ?? seeded.marketRatePrev ?? 6.53,
    marketRateAsOf: state.marketRateAsOf ?? seeded.marketRateAsOf ?? nowISO(),
    skippedOnboarding: state.skippedOnboarding ?? [],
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

function readRoleRaw(role: DemoRole): DemoState | null {
  try {
    const raw = window.localStorage.getItem(roleStorageKey(role));
    return raw ? (JSON.parse(raw) as DemoState) : null;
  } catch {
    return null;
  }
}

function writeState(state: DemoState) {
  const encoded = JSON.stringify(state);
  window.localStorage.setItem(STORAGE_KEY, encoded);
  window.localStorage.setItem(roleStorageKey(state.role), encoded);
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
