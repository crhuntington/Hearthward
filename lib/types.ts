export type Role = "homeowner" | "agent" | "lender" | "admin";
export type TaskStatus = "upcoming" | "due" | "overdue" | "completed";
export type InviteStatus = "pending" | "accepted";
export type AppMode = "demo" | "supabase";
export type DemoRole = "homeowner" | "agent" | "lender" | "admin";
export type ClientHealth = "healthy" | "attention" | "atrisk";
export type ConnectionStatus = "connected" | "pending" | "inactive";
export type PropertyType = "Primary" | "Rental" | "Vacation";
export type MemberRole = "Owner" | "Partner" | "Family" | "Tenant" | "Property Manager";
export type MemberStatus = "pending" | "joined" | "cancelled";
export type ServiceKind = "DIY" | "Pro service" | "Repair" | "Inspection";
export type ServiceEntryType = "diy" | "pro" | "repair" | "inspection";

export type ServiceFile = {
  id: string;
  entry_id: string;
  home_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number;
  created_at: string;
  signed_url?: string | null;
  file_data?: string | null;
};

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: Role;
  company: string | null;
  phone: string | null;
  onboarding_completed: boolean;
  created_at: string;
  license_number?: string | null;
  nmls_number?: string | null;
  extra_disclosure?: string | null;
  onboarding_tour_done?: boolean | null;
  checklist_dismissed?: boolean | null;
  photo_url?: string | null;
  service_areas?: string | null;
  two_factor_enabled?: boolean | null;
  notify_maint?: boolean | null;
  notify_agent?: boolean | null;
  notify_equity?: boolean | null;
  title?: string | null;
  website?: string | null;
  bio?: string | null;
  brand_color?: string | null;
  auto_accept?: boolean | null;
  notify_inquiries?: boolean | null;
  notify_rate_drop?: boolean | null;
  notify_digest?: boolean | null;
  notification_email?: string | null;
  setup_step?: number | null;
  setup_updated_at?: string | null;
  must_change_password?: boolean | null;
  office_address?: string | null;
  plan?: string | null;
  status?: string | null;
  deleted_at?: string | null;
  referrer?: string | null;
  account_code?: string | null;
  coverage_grace_ends_at?: string | null;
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
  loan_term_years?: number | null;
  origination_date?: string | null;
  loan_origination_date?: string | null;
  property_tax?: number | null;
  annual_property_tax?: number | null;
  insurance?: number | null;
  annual_insurance?: number | null;
  nickname?: string | null;
  property_type?: PropertyType | string | null;
  invite_code?: string | null;
  lender_toft_id?: string | null;
  lender_connected?: boolean | null;
  agent_connected?: boolean | null;
  coverage_grace_ends_at?: string | null;
  share_equity_with_lender?: boolean | null;
  notify_maint?: boolean | null;
  notify_agent?: boolean | null;
  notify_equity?: boolean | null;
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
  photos?: string[] | null;
  details?: Record<string, string> | null;
};

export type SharedAccessMember = {
  id: string;
  owner_id: string;
  home_id: string;
  name: string;
  email: string | null;
  role: MemberRole;
  status: MemberStatus;
  joined_at: string | null;
  access_expires: string | null;
  lease_note: string | null;
  tab_home: boolean;
  tab_maint: boolean;
  tab_value: boolean;
  tab_partners: boolean;
  tab_profile: boolean;
  doc_inspection: boolean;
  doc_closing: boolean;
  doc_insurance: boolean;
  notify_maint: boolean;
  notify_agent: boolean;
  notify_equity: boolean;
  created_at: string;
};

export type ServiceLog = {
  id: string;
  home_id: string;
  system_id: string;
  system_key?: string | null;
  custom_appliance_id?: string | null;
  title: string;
  notes: string | null;
  service_date: string | null;
  cost: number | null;
  cost_cents?: number | null;
  provider?: string | null;
  kind: ServiceKind;
  type?: ServiceEntryType;
  files?: ServiceFile[];
  created_at: string;
  updated_at?: string;
};

export type HomeDocument = {
  id: string;
  home_id: string;
  name: string;
  category: string | null;
  file_name: string | null;
  file_size: string | null;
  mime_type: string | null;
  uploaded_at: string;
  notes: string | null;
  created_at: string;
  file_data?: string | null;
  storage_path?: string | null;
  size_bytes?: number | null;
  updated_at?: string | null;
  signed_url?: string | null;
};

