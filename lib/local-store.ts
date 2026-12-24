import type { Home, HomeDocument, MaintenanceTask, MessageThread, ServiceLog, SharedAccessMember, TaskHistoryEvent } from "@/lib/types";

const KEY = "toft.fallback.v4";

export type FallbackState = {
  extraHomes: Home[];
  members: SharedAccessMember[];
  documents: HomeDocument[];
  serviceLogs: ServiceLog[];
  photos: Record<string, string[]>;
  details: Record<string, Record<string, string>>;
  connections: Record<
    string,
    {
      agentConnected?: boolean;
      lenderConnected?: boolean;
      inviteCode?: string;
      lenderName?: string;
      lenderToftId?: string;
    }
  >;
  messages: MessageThread[];
  historyEvents: TaskHistoryEvent[];
  taskExtras: Record<string, Partial<MaintenanceTask>>;
  applianceExtras: Record<string, Record<string, unknown>>;
  profileExtras: Record<string, unknown>;
  previewMemberId: string | null;
  householdCode: string | null;
  marketRate: number;
  marketRatePrev: number;
  marketRateAsOf: string;
};

const EMPTY: FallbackState = {
  extraHomes: [],
  members: [],
  documents: [],
  serviceLogs: [],
  photos: {},
  details: {},
  connections: {},
  messages: [],
  historyEvents: [],
  taskExtras: {},
  applianceExtras: {},
  profileExtras: {},
  previewMemberId: null,
  householdCode: null,
  marketRate: 6.45,
  marketRatePrev: 6.53,
  marketRateAsOf: new Date().toISOString(),
};

function read(): FallbackState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY, marketRateAsOf: new Date().toISOString() };
    return { ...EMPTY, ...(JSON.parse(raw) as FallbackState) };
  } catch {
    return { ...EMPTY };
  }
}

function write(state: FallbackState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(state));
}

export function readFallback(): FallbackState {
  return read();
}

export function mutateFallback(mutator: (state: FallbackState) => FallbackState): FallbackState {
  const next = mutator(read());
  write(next);
  return next;
}

const ACTIVE_KEY = "toft.activeHomeId";

export function readActiveHomeId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(ACTIVE_KEY);
}

export function writeActiveHomeId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(ACTIVE_KEY, id);
  else window.localStorage.removeItem(ACTIVE_KEY);
}

const PREVIEW_KEY = "toft.previewMemberId";

export function readPreviewMemberId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(PREVIEW_KEY);
}

export function writePreviewMemberId(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) window.localStorage.setItem(PREVIEW_KEY, id);
  else window.localStorage.removeItem(PREVIEW_KEY);
}

const HOUSEHOLD_KEY = "toft.pendingHousehold";

export function readPendingHousehold(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(HOUSEHOLD_KEY);
}

export function writePendingHousehold(code: string | null) {
  if (typeof window === "undefined") return;
  if (code) window.localStorage.setItem(HOUSEHOLD_KEY, code);
  else window.localStorage.removeItem(HOUSEHOLD_KEY);
}
