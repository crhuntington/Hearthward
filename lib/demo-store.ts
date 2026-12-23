import { HOME_SYSTEMS, templatesForSystems } from "@/lib/catalog";
import { addDays, withComputedStatus } from "@/lib/dates";
import { createId, createInviteToken } from "@/lib/ids";
import type {
  AgentClient,
  AgentInvite,
  Appliance,
  DemoState,
  Home,
  HomeSystem,
  MaintenanceTask,
  Profile,
} from "@/lib/types";

const STORAGE_KEY = "toft.demo.state";
const SESSION_KEY = "toft.demo.session";
const INVITE_KEY = "toft.pendingInvite";

function nowISO() {
  return new Date().toISOString();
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
  };
}

function seedAgent(): DemoState {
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

  const sarah: Profile = {
    id: "demo-homeowner",
    email: "sarah@email.com",
    full_name: "Sarah Chen",
    role: "homeowner",
    company: null,
    phone: "801-555-0148",
    onboarding_completed: true,
    created_at: nowISO(),
  };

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
    {
      owner: sarah,
      home: {
        id: "demo-home",
        owner_id: sarah.id,
        agent_id: profile.id,
        name: "The Maple House",
        address: "123 Maple Street",
        city: "Salt Lake City",
        state: "UT",
        zip: "84105",
        year_built: 1998,
        sqft: 2340,
        home_type: "Single family",
        created_at: nowISO(),
      },
    },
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
  };
}

export function isDemoSession(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.localStorage.getItem(SESSION_KEY));
}

export function getDemoRole(): "homeowner" | "agent" | null {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(SESSION_KEY);
  if (value === "homeowner" || value === "agent") return value;
  return null;
}

export function startDemoSession(role: "homeowner" | "agent") {
  window.localStorage.setItem(SESSION_KEY, role);
  const existing = readRaw();
  if (!existing || existing.role !== role) {
    writeState(role === "agent" ? seedAgent() : seedHomeowner());
  }
}

export function clearDemoSession() {
  window.localStorage.removeItem(SESSION_KEY);
}

export function readDemoState(): DemoState | null {
  const role = getDemoRole();
  if (!role) return null;
  const state = readRaw();
  if (!state || state.role !== role) {
    const seeded = role === "agent" ? seedAgent() : seedHomeowner();
    writeState(seeded);
    return seeded;
  }
  return {
    ...state,
    tasks: state.tasks.map((task) => withComputedStatus(task)),
  };
}

export function writeDemoState(state: DemoState) {
  writeState(state);
}

export function resetDemoState() {
  const role = getDemoRole() ?? "homeowner";
  writeState(role === "agent" ? seedAgent() : seedHomeowner());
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
