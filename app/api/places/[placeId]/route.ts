import { NextResponse } from "next/server";
import { allowPlacesRequest } from "@/lib/places-rate-limit";
import { placesNoStoreHeaders } from "@/lib/places";
import { fetchPlaceDetails, fetchPlaceIdOnly, googlePlacesApiKey } from "@/lib/places-server";
import { requireUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ placeId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const headers = placesNoStoreHeaders();
  const auth = await requireUser(request);
  if (!auth.ok) {
    return NextResponse.json({ unavailable: true, error: "Sign in to load Google reviews." }, { status: auth.status, headers });
  }

  if (!allowPlacesRequest(auth.user.id, "details")) {
    return NextResponse.json({ unavailable: true, error: "Too many Google requests. Try again in a minute." }, { status: 429, headers });
  }

  if (!googlePlacesApiKey()) {
    return NextResponse.json({ unavailable: true }, { status: 200, headers });
  }

  const { placeId: rawId } = await context.params;
  const placeId = decodeURIComponent(rawId || "").trim();
  if (!placeId) {
    return NextResponse.json({ stale: true }, { status: 200, headers });
  }

  const url = new URL(request.url);
  const refreshIdOnly = url.searchParams.get("refresh") === "id";

  try {
    if (refreshIdOnly) {
      const refreshed = await fetchPlaceIdOnly(placeId);
      return NextResponse.json(refreshed, { status: 200, headers });
    }
    const details = await fetchPlaceDetails(placeId);
    return NextResponse.json(details, { status: 200, headers });
  } catch {
    return NextResponse.json({ unavailable: true }, { status: 200, headers });
  }
}
