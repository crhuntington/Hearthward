export type Role = "homeowner" | "agent" | "lender";
export type TaskStatus = "upcoming" | "due" | "overdue" | "completed";
export type InviteStatus = "pending" | "accepted";
export type AppMode = "demo" | "supabase";
export type DemoRole = "homeowner" | "agent" | "lender";

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: Role;
  company: string | null;
  phone: string | null;
  onboarding_completed: boolean;
  created_at: string;
};

export type Home = {
  id: string;
  owner_id: string;
  agent_id: string | null;
  name: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  year_built: number | null;
  sqft: number | null;
  home_type: string | null;
  created_at: string;
  estimated_value?: number | null;
  purchase_price?: number | null;
  mortgage_balance?: number | null;
  interest_rate?: number | null;
  monthly_payment?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  lot_size?: string | null;
  lender_name?: string | null;
  loan_term?: number | null;
  origination_date?: string | null;
  property_tax?: number | null;
  insurance?: number | null;
};

export type HomeSystem = {
  id: string;
  home_id: string;
  system_key: string;
  name: string;
  category: string | null;
  enabled: boolean;
  install_year: number | null;
  brand: string | null;
  model: string | null;
  notes: string | null;
  is_custom: boolean;
  created_at: string;
};

export type MaintenanceTask = {
  id: string;
  home_id: string;
  system_id: string | null;
  title: string;
  description: string | null;
  season: string | null;
  frequency: string | null;
  due_date: string | null;
  status: TaskStatus;
  completed_at: string | null;
  completed_notes: string | null;
  completed_cost?: number | null;
  created_at: string;
};

export type Appliance = {
  id: string;
  home_id: string;
  name: string;
  category: string | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  purchase_date: string | null;
  warranty_expiry: string | null;
  notes: string | null;
  created_at: string;
};

export type AgentInvite = {
  id: string;
  agent_id: string;
  homeowner_name: string | null;
  homeowner_email: string | null;
  home_address: string | null;
  invite_token: string;
  status: InviteStatus;
  created_at: string;
};

export type InvitePreview = AgentInvite & {
  agent_name: string | null;
  agent_company: string | null;
};

export type Partner = {
  id: string;
  name: string;
  category: string;
  initials: string;
  phone: string;
  website: string;
  rating: number;
  reviews: number;
  discount: string | null;
  meta: string;
  about: string;
  endorsement: string | null;
  addedByMe?: boolean;
};

export type MessageThread = {
  id: string;
  name: string;
  initials: string;
  preview: string;
  type: string;
  unread: boolean;
  messages: { from: "them" | "me"; body: string; at: string }[];
};

export type Broadcast = {
  id: string;
  title: string;
  body: string;
  audience: string;
  status: "scheduled" | "sent";
  created_at: string;
};

export type Inquiry = {
  id: string;
  name: string;
  initials: string;
  type: string;
  detail: string;
  status: "new" | "contacted" | "application" | "closed";
  created_at: string;
};

export type HomeownerBundle = {
  profile: Profile;
  home: Home | null;
  systems: HomeSystem[];
  tasks: MaintenanceTask[];
  appliances: Appliance[];
  agent: Profile | null;
  partners: Partner[];
  posts: { id: string; text: string; time: string }[];
};

export type AgentClient = {
  home: Home;
  owner: Profile | null;
};

export type AgentBundle = {
  profile: Profile;
  invites: AgentInvite[];
  clients: AgentClient[];
  messages: MessageThread[];
  broadcasts: Broadcast[];
  partners: Partner[];
};

export type LenderBundle = {
  profile: Profile;
  clients: AgentClient[];
  inquiries: Inquiry[];
  messages: MessageThread[];
  broadcasts: Broadcast[];
};

export type DemoState = {
  role: DemoRole;
  profile: Profile;
  home: Home | null;
  systems: HomeSystem[];
  tasks: MaintenanceTask[];
  appliances: Appliance[];
  invites: AgentInvite[];
  clients: AgentClient[];
  agent: Profile | null;
  partners: Partner[];
  posts: { id: string; text: string; time: string }[];
  messages: MessageThread[];
  broadcasts: Broadcast[];
  inquiries: Inquiry[];
};
