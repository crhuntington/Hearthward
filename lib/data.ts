import { defaultsForRole } from "@/lib/access";
import { HOME_SYSTEMS, templatesForSystems } from "@/lib/catalog";
import { addDays, daysFromFrequency, withComputedStatus } from "@/lib/dates";
import { mutateFallback, readActiveHomeId, readFallback, writeActiveHomeId } from "@/lib/local-store";
import {
  clearDemoSession,
  getDemoRole,
  getPendingInviteToken,
  isDemoSession,
  lookupDemoInvite,
  mutateDemo,
  newDemoId,
  newDemoInviteToken,
  readDemoState,
  setPendingInviteToken,
  startDemoSession,
  switchDemoRole,
} from "@/lib/demo-store";
import { createInviteToken } from "@/lib/ids";
import { TRUSTED_PARTNERS } from "@/lib/partners";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type {
  AgentBundle,
  AgentInvite,
  Appliance,
  Broadcast,
  ConnectedLender,
  DemoRole,
  Home,
  HomeDocument,
  HomeownerBundle,
  HomeSystem,
  Inquiry,
  InvitePreview,
  LenderBundle,
  MaintenanceTask,
  MemberRole,
  MessageThread,
  Partner,
  Profile,
  PropertyType,
  Role,
  ServiceKind,
  ServiceLog,
  SharedAccessMember,
} from "@/lib/types";

export type SessionInfo = {
  mode: "demo" | "supabase" | "anonymous";
  profile: Profile | null;
};

const HOME_EXTRAS_KEY = "toft.home.extras";

const HOME_DEFAULTS: Partial<Home> = {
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
  nickname: null,
  property_type: "Primary",
};

const DEFAULT_LENDER: ConnectedLender = {
  name: "Rachel Barnes",
  company: "First National Bank",
  toft_id: "HW-LND-7392",
  nmls: "204817",
  phone: "801-555-0294",
  email: "rachel@firstnational.com",
  website: "firstnational.com",
};

const DEFAULT_INVITE_CODE = "HW-HH-9214";

function requireSupabase() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured. Try demo mode, or add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return createClient();
}

function readHomeExtras(homeId: string): Partial<Home> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(HOME_EXTRAS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, Partial<Home>>) : {};
    return all[homeId] ?? {};
  } catch {
    return {};
  }
}

function writeHomeExtras(homeId: string, patch: Partial<Home>) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(HOME_EXTRAS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, Partial<Home>>) : {};
    all[homeId] = { ...all[homeId], ...patch };
    window.localStorage.setItem(HOME_EXTRAS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage failures; the UI still works with in-memory defaults.
  }
}

export function withHomeDefaults(home: Home | null): Home | null {
  if (!home) return null;
  const merged = { ...HOME_DEFAULTS, ...readHomeExtras(home.id), ...home };
  const loanTerm = merged.loan_term_years ?? merged.loan_term ?? 30;
  const originated = merged.loan_origination_date ?? merged.origination_date ?? null;
  const tax = merged.annual_property_tax ?? merged.property_tax ?? null;
  const insurance = merged.annual_insurance ?? merged.insurance ?? null;
  return {
    ...merged,
    nickname: merged.nickname ?? merged.name ?? null,
    name: merged.name ?? merged.nickname ?? null,
    loan_term: loanTerm,
    loan_term_years: loanTerm,
    origination_date: originated,
    loan_origination_date: originated,
    property_tax: tax,
    annual_property_tax: tax,
    insurance,
    annual_insurance: insurance,
  };
}

export async function getSessionInfo(): Promise<SessionInfo> {
  if (typeof window !== "undefined" && isDemoSession()) {
    const demo = readDemoState();
    return { mode: "demo", profile: demo?.profile ?? null };
  }

  if (!isSupabaseConfigured()) {
    return { mode: "anonymous", profile: null };
  }

  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { mode: "anonymous", profile: null };

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle();

  if (profile) return { mode: "supabase", profile: profile as Profile };

  const fallback: Profile = {
    id: data.user.id,
    email: data.user.email ?? null,
    full_name: (data.user.user_metadata?.full_name as string) ?? "",
    role: ((data.user.user_metadata?.role as Role) ?? "homeowner") as Role,
    company: (data.user.user_metadata?.company as string) ?? null,
    phone: (data.user.user_metadata?.phone as string) ?? null,
    onboarding_completed: false,
    created_at: new Date().toISOString(),
  };

  await supabase.from("profiles").upsert(fallback);
  return { mode: "supabase", profile: fallback };
}

export function enterDemo(role: DemoRole) {
  startDemoSession(role);
}

export function switchPortal(role: DemoRole) {
  if (isDemoSession() || !isSupabaseConfigured()) {
    switchDemoRole(role);
    return;
  }
  switchDemoRole(role);
}

export async function signOutEverywhere() {
  if (typeof window !== "undefined") {
    clearDemoSession();
  }
  if (isSupabaseConfigured()) {
    const supabase = createClient();
    await supabase.auth.signOut();
  }
}

export async function signInWithPassword(email: string, password: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return getSessionInfo();
}

export async function signUpWithPassword(input: {
  email: string;
  password: string;
  fullName: string;
  role: Role;
  inviteToken?: string | null;
}) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: {
        full_name: input.fullName,
        role: input.role,
      },
    },
  });
  if (error) throw error;
  if (input.inviteToken) setPendingInviteToken(input.inviteToken);
  return data;
}

async function loadBroadcasts(): Promise<Broadcast[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = createClient();
    const { data, error } = await supabase.from("broadcasts").select("*").order("created_at", { ascending: false });
    if (error) return [];
    return (data ?? []) as Broadcast[];
  } catch {
    return [];
  }
}

