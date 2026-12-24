import type { Home, HomeDocument, ServiceLog, SharedAccessMember } from "@/lib/types";

const KEY = "toft.fallback.v3";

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
};

const EMPTY: FallbackState = {
  extraHomes: [],
  members: [],
  documents: [],
  serviceLogs: [],
  photos: {},
  details: {},
  connections: {},
};

function read(): FallbackState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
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
