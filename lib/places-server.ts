import {
  categoryFromPlaceTypes,
  cityFromSecondaryText,
  locationBiasForCity,
  type PlaceDetails,
  type PlaceReview,
  type PlaceSuggestion,
} from "@/lib/places";

const AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete";
const DETAILS_FIELD_MASK =
  "id,displayName,rating,userRatingCount,reviews,googleMapsUri,nationalPhoneNumber,websiteUri,businessStatus";
const ID_ONLY_FIELD_MASK = "id";

export function googlePlacesApiKey(): string | null {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  return key || null;
}

type AutocompletePrediction = {
  placeId?: string;
  structuredFormat?: {
    mainText?: { text?: string };
    secondaryText?: { text?: string };
  };
  text?: { text?: string };
  types?: string[];
};

export async function fetchPlaceAutocomplete(input: {
  query: string;
  sessionToken?: string;
  city?: string | null;
  state?: string | null;
}): Promise<PlaceSuggestion[]> {
  const key = googlePlacesApiKey();
  if (!key) return [];

  const body: Record<string, unknown> = {
    input: input.query,
    includePureServiceAreaBusinesses: true,
  };
  if (input.sessionToken) body.sessionToken = input.sessionToken;
  const bias = locationBiasForCity(input.city, input.state);
  if (bias) body.locationBias = bias;
  else if (input.city && !input.query.toLowerCase().includes(input.city.toLowerCase())) {
    body.input = `${input.query} ${input.city}${input.state ? ` ${input.state}` : ""}`;
  }

  const response = await fetch(AUTOCOMPLETE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask":
        "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types,suggestions.placePrediction.text",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("autocomplete_failed");
  }

  const payload = (await response.json()) as { suggestions?: Array<{ placePrediction?: AutocompletePrediction }> };
  return (payload.suggestions ?? [])
    .map((item) => item.placePrediction)
    .filter((item): item is AutocompletePrediction => Boolean(item?.placeId))
    .slice(0, 5)
    .map((item) => ({
      placeId: item.placeId as string,
      name: item.structuredFormat?.mainText?.text || item.text?.text || "Business",
      city: cityFromSecondaryText(item.structuredFormat?.secondaryText?.text),
      category: categoryFromPlaceTypes(item.types),
    }));
}

type GoogleReview = {
  rating?: number;
  relativePublishTimeDescription?: string;
  googleMapsUri?: string;
  text?: { text?: string; languageCode?: string };
  originalText?: { text?: string; languageCode?: string };
  authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
};

type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  reviews?: GoogleReview[];
  googleMapsUri?: string;
  nationalPhoneNumber?: string;
  websiteUri?: string;
  businessStatus?: string;
};

function mapReview(review: GoogleReview, fallbackUri: string | null): PlaceReview {
  const text = review.text?.text ?? "";
  const original = review.originalText?.text ?? "";
  const translated = Boolean(
    original &&
      text &&
      (original !== text ||
        (review.originalText?.languageCode &&
          review.text?.languageCode &&
          review.originalText.languageCode !== review.text.languageCode)),
  );
  return {
    authorName: review.authorAttribution?.displayName || "Google user",
    authorPhotoUri: review.authorAttribution?.photoUri || null,
    authorUri: review.authorAttribution?.uri || null,
    rating: typeof review.rating === "number" ? review.rating : null,
    relativeTime: review.relativePublishTimeDescription || "",
    text,
    translated,
    googleMapsUri: review.googleMapsUri || fallbackUri,
  };
}

export async function fetchPlaceIdOnly(placeId: string): Promise<{ id: string } | { stale: true } | { unavailable: true }> {
  const key = googlePlacesApiKey();
  if (!key) return { unavailable: true };
  const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: {
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": ID_ONLY_FIELD_MASK,
    },
    cache: "no-store",
  });
  if (response.status === 404) return { stale: true };
  if (!response.ok) return { unavailable: true };
  const payload = (await response.json()) as { id?: string; error?: { status?: string } };
  if (!payload.id) return { stale: true };
  return { id: payload.id };
}

export async function fetchPlaceDetails(
  placeId: string,
): Promise<PlaceDetails | { stale: true } | { unavailable: true }> {
  const key = googlePlacesApiKey();
  if (!key) return { unavailable: true };

  const response = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: {
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": DETAILS_FIELD_MASK,
    },
    cache: "no-store",
  });

  if (response.status === 404) return { stale: true };
  const payload = (await response.json().catch(() => ({}))) as GooglePlace & { error?: { status?: string; code?: number } };
  if (payload.error?.status === "NOT_FOUND" || payload.error?.code === 404) return { stale: true };
  if (!response.ok || !payload.id) return { unavailable: true };

  const googleMapsUri = payload.googleMapsUri || null;
  return {
    id: payload.id,
    name: payload.displayName?.text || "",
    rating: typeof payload.rating === "number" ? payload.rating : null,
    userRatingCount: typeof payload.userRatingCount === "number" ? payload.userRatingCount : null,
    reviews: (payload.reviews ?? []).slice(0, 5).map((review) => mapReview(review, googleMapsUri)),
    googleMapsUri,
    nationalPhoneNumber: payload.nationalPhoneNumber || null,
    websiteUri: payload.websiteUri || null,
    businessStatus: payload.businessStatus || null,
  };
}