export async function loadHomeownerBundle(): Promise<HomeownerBundle> {
  if (isDemoSession()) {
    const demo = readDemoState();
    if (!demo) throw new Error("Demo session missing.");
    const homes = (demo.homes?.length ? demo.homes : demo.home ? [demo.home] : []).map((item) => withHomeDefaults(item)!);
    const storedActive = readActiveHomeId();
    const activeId =
      (storedActive && homes.some((item) => item.id === storedActive) ? storedActive : null) ??
      demo.activeHomeId ??
      homes[0]?.id ??
      null;
    const home = homes.find((item) => item.id === activeId) ?? homes[0] ?? null;
    return {
      profile: demo.profile,
      home,
      homes,
      systems: demo.systems.filter((item) => !home || item.home_id === home.id),
      tasks: demo.tasks.filter((item) => !home || item.home_id === home.id).map((task) => withComputedStatus(task)),
      appliances: demo.appliances.filter((item) => !home || item.home_id === home.id),
      agent: demo.agentConnected === false ? null : demo.agent,
      partners: demo.partners,
      posts: demo.posts,
      members: (demo.members ?? []).filter((item) => item.status !== "cancelled"),
      documents: (demo.documents ?? []).filter((item) => !home || item.home_id === home.id),
      serviceLogs: (demo.serviceLogs ?? []).filter((item) => !home || item.home_id === home.id),
      inviteCode: demo.inviteCode || DEFAULT_INVITE_CODE,
      lender: demo.lenderConnected === false ? null : demo.lender,
      agentConnected: demo.agentConnected !== false && Boolean(demo.agent),
      lenderConnected: demo.lenderConnected !== false && Boolean(demo.lender),
    };
  }

  const supabase = requireSupabase();
  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");

  const { data: homeRows } = await supabase
    .from("homes")
    .select("*")
    .eq("owner_id", session.profile.id)
    .order("created_at", { ascending: true });

  const fallback = readFallback();
  const homes = [
    ...((homeRows ?? []) as Home[]),
    ...fallback.extraHomes.filter((extra) => !(homeRows ?? []).some((row) => row.id === extra.id)),
  ].map((item) => withHomeDefaults(item)!);
  const storedActive = readActiveHomeId();
  const home =
    homes.find((item) => item.id === storedActive) ??
    homes[0] ??
    null;
  const broadcasts = await loadBroadcasts();
  const posts = broadcasts.map((item) => ({
    id: item.id,
    text: item.body || item.title,
    time: new Date(item.created_at).toLocaleDateString(),
  }));

  if (!home) {
    return {
      profile: session.profile,
      home: null,
      homes: [],
      systems: [],
      tasks: [],
      appliances: [],
      agent: null,
      partners: TRUSTED_PARTNERS,
      posts,
      members: fallback.members,
      documents: [],
      serviceLogs: [],
      inviteCode: DEFAULT_INVITE_CODE,
      lender: null,
      agentConnected: false,
      lenderConnected: false,
    };
  }

  const [{ data: systems }, { data: tasks }, { data: appliances }, agentResult] = await Promise.all([
    supabase.from("home_systems").select("*").eq("home_id", home.id).order("created_at"),
    supabase.from("maintenance_tasks").select("*").eq("home_id", home.id).order("due_date"),
    supabase.from("appliances").select("*").eq("home_id", home.id).order("created_at", { ascending: false }),
    home.agent_id
      ? supabase.from("profiles").select("*").eq("id", home.agent_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  let partners = TRUSTED_PARTNERS;
  try {
    const { data: custom } = await supabase.from("home_partners").select("*").eq("home_id", home.id);
    if (custom?.length) {
      partners = [
        ...TRUSTED_PARTNERS,
        ...custom.map((row) => ({
          id: row.id as string,
          name: row.name as string,
          category: (row.category as string) || "Other",
          initials: String(row.name)
            .split(" ")
            .map((part: string) => part[0])
            .join("")
            .slice(0, 2)
            .toUpperCase(),
          phone: (row.phone as string) || "",
          website: "",
          rating: 0,
          reviews: 0,
          discount: null,
          meta: "Added by me",
          about: (row.notes as string) || "",
          endorsement: null,
          addedByMe: true,
        })),
      ];
    }
  } catch {
    partners = TRUSTED_PARTNERS;
  }

  const extras = await loadHomeExtrasBundle(session.profile.id, home.id, fallback);
  const connection = fallback.connections[home.id] ?? {};
  const agentConnected = home.agent_connected ?? connection.agentConnected ?? Boolean(home.agent_id);
  const lenderConnected = home.lender_connected ?? connection.lenderConnected ?? true;

  return {
    profile: session.profile,
    home,
    homes,
    systems: ((systems ?? []) as HomeSystem[]).map((system) => ({
      ...system,
      photos: system.photos ?? fallback.photos[system.id] ?? [],
      details: system.details ?? fallback.details[system.id] ?? {},
    })),
    tasks: ((tasks ?? []) as MaintenanceTask[]).map((task) => withComputedStatus(task)),
    appliances: (appliances ?? []) as Appliance[],
    agent: agentConnected ? ((agentResult.data as Profile | null) ?? null) : null,
    partners,
    posts: posts.length
      ? posts
      : [
          {
            id: "post-default",
            text: "Welcome to Toft. Your agent updates and seasonal tips will show up here.",
            time: "Just now",
          },
        ],
    members: extras.members,
    documents: (extras.documents.filter((item) => item.home_id === home.id).length
      ? extras.documents.filter((item) => item.home_id === home.id)
      : defaultDocuments(home.id)),
    serviceLogs: extras.serviceLogs.filter((item) => item.home_id === home.id),
    inviteCode: home.invite_code || connection.inviteCode || DEFAULT_INVITE_CODE,
    lender: lenderConnected
      ? {
          ...DEFAULT_LENDER,
          company: home.lender_name || DEFAULT_LENDER.company,
          toft_id: home.lender_toft_id || connection.lenderToftId || DEFAULT_LENDER.toft_id,
        }
      : null,
    agentConnected,
    lenderConnected,
  };
}

function defaultDocuments(homeId: string): HomeDocument[] {
  const now = new Date().toISOString();
  return [
    {
      id: `${homeId}-insp`,
      home_id: homeId,
      name: "Home Inspection Report",
      category: "Inspection",
      file_name: "inspection.pdf",
      file_size: "4.2 MB",
      mime_type: "application/pdf",
      uploaded_at: now,
      notes: "Mar 2019",
      created_at: now,
    },
    {
      id: `${homeId}-close`,
      home_id: homeId,
      name: "Closing Disclosure",
      category: "Closing",
      file_name: "closing.pdf",
      file_size: "1.8 MB",
      mime_type: "application/pdf",
      uploaded_at: now,
      notes: "Mar 2019",
      created_at: now,
    },
    {
      id: `${homeId}-ins`,
      home_id: homeId,
      name: "Homeowners Insurance",
      category: "Insurance",
      file_name: "insurance.pdf",
      file_size: "2.1 MB",
      mime_type: "application/pdf",
      uploaded_at: now,
      notes: "Jan 2025",
      created_at: now,
    },
  ];
}

async function loadHomeExtrasBundle(
  ownerId: string,
  homeId: string,
  fallback: ReturnType<typeof readFallback>,
): Promise<{ members: SharedAccessMember[]; documents: HomeDocument[]; serviceLogs: ServiceLog[] }> {
  const supabase = createClient();
  let members = fallback.members;
  let documents = fallback.documents;
  let serviceLogs = fallback.serviceLogs;
  try {
    const { data, error } = await supabase.from("shared_access_members").select("*").eq("owner_id", ownerId);
    if (!error && data) members = data as SharedAccessMember[];
  } catch {
    members = fallback.members;
  }
  try {
    const { data, error } = await supabase.from("home_documents").select("*").eq("home_id", homeId);
    if (!error && data) documents = data as HomeDocument[];
  } catch {
    documents = fallback.documents;
  }
  try {
    const { data, error } = await supabase.from("system_service_logs").select("*").eq("home_id", homeId);
    if (!error && data) serviceLogs = data as ServiceLog[];
  } catch {
    serviceLogs = fallback.serviceLogs;
  }
  return {
    members: members.filter((item) => item.status !== "cancelled"),
    documents,
    serviceLogs,
  };
}

export async function loadAgentBundle(): Promise<AgentBundle> {
  if (isDemoSession()) {
    const demo = readDemoState();
    if (!demo) throw new Error("Demo session missing.");
    return {
      profile: demo.profile,
      invites: demo.invites,
      clients: demo.clients,
      messages: demo.messages,
      broadcasts: demo.broadcasts,
      partners: demo.partners,
    };
  }

  const supabase = requireSupabase();
  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");

  const [{ data: invites }, { data: homes }] = await Promise.all([
    supabase.from("agent_invites").select("*").eq("agent_id", session.profile.id).order("created_at", { ascending: false }),
    supabase.from("homes").select("*").eq("agent_id", session.profile.id).order("created_at", { ascending: false }),
  ]);

  const ownerIds = [...new Set((homes ?? []).map((home) => home.owner_id))];
  const { data: owners } = ownerIds.length
    ? await supabase.from("profiles").select("*").in("id", ownerIds)
    : { data: [] };

  const ownerMap = new Map((owners ?? []).map((owner) => [owner.id, owner as Profile]));
  const broadcasts = await loadBroadcasts();

  return {
    profile: session.profile,
    invites: (invites ?? []) as AgentInvite[],
    clients: ((homes ?? []) as Home[]).map((home) => ({
      home: withHomeDefaults(home)!,
      owner: ownerMap.get(home.owner_id) ?? null,
    })),
    messages: [],
    broadcasts,
    partners: TRUSTED_PARTNERS,
  };
}

export async function loadLenderBundle(): Promise<LenderBundle> {
  if (isDemoSession()) {
    const demo = readDemoState();
    if (!demo) throw new Error("Demo session missing.");
    return {
      profile: demo.profile,
      clients: demo.clients,
      inquiries: demo.inquiries,
      messages: demo.messages,
      broadcasts: demo.broadcasts,
    };
  }

  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");
  return {
    profile: session.profile,
    clients: [],
    inquiries: [],
    messages: [],
    broadcasts: await loadBroadcasts(),
  };
}

export async function completeHomeownerOnboarding(input: {
  fullName: string;
  phone: string;
  homeName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  yearBuilt: number | null;
  sqft: number | null;
  homeType: string;
  enabledKeys: string[];
  estimatedValue?: number | null;
  purchasePrice?: number | null;
  mortgageBalance?: number | null;
  interestRate?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
}) {
  const enabled = new Set(input.enabledKeys);
  const extras: Partial<Home> = {
    estimated_value: input.estimatedValue ?? 487200,
    purchase_price: input.purchasePrice ?? null,
    mortgage_balance: input.mortgageBalance ?? null,
    interest_rate: input.interestRate ?? null,
    bedrooms: input.bedrooms ?? null,
    bathrooms: input.bathrooms ?? null,
  };

  if (isDemoSession()) {
    mutateDemo((state) => {
      const homeId = state.home?.id ?? newDemoId();
      const home: Home = {
        id: homeId,
        owner_id: state.profile.id,
        agent_id: state.home?.agent_id ?? state.agent?.id ?? null,
        name: input.homeName,
        address: input.address,
        city: input.city,
        state: input.state,
        zip: input.zip,
        year_built: input.yearBuilt,
        sqft: input.sqft,
        home_type: input.homeType,
        created_at: state.home?.created_at ?? new Date().toISOString(),
        ...extras,
      };
      const systems: HomeSystem[] = HOME_SYSTEMS.map((item) => ({
        id: `sys-${item.key}`,
        home_id: homeId,
        system_key: item.key,
        name: item.name,
        category: item.category,
        enabled: enabled.has(item.key),
        install_year: input.yearBuilt,
        brand: null,
        model: null,
        notes: null,
        is_custom: false,
        created_at: new Date().toISOString(),
      }));
      const tasks: MaintenanceTask[] = templatesForSystems(input.enabledKeys).map((template) => {
        const system = systems.find((row) => row.system_key === template.systemKey)!;
        return withComputedStatus({
          id: newDemoId(),
          home_id: homeId,
          system_id: system.id,
          title: template.title,
          description: template.description,
          season: template.season,
          frequency: template.frequency,
          due_date: addDays(template.dueInDays),
          status: "upcoming",
          completed_at: null,
          completed_notes: null,
          created_at: new Date().toISOString(),
        });
      });
      return {
        ...state,
        profile: {
          ...state.profile,
          full_name: input.fullName,
          phone: input.phone,
          onboarding_completed: true,
        },
        home,
        homes: [home, ...(state.homes ?? []).filter((item) => item.id !== home.id)],
        activeHomeId: home.id,
        systems: [...systems, ...(state.systems ?? []).filter((item) => item.home_id !== homeId)],
        tasks: [...tasks, ...(state.tasks ?? []).filter((item) => item.home_id !== homeId)],
      };
    });
    writeActiveHomeId(readDemoState()?.home?.id ?? null);
    return;
  }

  const supabase = requireSupabase();
  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");

  await supabase
    .from("profiles")
    .update({
      full_name: input.fullName,
      phone: input.phone,
      onboarding_completed: true,
    })
    .eq("id", session.profile.id);

  const { data: existingHomes } = await supabase.from("homes").select("*").eq("owner_id", session.profile.id).limit(1);

  let home = (existingHomes?.[0] as Home | undefined) ?? null;
  const homePatch = {
    name: input.homeName,
    address: input.address,
    city: input.city,
    state: input.state,
    zip: input.zip,
    year_built: input.yearBuilt,
    sqft: input.sqft,
    home_type: input.homeType,
    ...extras,
  };

  if (home) {
    const { data, error } = await supabase.from("homes").update(homePatch).eq("id", home.id).select("*").single();
    if (error) {
      const { data: fallback } = await supabase
        .from("homes")
        .update({
          name: input.homeName,
          address: input.address,
          city: input.city,
          state: input.state,
          zip: input.zip,
          year_built: input.yearBuilt,
          sqft: input.sqft,
          home_type: input.homeType,
        })
        .eq("id", home.id)
        .select("*")
        .single();
      home = (fallback as Home) ?? home;
      writeHomeExtras(home.id, extras);
    } else {
      home = data as Home;
    }
  } else {
    const { data, error } = await supabase
      .from("homes")
      .insert({ owner_id: session.profile.id, ...homePatch })
      .select("*")
      .single();
    if (error) {
      const inserted = await supabase
        .from("homes")
        .insert({
          owner_id: session.profile.id,
          name: input.homeName,
          address: input.address,
          city: input.city,
          state: input.state,
          zip: input.zip,
          year_built: input.yearBuilt,
          sqft: input.sqft,
          home_type: input.homeType,
        })
        .select("*")
        .single();
      if (inserted.error) throw inserted.error;
      home = inserted.data as Home;
      writeHomeExtras(home.id, extras);
    } else {
      home = data as Home;
    }
  }

  await supabase.from("home_systems").delete().eq("home_id", home.id);
  const systemRows = HOME_SYSTEMS.map((item) => ({
    home_id: home!.id,
    system_key: item.key,
    name: item.name,
    category: item.category,
    enabled: enabled.has(item.key),
    is_custom: false,
  }));
  const { data: insertedSystems, error: systemError } = await supabase.from("home_systems").insert(systemRows).select("*");
  if (systemError) throw systemError;

  await supabase.from("maintenance_tasks").delete().eq("home_id", home.id).neq("status", "completed");
  const systemByKey = new Map((insertedSystems as HomeSystem[]).map((row) => [row.system_key, row]));
  const taskRows = templatesForSystems(input.enabledKeys).map((template) => {
    const due = addDays(template.dueInDays);
    return {
      home_id: home!.id,
      system_id: systemByKey.get(template.systemKey)?.id ?? null,
      title: template.title,
      description: template.description,
      season: template.season,
      frequency: template.frequency,
      due_date: due,
      status: withComputedStatus({
        id: "tmp",
        home_id: home!.id,
        system_id: null,
        title: template.title,
        description: template.description,
        season: template.season,
        frequency: template.frequency,
        due_date: due,
        status: "upcoming",
        completed_at: null,
        completed_notes: null,
        created_at: new Date().toISOString(),
      }).status,
    };
  });
  if (taskRows.length) {
    const { error } = await supabase.from("maintenance_tasks").insert(taskRows);
    if (error) throw error;
  }

  const inviteToken = getPendingInviteToken();
  if (inviteToken) {
    await supabase.rpc("accept_agent_invite", { p_token: inviteToken, p_home_id: home.id });
    setPendingInviteToken(null);
  }
}

export async function completeAgentOnboarding(input: { fullName: string; company: string; phone: string }) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      profile: {
        ...state.profile,
        full_name: input.fullName,
        company: input.company,
        phone: input.phone,
        onboarding_completed: true,
      },
    }));
    return;
  }

  const supabase = requireSupabase();
  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: input.fullName,
      company: input.company,
      phone: input.phone,
      onboarding_completed: true,
    })
    .eq("id", session.profile.id);
  if (error) throw error;
}

