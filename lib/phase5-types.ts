export type AgentTask = {
  id: string;
  agent_id?: string;
  client_id: string | null;
  client_name: string | null;
  text: string;
  due_date: string | null;
  done_at: string | null;
  created_at: string;
};

export type BulkMessageStatus = "draft" | "scheduled" | "sending" | "sent" | "cancelled";

export type BulkMessage = {
  id: string;
  agent_id?: string;
  title: string | null;
  body: string;
  audience: string;
  channels: string[];
  status: BulkMessageStatus;
  send_at: string | null;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
  recipient_ids?: string[];
};

export type BulkRecipient = {
  id: string;
  bulk_message_id: string;
  client_id: string;
  client_name: string | null;
  channel: string;
  status: string;
  error_reason: string | null;
  sent_at: string | null;
  opened_at: string | null;
};

export type TextConsent = {
  id: string;
  agent_id?: string;
  client_id: string;
  phone: string | null;
  client_timezone: string;
  agreed_at: string | null;
  source: string | null;
  opted_out_at: string | null;
};

export type HomeMemberRecord = {
  id: string;
  owner_id: string;
  property_id: string | null;
  email: string;
  name: string | null;
  role: string;
  tab_access: string[];
  status: string;
  created_at: string;
};

export type SalesRepRecord = {
  id: string;
  name: string;
  email: string;
  status: string;
  created_at: string;
};

export type NotifyItem = {
  id: string;
  title: string;
  detail: string;
  tab: string;
  targetId?: string;
};
