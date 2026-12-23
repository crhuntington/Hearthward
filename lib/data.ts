import { HOME_SYSTEMS, templatesForSystems } from "@/lib/catalog";
import { addDays, daysFromFrequency, withComputedStatus } from "@/lib/dates";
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
} from "@/lib/demo-store";
import { createInviteToken } from "@/lib/ids";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type {
  AgentBundle,
  AgentInvite,
  Appliance,
  Home,
  HomeownerBundle,
  HomeSystem,
  InvitePreview,
  MaintenanceTask,
  Profile,
  Role,
} from "@/lib/types";

export type SessionInfo = {
  mode: "demo" | "supabase" | "anonymous";
  profile: Profile | null;
};

function requireSupabase() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured. Try demo mode, or add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  }
  return createClient();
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

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", data.user.id)
    .maybeSingle();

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

export function enterDemo(role: "homeowner" | "agent") {
  startDemoSession(role);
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

export async function loadHomeownerBundle(): Promise<HomeownerBundle> {
  if (isDemoSession()) {
    const demo = readDemoState();
    if (!demo) throw new Error("Demo session missing.");
    return {
      profile: demo.profile,
      home: demo.home,
      systems: demo.systems,
      tasks: demo.tasks.map((task) => withComputedStatus(task)),
      appliances: demo.appliances,
      agent: demo.agent,
    };
  }

  const supabase = requireSupabase();
  const session = await getSessionInfo();
  if (!session.profile) throw new Error("Not signed in.");

  const { data: homes } = await supabase
    .from("homes")
    .select("*")
    .eq("owner_id", session.profile.id)
    .order("created_at", { ascending: true })
    .limit(1);

  const home = (homes?.[0] as Home | undefined) ?? null;
  if (!home) {
    return {
      profile: session.profile,
      home: null,
      systems: [],
      tasks: [],
      appliances: [],
      agent: null,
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

  return {
    profile: session.profile,
    home,
    systems: (systems ?? []) as HomeSystem[],
    tasks: ((tasks ?? []) as MaintenanceTask[]).map((task) => withComputedStatus(task)),
    appliances: (appliances ?? []) as Appliance[],
    agent: (agentResult.data as Profile | null) ?? null,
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

  return {
    profile: session.profile,
    invites: (invites ?? []) as AgentInvite[],
    clients: ((homes ?? []) as Home[]).map((home) => ({
      home,
      owner: ownerMap.get(home.owner_id) ?? null,
    })),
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
}) {
  const enabled = new Set(input.enabledKeys);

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
        systems,
        tasks,
      };
    });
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

  const { data: existingHomes } = await supabase
    .from("homes")
    .select("*")
    .eq("owner_id", session.profile.id)
    .limit(1);

  let home = (existingHomes?.[0] as Home | undefined) ?? null;
  if (home) {
    const { data } = await supabase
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
    home = data as Home;
  } else {
    const { data, error } = await supabase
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
    if (error) throw error;
    home = data as Home;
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
  const { data: insertedSystems, error: systemError } = await supabase
    .from("home_systems")
    .insert(systemRows)
    .select("*");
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

export async function completeAgentOnboarding(input: {
  fullName: string;
  company: string;
  phone: string;
}) {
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

export async function markTaskDone(taskId: string, notes: string) {
  const completedAt = new Date().toISOString();

  if (isDemoSession()) {
    mutateDemo((state) => {
      const task = state.tasks.find((item) => item.id === taskId);
      if (!task) return state;
      const updated = state.tasks.map((item) =>
        item.id === taskId
          ? { ...item, status: "completed" as const, completed_at: completedAt, completed_notes: notes || null }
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
  const { error: updateError } = await supabase
    .from("maintenance_tasks")
    .update({
      status: "completed",
      completed_at: completedAt,
      completed_notes: notes || null,
    })
    .eq("id", taskId);
  if (updateError) throw updateError;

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
  patch: Partial<Pick<HomeSystem, "brand" | "model" | "install_year" | "notes">>,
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
  if (error) throw error;
}

export async function addAppliance(input: Omit<Appliance, "id" | "created_at">) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      appliances: [
        { ...input, id: newDemoId(), created_at: new Date().toISOString() },
        ...state.appliances,
      ],
    }));
    return;
  }
  const supabase = requireSupabase();
  const { error } = await supabase.from("appliances").insert(input);
  if (error) throw error;
}

export async function updateHome(homeId: string, patch: Partial<Home>) {
  if (isDemoSession()) {
    mutateDemo((state) => ({
      ...state,
      home: state.home ? { ...state.home, ...patch } : state.home,
    }));
    return;
  }
  const supabase = requireSupabase();
  const { error } = await supabase.from("homes").update(patch).eq("id", homeId);
  if (error) throw error;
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

export function destinationForProfile(profile: Profile | null): string {
  if (!profile) return "/login";
  if (!profile.onboarding_completed) return "/onboarding";
  if (profile.role === "agent") return "/agent";
  return "/dashboard";
}

export function currentDemoRole() {
  return getDemoRole();
}