export async function completeLenderOnboarding(input: { fullName: string; company: string; phone: string }) {
  return completeAgentOnboarding(input);
}

export async function markTaskDone(
  taskId: string,
  notes: string,
  extras?: { completedAt?: string; cost?: number | null },
) {
  const completedAt = extras?.completedAt ? new Date(extras.completedAt).toISOString() : new Date().toISOString();
  const cost = extras?.cost ?? null;

  if (isDemoSession()) {
    mutateDemo((state) => {
      const task = state.tasks.find((item) => item.id === taskId);
      if (!task) return state;
      const updated = state.tasks.map((item) =>
        item.id === taskId
          ? {
              ...item,
              status: "completed" as const,
              completed_at: completedAt,
              completed_notes: notes || null,
              completed_cost: cost,
            }
          : item,
      );
      const interval = daysFromFrequency(task.frequency);
      if (interval && task.system_id) {
        updated.push(
          withComputedStatus({
            ...task,
            id: newDemoId(),
            due_date: addDays(interval),
            status: "upcoming",
            completed_at: null,
            completed_notes: null,
            completed_cost: null,
            created_at: completedAt,
          }),
        );
      }
      return { ...state, tasks: updated };
    });
    return;
  }

  const supabase = requireSupabase();
  const { data: task, error } = await supabase.from("maintenance_tasks").select("*").eq("id", taskId).single();
  if (error) throw error;
  const patch: Record<string, unknown> = {
    status: "completed",
    completed_at: completedAt,
    completed_notes: notes || null,
    completed_cost: cost,
  };
  const { error: updateError } = await supabase.from("maintenance_tasks").update(patch).eq("id", taskId);
  if (updateError) {
    const { error: fallbackError } = await supabase
      .from("maintenance_tasks")
      .update({
        status: "completed",
        completed_at: completedAt,
        completed_notes: notes || null,
      })
      .eq("id", taskId);
    if (fallbackError) throw fallbackError;
  }

  const interval = daysFromFrequency(task.frequency);
  if (interval) {
    await supabase.from("maintenance_tasks").insert({
      home_id: task.home_id,
      system_id: task.system_id,
      title: task.title,
      description: task.description,
      season: task.season,
      frequency: task.frequency,
      due_date: addDays(interval),
      status: "upcoming",
    });
  }
}

