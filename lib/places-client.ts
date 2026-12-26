import { isDemoSession } from "@/lib/demo-store";
import { filterDemoSuggestions, type PlaceDetails, type PlaceSuggestion } from "@/lib/places";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function searchGooglePlaces(input: {
  query: string;
  sessionToken: string;
  city?: string | null;
  state?: string | null;
}): Promise<{ configured: boolean; suggestions: PlaceSuggestion[]; demo?: boolean }> {
  if (typeof window !== "undefined" && isDemoSession()) {
    return { configured: true, suggestions: filterDemoSuggestions(input.query), demo: true };
  }
  if (!isSupabaseConfigured()) {
    return { configured: false, suggestions: [] };
  }

  const response = await fetch("/api/places/autocomplete", {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      input: input.query,
      sessionToken: input.sessionToken,
      city: input.city,
      state: input.state,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    configured?: boolean;
    suggestions?: PlaceSuggestion[];
  };
  return {
    configured: data.configured !== false,
    suggestions: data.suggestions ?? [],
  };
}

export async function loadGooglePlaceDetails(placeId: string): Promise<PlaceDetails | { stale: true } | { unavailable: true } | { demo: true }> {
  if (typeof window !== "undefined" && isDemoSession()) {
    return { demo: true };
  }
  const response = await fetch(`/api/places/${encodeURIComponent(placeId)}`, {
    credentials: "include",
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({ unavailable: true }))) as PlaceDetails & {
    stale?: boolean;
    unavailable?: boolean;
  };
  if (data.stale) return { stale: true };
  if (!response.ok || data.unavailable || !data.id) return { unavailable: true };
  return data;
}

export async function refreshGooglePlaceId(placeId: string): Promise<string | null> {
  if (typeof window !== "undefined" && isDemoSession()) return placeId;
  const response = await fetch(`/api/places/${encodeURIComponent(placeId)}?refresh=id`, {
    credentials: "include",
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({}))) as { id?: string; stale?: boolean };
  if (data.stale || !data.id) return null;
  return data.id;
}