export type DemoDocumentLink = {
  id: string;
  document_id: string;
  home_id: string;
  token: string;
  sent_to: string | null;
  expires_at: string;
  revoked_at: string | null;
  created_at: string;
};

export type ConnectedLender = {
  name: string;
  company: string;
  toft_id: string;
  nmls: string;
  phone: string;
  email: string;
  website: string;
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
  completed_by?: string | null;
  frequency_days?: number | null;
  reminder_lead_days?: number | null;
  start_date?: string | null;
  diy_or_pro?: "DIY" | "Pro" | string | null;
  enabled?: boolean | null;
  created_at: string;
};

export type TaskHistoryEvent = {
  id: string;
  home_id: string;
  task_id: string | null;
  title: string;
  action: "completed" | "undone";
  who: string | null;
  notes: string | null;
  cost: number | null;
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
  photos?: string[] | null;
  year_installed?: number | null;
  last_serviced?: string | null;
  service_notes?: string | null;
  details?: Record<string, string> | null;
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
  googlePlaceId?: string | null;
  googlePlaceIdCheckedAt?: string | null;
  sampleData?: boolean;
  notes?: string | null;
};

export type MessageThread = {
  id: string;
  name: string;
  initials: string;
  preview: string;
  type: string;
  unread: boolean;
  messages: { from: "them" | "me"; body: string; at: string }[];
  clientId?: string | null;
  replied?: boolean;
  category?: "maintenance" | "value" | "general" | string;
  engagement?: string | null;
  lenderAlert?: string | null;
  context?: Record<string, string> | null;
};

export type Broadcast = {
  id: string;
  title: string;
  body: string;
  audience: string;
  status: "scheduled" | "sent" | "draft";
  created_at: string;
  recipients?: number;
  openRate?: number | null;
  channels?: string[];
  subject?: string;
  scheduledFor?: string | null;
  recurring?: string | null;
  messageType?: string | null;
};

export type Inquiry = {
  id: string;
  name: string;
  initials: string;
  type: string;
  detail: string;
  status: "new" | "contacted" | "application" | "closed";
  created_at: string;
  archived?: boolean;
  unread?: boolean;
  clientId?: string | null;
  phone?: string | null;
  email?: string | null;
  messages?: { from: "them" | "me"; body: string; at: string }[];
};

export type HomeownerBundle = {
  profile: Profile;
  home: Home | null;
  homes: Home[];
  systems: HomeSystem[];
  tasks: MaintenanceTask[];
  appliances: Appliance[];
  agent: Profile | null;
  partners: Partner[];
  posts: { id: string; text: string; time: string }[];
  members: SharedAccessMember[];
  documents: HomeDocument[];
  serviceLogs: ServiceLog[];
  inviteCode: string;
  lender: ConnectedLender | null;
  agentConnected: boolean;
  lenderConnected: boolean;
  messages: MessageThread[];
  historyEvents: TaskHistoryEvent[];
  previewMember: SharedAccessMember | null;
  marketRate: number;
  marketRatePrev: number;
  marketRateAsOf: string;
};

export type AgentClient = {
  home: Home;
  owner: Profile | null;
  health?: ClientHealth;
  tags?: string[];
  lastActive?: string;
  lastActiveDays?: number;
  connection?: ConnectionStatus;
  assignedContractors?: string[];
  maintenanceDone?: number;
  maintenanceTotal?: number;
  sessions?: number;
  equityViews?: number;
  loanType?: string;
  loanTerm?: string;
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
  homes: Home[];
  activeHomeId: string | null;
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
  members: SharedAccessMember[];
  documents: HomeDocument[];
  documentLinks?: DemoDocumentLink[];
  serviceLogs: ServiceLog[];
  inviteCode: string;
  lender: ConnectedLender | null;
  agentConnected: boolean;
  lenderConnected: boolean;
  historyEvents: TaskHistoryEvent[];
  previewMemberId: string | null;
  householdCode: string | null;
  marketRate: number;
  marketRatePrev: number;
  marketRateAsOf: string;
  skippedOnboarding: string[];
};