export async function addCustomTask(input: {
  homeId: string;
  systemId: string | null;
  title: string;
  description: string;
  dueDate: string;
  frequency: string;
  season: string;
}) {
  const status = withComputedStatus({
    id: "tmp",
    home_id: input.homeId,
    system_id: input.systemId,
    title: input.title,
    description: input.description,
    season: input.season,
    frequency: input.frequency,
    due_date: input.dueDate,
    status: "upcoming",
    completed_at: null,
    completed_notes: null,
    created_at: new Date().toISOString(),
  }).status;

  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      tasks: [
        {
          id: newDemoId(),
          home_id: input.homeId,
          system_id: input.systemId,
          title: input.title,
          description: input.description,
          season: input.season,
          frequency: input.frequency,
          due_date: input.dueDate,
          status,
          completed_at: null,
          completed_notes: null,
          created_at: new Date().toISOString(),
        },
        ...state.tasks,
      ],
    }));
    return;
  }

  const supabase = requireSupabase();
  const { error } = await supabase.from("maintenance_tasks").insert({
    home_id: input.homeId,
    system_id: input.systemId,
    title: input.title,
    description: input.description,
    season: input.season,
    frequency: input.frequency,
    due_date: input.dueDate,
    status,
  });
  if (error) throw error;
}

