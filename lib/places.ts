export type PlaceSuggestion = {
  placeId: string;
  name: string;
  city: string;
  category: string | null;
};

export type PlaceReview = {
  authorName: string;
  authorPhotoUri: string | null;
  authorUri: string | null;
  rating: number | null;
  relativeTime: string;
  text: string;
  translated: boolean;
  googleMapsUri: string | null;
};

export type PlaceDetails = {
  id: string;
  name: string;
  rating: number | null;
  userRatingCount: number | null;
  reviews: PlaceReview[];
  googleMapsUri: string | null;
  nationalPhoneNumber: string | null;
  websiteUri: string | null;
  businessStatus: string | null;
};

export const GOOGLE_REVIEWS_NOTICE =
  "Up to 5 reviews, most relevant first, chosen by Google. Google doesn't verify reviews, but removes fake ones when it finds them.";

export const DEMO_PLACE_SUGGESTIONS: PlaceSuggestion[] = [
  { placeId: "demo-place-wasatch-heating", name: "Wasatch Peak Heating", city: "Salt Lake City", category: "HVAC" },
  { placeId: "demo-place-jordan-plumbing", name: "Jordan River Plumbing", city: "South Jordan", category: "Plumbing" },
  { placeId: "demo-place-canyon-electric", name: "Canyon Electric Co.", city: "Sandy", category: "Electrical" },
  { placeId: "demo-place-ridge-roofing", name: "Ridge Line Roofing", city: "Draper", category: "Roofing" },
  { placeId: "demo-place-foothill-lawns", name: "Foothill Lawns", city: "Murray", category: "Landscaping" },
];

const CITY_COORDS: Record<string, { latitude: number; longitude: number }> = {
  "salt lake city": { latitude: 40.7608, longitude: -111.891 },
  "south jordan": { latitude: 40.5622, longitude: -111.9297 },
  sandy: { latitude: 40.5649, longitude: -111.838 },
  draper: { latitude: 40.5247, longitude: -111.8638 },
  murray: { latitude: 40.6669, longitude: -111.887 },
  "west jordan": { latitude: 40.6097, longitude: -111.9391 },
  provo: { latitude: 40.2338, longitude: -111.6585 },
  ogden: { latitude: 41.223, longitude: -111.9738 },
};

const TYPE_TO_CATEGORY: Record<string, string> = {
  hvac_contractor: "HVAC",
  plumber: "Plumbing",
  electrician: "Electrical",
  roofing_contractor: "Roofing",
  landscaper: "Landscaping",
  general_contractor: "Handyman",
  painter: "Painting",
  pest_control_service: "Pest Control",
  house_cleaning_service: "Cleaning",
  moving_company: "Other",
  locksmith: "Other",
  home_inspector: "Inspection",
};

export function looksLikePlaceUrl(value: string): boolean {
  const text = value.trim().toLowerCase();
  return (
    text.startsWith("http://") ||
    text.startsWith("https://") ||
    text.includes("maps.google") ||
    text.includes("goo.gl")
  );
}

export function categoryFromPlaceTypes(types: string[] | undefined): string | null {
  if (!types?.length) return null;
  for (const type of types) {
    const mapped = TYPE_TO_CATEGORY[type];
    if (mapped) return mapped;
  }
  return null;
}

export function cityFromSecondaryText(secondary: string | undefined): string {
  if (!secondary) return "";
  return secondary.split(",")[0]?.trim() || secondary.trim();
}

export function locationBiasForCity(city?: string | null, state?: string | null) {
  const key = (city || "").trim().toLowerCase();
  const coords = CITY_COORDS[key];
  if (!coords) return null;
  void state;
  return {
    circle: {
      center: coords,
      radius: 40000,
    },
  };
}

export function filterDemoSuggestions(query: string): PlaceSuggestion[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 3) return [];
  return DEMO_PLACE_SUGGESTIONS.filter(
    (item) => item.name.toLowerCase().includes(needle) || item.city.toLowerCase().includes(needle) || (item.category || "").toLowerCase().includes(needle),
  ).slice(0, 5);
}

export function isPlaceIdStale(checkedAt?: string | null): boolean {
  if (!checkedAt) return true;
  const then = Date.parse(checkedAt);
  if (Number.isNaN(then)) return true;
  const twelveMonthsMs = 365 * 24 * 60 * 60 * 1000;
  return Date.now() - then > twelveMonthsMs;
}

export function placesNoStoreHeaders(): HeadersInit {
  return {
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    Pragma: "no-cache",
  };
}