export async function toggleSystem(systemId: string, enabled: boolean) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      systems: state.systems.map((system) => (system.id === systemId ? { ...system, enabled } : system)),
    }));
    return;
  }
  const supabase = requireSupabase();
  const { error } = await supabase.from("home_systems").update({ enabled }).eq("id", systemId);
  if (error) throw error;
}

export async function updateSystemDetails(
  systemId: string,
  patch: Partial<Pick<HomeSystem, "brand" | "model" | "install_year" | "notes" | "photos" | "details">>,
) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      systems: state.systems.map((system) => (system.id === systemId ? { ...system, ...patch } : system)),
    }));
    return;
  }
  const supabase = requireSupabase();
  const { error } = await supabase.from("home_systems").update(patch).eq("id", systemId);
  if (error) {
    const core = {
      brand: patch.brand,
      model: patch.model,
      install_year: patch.install_year,
      notes: patch.notes,
    };
    const cleaned = Object.fromEntries(Object.entries(core).filter(([, value]) => value !== undefined));
    if (Object.keys(cleaned).length) {
      await supabase.from("home_systems").update(cleaned).eq("id", systemId);
    }
    mutateFallback((state) => ({
      ...state,
      photos: patch.photos ? { ...state.photos, [systemId]: patch.photos } : state.photos,
      details: patch.details ? { ...state.details, [systemId]: patch.details } : state.details,
    }));
  }
}

export async function addAppliance(input: Omit<Appliance, "id" | "created_at">) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      appliances: [{ ...input, id: newDemoId(), created_at: new Date().toISOString() }, ...state.appliances],
    }));
    return;
  }
  const supabase = requireSupabase();
  const { error } = await supabase.from("appliances").insert(input);
  if (error) throw error;
}

export async function updateHome(homeId: string, patch: Partial<Home>) {
  const normalized: Partial<Home> = {
    ...patch,
    name: patch.name ?? patch.nickname ?? undefined,
    nickname: patch.nickname ?? patch.name ?? undefined,
    loan_term: patch.loan_term_years ?? patch.loan_term,
    loan_term_years: patch.loan_term_years ?? patch.loan_term,
    origination_date: patch.loan_origination_date ?? patch.origination_date,
    loan_origination_date: patch.loan_origination_date ?? patch.origination_date,
    property_tax: patch.annual_property_tax ?? patch.property_tax,
    annual_property_tax: patch.annual_property_tax ?? patch.property_tax,
    insurance: patch.annual_insurance ?? patch.insurance,
    annual_insurance: patch.annual_insurance ?? patch.insurance,
  };
  if (isDemoSession()) {
    mutateDemo((state) => {
      const homes = (state.homes?.length ? state.homes : state.home ? [state.home] : []).map((item) =>
        item.id === homeId ? { ...item, ...normalized } : item,
      );
      const home = homes.find((item) => item.id === (state.activeHomeId ?? state.home?.id)) ?? homes[0] ?? null;
      return { ...state, homes, home };
    });
    return;
  }
  const supabase = requireSupabase();
  const { error } = await supabase.from("homes").update(normalized).eq("id", homeId);
  if (error) {
    const core: Partial<Home> = {
      name: normalized.name,
      address: normalized.address,
      city: normalized.city,
      state: normalized.state,
      zip: normalized.zip,
      year_built: normalized.year_built,
      sqft: normalized.sqft,
      home_type: normalized.home_type,
    };
    const cleaned = Object.fromEntries(Object.entries(core).filter(([, value]) => value !== undefined));
    if (Object.keys(cleaned).length) {
      await supabase.from("homes").update(cleaned).eq("id", homeId);
    }
    writeHomeExtras(homeId, normalized);
  }
}

export async function updateProfile(patch: Partial<Profile>) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      profile: { ...state.profile, ...patch },
    }));
    return;
  }
  const supabase = requireSupabase();
  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");
  const { error } = await supabase.from("profiles").update(patch).eq("id", session.profile.id);
  if (error) throw error;
}

export async function createAgentInvite(input: {
  homeownerName: string;
  homeownerEmail: string;
  homeAddress: string;
}): Promise<AgentInvite> {
  if (isDemoSession()) {
    const invite: AgentInvite = {
      id: newDemoId(),
      agent_id: readDemoState()?.profile.id ?? "demo-agent",
      homeowner_name: input.homeownerName,
      homeowner_email: input.homeownerEmail,
      home_address: input.homeAddress,
      invite_token: newDemoInviteToken(),
      status: "pending",
      created_at: new Date().toISOString(),
    };
    mutateDemo((state) => ({ ...state, invites: [invite, ...state.invites] }));
    return invite;
  }

  const supabase = requireSupabase();
  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");
  const { data, error } = await supabase
    .from("agent_invites")
    .insert({
      agent_id: session.profile.id,
      homeowner_name: input.homeownerName,
      homeowner_email: input.homeownerEmail,
      home_address: input.homeAddress,
      invite_token: createInviteToken(),
      status: "pending",
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as AgentInvite;
}

export async function previewInvite(token: string): Promise<InvitePreview | null> {
  if (!token) return null;
  if (isSupabaseConfigured()) {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_invite_by_token", { p_token: token });
      if (!error && data?.[0]) return data[0] as InvitePreview;
    } catch {
      // Fall through to demo lookup so invite links still work offline.
    }
  }
  return lookupDemoInvite(token);
}

export async function addHomePartner(input: { homeId: string; name: string; category: string; phone: string; notes: string }) {
  const partner: Partner = {
    id: newDemoId(),
    name: input.name,
    category: input.category,
    initials: input.name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
    phone: input.phone,
    website: "",
    rating: 0,
    reviews: 0,
    discount: null,
    meta: `${input.category} · Added by me`,
    about: input.notes,
    endorsement: null,
    addedByMe: true,
  };

  if (isDemoSession()) {
    mutateDemo((state) => ({ ...state, partners: [...state.partners, partner] }));
    return partner;
  }

  try {
    const supabase = requireSupabase();
    await supabase.from("home_partners").insert({
      home_id: input.homeId,
      name: input.name,
      category: input.category,
      phone: input.phone,
      notes: input.notes,
    });
  } catch {
    // Optional table may not exist yet.
  }
  return partner;
}

export async function requestPartnerQuote(input: { homeId: string; partnerName: string; message: string }) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      inquiries: [
        {
          id: newDemoId(),
          name: state.profile.full_name || "Homeowner",
          initials: "ME",
          type: "Contractor",
          detail: `${input.partnerName}: ${input.message}`,
          status: "new",
          created_at: new Date().toISOString(),
        },
        ...state.inquiries,
      ],
    }));
    return;
  }
  try {
    const supabase = requireSupabase();
    const session = await getSessionInfo();
    await supabase.from("partner_inquiries").insert({
      home_id: input.homeId,
      requester_id: session.profile?.id,
      partner_name: input.partnerName,
      message: input.message,
      status: "new",
    });
  } catch {
    // Optional table may not exist yet.
  }
}

export async function sendThreadReply(threadId: string, body: string) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      messages: state.messages.map((thread) =>
        thread.id === threadId
          ? {
              ...thread,
              unread: false,
              preview: body,
              messages: [...thread.messages, { from: "me", body, at: "Just now" }],
            }
          : thread,
      ),
    }));
    return;
  }
  try {
    const supabase = requireSupabase();
    const session = await getSessionInfo();
    await supabase.from("messages").insert({
      sender_id: session.profile?.id,
      thread_key: threadId,
      body,
    });
  } catch {
    // Optional table may not exist yet.
  }
}

export async function sendBroadcast(input: { title: string; body: string; audience: string }) {
  const item: Broadcast = {
    id: newDemoId(),
    title: input.title,
    body: input.body,
    audience: input.audience,
    status: "sent",
    created_at: new Date().toISOString(),
  };
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      broadcasts: [item, ...state.broadcasts],
      posts: [{ id: item.id, text: item.body, time: "Just now" }, ...state.posts],
    }));
    return item;
  }
  try {
    const supabase = requireSupabase();
    const session = await getSessionInfo();
    const { data } = await supabase
      .from("broadcasts")
      .insert({
        author_id: session.profile?.id,
        title: input.title,
        body: input.body,
        audience: input.audience,
        status: "sent",
      })
      .select("*")
      .single();
    return (data as Broadcast) ?? item;
  } catch {
    return item;
  }
}

export async function updateInquiryStatus(id: string, status: Inquiry["status"]) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      inquiries: state.inquiries.map((item) => (item.id === id ? { ...item, status } : item)),
    }));
  }
}

export function destinationForProfile(profile: Profile | null): string {
  if (!profile) return "/login";
  if (!profile.onboarding_completed) return "/onboarding";
  if (profile.role === "agent") return "/agent";
  if (profile.role === "lender") return "/lender";
  return "/dashboard";
}

export function currentDemoRole() {
  return getDemoRole();
}

export async function switchActiveProperty(homeId: string) {
  writeActiveHomeId(homeId);
  if (isDemoSession()) {
    mutateDemo((state) => {
      const homes = state.homes?.length ? state.homes : state.home ? [state.home] : [];
      const home = homes.find((item) => item.id === homeId) ?? state.home;
      return { ...state, activeHomeId: homeId, home };
    });
  }
}

export async function addProperty(input: {
  address: string;
  cityState: string;
  nickname: string;
  propertyType: PropertyType;
}): Promise<Home> {
  const [cityPart, statePart] = input.cityState.split(",").map((part) => part.trim());
  const city = cityPart || input.cityState;
  const stateCode = statePart || "";
  const nickname = input.nickname.trim() || input.address;
  const now = new Date().toISOString();

  if (isDemoSession()) {
    const demo = readDemoState();
    if (!demo) throw new Error("Demo session missing.");
    const home: Home = {
      id: newDemoId(),
      owner_id: demo.profile.id,
      agent_id: demo.agent?.id ?? null,
      name: nickname,
      nickname,
      address: input.address,
      city,
      state: stateCode,
      zip: "",
      year_built: null,
      sqft: null,
      home_type: "Single family",
      created_at: now,
      estimated_value: 350000,
      purchase_price: 320000,
      mortgage_balance: 240000,
      interest_rate: 6.1,
      monthly_payment: 1450,
      bedrooms: 3,
      bathrooms: 2,
      lot_size: "0.15 acres",
      lender_name: "First National Bank",
      loan_term: 30,
      loan_term_years: 30,
      origination_date: null,
      property_tax: 1800,
      insurance: 900,
      property_type: input.propertyType,
      invite_code: demo.inviteCode || DEFAULT_INVITE_CODE,
      agent_connected: demo.agentConnected,
      lender_connected: demo.lenderConnected,
    };
    const enabled = new Set(HOME_SYSTEMS.filter((item) => item.defaultEnabled).map((item) => item.key));
    const systems: HomeSystem[] = HOME_SYSTEMS.map((item) => ({
      id: newDemoId(),
      home_id: home.id,
      system_key: item.key,
      name: item.name,
      category: item.category,
      enabled: enabled.has(item.key),
      install_year: null,
      brand: null,
      model: null,
      notes: null,
      is_custom: false,
      created_at: now,
      photos: [],
      details: {},
    }));
    const tasks: MaintenanceTask[] = templatesForSystems([...enabled]).map((template) => {
      const system = systems.find((row) => row.system_key === template.systemKey)!;
      return withComputedStatus({
        id: newDemoId(),
        home_id: home.id,
        system_id: system.id,
        title: template.title,
        description: template.description,
        season: template.season,
        frequency: template.frequency,
        due_date: addDays(template.dueInDays),
        status: "upcoming",
        completed_at: null,
        completed_notes: null,
        created_at: now,
      });
    });
    const docs: HomeDocument[] = [
      {
        id: newDemoId(),
        home_id: home.id,
        name: "Home Inspection Report",
        category: "Inspection",
        file_name: "inspection.pdf",
        file_size: "Pending",
        mime_type: "application/pdf",
        uploaded_at: now,
        notes: "Add after move-in",
        created_at: now,
      },
      {
        id: newDemoId(),
        home_id: home.id,
        name: "Closing Disclosure",
        category: "Closing",
        file_name: "closing.pdf",
        file_size: "Pending",
        mime_type: "application/pdf",
        uploaded_at: now,
        notes: "Add after closing",
        created_at: now,
      },
      {
        id: newDemoId(),
        home_id: home.id,
        name: "Homeowners Insurance",
        category: "Insurance",
        file_name: "insurance.pdf",
        file_size: "Pending",
        mime_type: "application/pdf",
        uploaded_at: now,
        notes: "Add policy declarations",
        created_at: now,
      },
    ];
    mutateDemo((state) => ({
      ...state,
      homes: [...(state.homes ?? []), home],
      home,
      activeHomeId: home.id,
      systems: [...state.systems, ...systems],
      tasks: [...state.tasks, ...tasks],
      documents: [...docs, ...(state.documents ?? [])],
    }));
    writeActiveHomeId(home.id);
    return home;
  }

  const supabase = requireSupabase();
  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");
  const payload = {
    owner_id: session.profile.id,
    name: nickname,
    nickname,
    address: input.address,
    city,
    state: stateCode,
    home_type: "Single family",
    property_type: input.propertyType,
    invite_code: DEFAULT_INVITE_CODE,
  };
  let home: Home | null = null;
  const inserted = await supabase.from("homes").insert(payload).select("*").single();
  if (inserted.error) {
    const fallbackInsert = await supabase
      .from("homes")
      .insert({
        owner_id: session.profile.id,
        name: nickname,
        address: input.address,
        city,
        state: stateCode,
        home_type: "Single family",
      })
      .select("*")
      .single();
    if (fallbackInsert.error) {
      home = {
        id: newDemoId(),
        owner_id: session.profile.id,
        agent_id: null,
        name: nickname,
        nickname,
        address: input.address,
        city,
        state: stateCode,
        zip: null,
        year_built: null,
        sqft: null,
        home_type: "Single family",
        created_at: now,
        property_type: input.propertyType,
      };
      mutateFallback((state) => ({ ...state, extraHomes: [...state.extraHomes, home!] }));
    } else {
      home = fallbackInsert.data as Home;
      writeHomeExtras(home.id, { nickname, property_type: input.propertyType });
    }
  } else {
    home = inserted.data as Home;
  }

  if (!home) throw new Error("Could not add property.");
  await seedHomeSystemsAndTasks(home.id);
  writeActiveHomeId(home.id);
  return withHomeDefaults(home)!;
}

async function seedHomeSystemsAndTasks(homeId: string) {
  try {
    const supabase = requireSupabase();
    const enabled = HOME_SYSTEMS.filter((item) => item.defaultEnabled);
    const systemRows = HOME_SYSTEMS.map((item) => ({
      home_id: homeId,
      system_key: item.key,
      name: item.name,
      category: item.category,
      enabled: item.defaultEnabled,
      is_custom: false,
    }));
    const { data: insertedSystems } = await supabase.from("home_systems").insert(systemRows).select("*");
    const systemByKey = new Map(((insertedSystems ?? []) as HomeSystem[]).map((row) => [row.system_key, row]));
    const taskRows = templatesForSystems(enabled.map((item) => item.key)).map((template) => ({
      home_id: homeId,
      system_id: systemByKey.get(template.systemKey)?.id ?? null,
      title: template.title,
      description: template.description,
      season: template.season,
      frequency: template.frequency,
      due_date: addDays(template.dueInDays),
      status: "upcoming",
    }));
    if (taskRows.length) await supabase.from("maintenance_tasks").insert(taskRows);
  } catch {
    // Fallback homes still work locally if seeding fails.
  }
}

export async function inviteMember(input: {
  name: string;
  email: string;
  homeId: string;
  role: MemberRole;
  accessExpires?: string | null;
}): Promise<SharedAccessMember> {
  const session = await getSessionInfo();
  const ownerId = session.profile?.id ?? "demo-homeowner";
  const member: SharedAccessMember = {
    id: newDemoId(),
    owner_id: ownerId,
    home_id: input.homeId,
    name: input.name,
    email: input.email,
    role: input.role,
    status: "pending",
    joined_at: null,
    access_expires: input.accessExpires || null,
    lease_note: input.accessExpires ? `Expires ${input.accessExpires}` : null,
    created_at: new Date().toISOString(),
    ...defaultsForRole(input.role),
  };
  if (isDemoSession()) {
    mutateDemo((state) => ({ ...state, members: [member, ...(state.members ?? [])] }));
    return member;
  }
  try {
    const supabase = requireSupabase();
    const { data, error } = await supabase.from("shared_access_members").insert(member).select("*").single();
    if (error) throw error;
    return data as SharedAccessMember;
  } catch {
    mutateFallback((state) => ({ ...state, members: [member, ...state.members] }));
    return member;
  }
}

export async function updateMember(id: string, patch: Partial<SharedAccessMember>) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      members: (state.members ?? []).map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
    return;
  }
  try {
    const supabase = requireSupabase();
    const { error } = await supabase.from("shared_access_members").update(patch).eq("id", id);
    if (error) throw error;
  } catch {
    mutateFallback((state) => ({
      ...state,
      members: state.members.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  }
}

export async function resendMemberInvite(id: string) {
  await updateMember(id, { status: "pending" });
}

export async function cancelMemberInvite(id: string) {
  await updateMember(id, { status: "cancelled" });
}

export async function removeMember(id: string) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      members: (state.members ?? []).filter((item) => item.id !== id),
    }));
    return;
  }
  try {
    const supabase = requireSupabase();
    const { error } = await supabase.from("shared_access_members").delete().eq("id", id);
    if (error) throw error;
  } catch {
    mutateFallback((state) => ({ ...state, members: state.members.filter((item) => item.id !== id) }));
  }
}

export async function addDocument(input: {
  homeId: string;
  name: string;
  category?: string;
  fileName?: string;
  fileSize?: string;
  mimeType?: string;
}): Promise<HomeDocument> {
  const doc: HomeDocument = {
    id: newDemoId(),
    home_id: input.homeId,
    name: input.name,
    category: input.category ?? "Other",
    file_name: input.fileName ?? `${input.name}.pdf`,
    file_size: input.fileSize ?? "Uploaded",
    mime_type: input.mimeType ?? "application/pdf",
    uploaded_at: new Date().toISOString(),
    notes: "Just uploaded",
    created_at: new Date().toISOString(),
  };
  if (isDemoSession()) {
    mutateDemo((state) => ({ ...state, documents: [doc, ...(state.documents ?? [])] }));
    return doc;
  }
  try {
    const supabase = requireSupabase();
    const { data, error } = await supabase.from("home_documents").insert(doc).select("*").single();
    if (error) throw error;
    return data as HomeDocument;
  } catch {
    mutateFallback((state) => ({ ...state, documents: [doc, ...state.documents] }));
    return doc;
  }
}

export async function addServiceLog(input: {
  homeId: string;
  systemId: string;
  title: string;
  notes?: string;
  serviceDate?: string;
  cost?: number | null;
  kind: ServiceKind;
}): Promise<ServiceLog> {
  const log: ServiceLog = {
    id: newDemoId(),
    home_id: input.homeId,
    system_id: input.systemId,
    title: input.title,
    notes: input.notes ?? null,
    service_date: input.serviceDate ?? new Date().toISOString().slice(0, 10),
    cost: input.cost ?? null,
    kind: input.kind,
    created_at: new Date().toISOString(),
  };
  if (isDemoSession()) {
    mutateDemo((state) => ({ ...state, serviceLogs: [log, ...(state.serviceLogs ?? [])] }));
    return log;
  }
  try {
    const supabase = requireSupabase();
    const { data, error } = await supabase.from("system_service_logs").insert(log).select("*").single();
    if (error) throw error;
    return data as ServiceLog;
  } catch {
    mutateFallback((state) => ({ ...state, serviceLogs: [log, ...state.serviceLogs] }));
    return log;
  }
}

export async function updateServiceLog(id: string, patch: Partial<ServiceLog>) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      serviceLogs: (state.serviceLogs ?? []).map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
    return;
  }
  try {
    const supabase = requireSupabase();
    const { error } = await supabase.from("system_service_logs").update(patch).eq("id", id);
    if (error) throw error;
  } catch {
    mutateFallback((state) => ({
      ...state,
      serviceLogs: state.serviceLogs.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  }
}

export async function deleteServiceLog(id: string) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      serviceLogs: (state.serviceLogs ?? []).filter((item) => item.id !== id),
    }));
    return;
  }
  try {
    const supabase = requireSupabase();
    const { error } = await supabase.from("system_service_logs").delete().eq("id", id);
    if (error) throw error;
  } catch {
    mutateFallback((state) => ({ ...state, serviceLogs: state.serviceLogs.filter((item) => item.id !== id) }));
  }
}

export async function resetSystemSchedule(homeId: string, systemId: string, systemKey: string) {
  const templates = templatesForSystems([systemKey]);
  if (isDemoSession()) {
    mutateDemo((state) => {
      const kept = state.tasks.filter((task) => !(task.system_id === systemId && task.status !== "completed"));
      const restored = templates.map((template) =>
        withComputedStatus({
          id: newDemoId(),
          home_id: homeId,
          system_id: systemId,
          title: template.title,
          description: template.description,
          season: template.season,
          frequency: template.frequency,
          due_date: addDays(template.dueInDays),
          status: "upcoming",
          completed_at: null,
          completed_notes: null,
          created_at: new Date().toISOString(),
        }),
      );
      return { ...state, tasks: [...kept, ...restored] };
    });
    return;
  }
  const supabase = requireSupabase();
  await supabase.from("maintenance_tasks").delete().eq("system_id", systemId).neq("status", "completed");
  const rows = templates.map((template) => ({
    home_id: homeId,
    system_id: systemId,
    title: template.title,
    description: template.description,
    season: template.season,
    frequency: template.frequency,
    due_date: addDays(template.dueInDays),
    status: "upcoming",
  }));
  if (rows.length) await supabase.from("maintenance_tasks").insert(rows);
}

export async function setAgentConnected(connected: boolean, toftId?: string) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      agentConnected: connected,
      agent: connected
        ? state.agent ?? {
            id: "demo-agent",
            email: "james@monroerealty.com",
            full_name: "James Monroe",
            role: "agent",
            company: "Monroe Realty Group",
            phone: "801-555-0199",
            onboarding_completed: true,
            created_at: new Date().toISOString(),
          }
        : state.agent,
    }));
    return;
  }
  const bundle = await loadHomeownerBundle();
  if (!bundle.home) return;
  await updateHome(bundle.home.id, { agent_connected: connected });
  mutateFallback((state) => ({
    ...state,
    connections: {
      ...state.connections,
      [bundle.home!.id]: { ...state.connections[bundle.home!.id], agentConnected: connected },
    },
  }));
  if (connected && toftId) {
    try {
      const supabase = requireSupabase();
      const { data } = await supabase.from("profiles").select("*").eq("role", "agent").limit(1).maybeSingle();
      if (data) await updateHome(bundle.home.id, { agent_id: (data as Profile).id, agent_connected: true });
    } catch {
      // Connecting by Toft ID still updates local connection state.
    }
  }
}

export async function setLenderConnected(connected: boolean, toftId?: string) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      lenderConnected: connected,
      lender: connected ? state.lender ?? DEFAULT_LENDER : state.lender,
    }));
    return;
  }
  const bundle = await loadHomeownerBundle();
  if (!bundle.home) return;
  await updateHome(bundle.home.id, {
    lender_connected: connected,
    lender_toft_id: toftId || bundle.home.lender_toft_id || DEFAULT_LENDER.toft_id,
  });
  mutateFallback((state) => ({
    ...state,
    connections: {
      ...state.connections,
      [bundle.home!.id]: {
        ...state.connections[bundle.home!.id],
        lenderConnected: connected,
        lenderToftId: toftId,
      },
    },
  }));
}

export async function requestRefinanceQuote(message: string) {
  const bundle = await loadHomeownerBundle();
  if (!bundle.home) return;
  await requestPartnerQuote({
    homeId: bundle.home.id,
    partnerName: bundle.lender?.name ?? "Rachel Barnes",
    message,
  });
}

export type { MessageThread };
