import { NextResponse } from "next/server";
import { allowPlacesRequest } from "@/lib/places-rate-limit";
import { placesNoStoreHeaders } from "@/lib/places";
import { fetchPlaceAutocomplete, googlePlacesApiKey } from "@/lib/places-server";
import { requireUser } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = placesNoStoreHeaders();
  const auth = await requireUser(request);
  if (!auth.ok) {
    return NextResponse.json(
      { configured: Boolean(googlePlacesApiKey()), suggestions: [], error: "Sign in to search Google." },
      { status: auth.status, headers },
    );
  }

  if (!allowPlacesRequest(auth.user.id, "autocomplete")) {
    return NextResponse.json({ error: "Too many Google searches. Try again in a minute." }, { status: 429, headers });
  }

  if (!googlePlacesApiKey()) {
    return NextResponse.json({ configured: false, suggestions: [] }, { status: 200, headers });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const query = typeof body.input === "string" ? body.input.trim() : typeof body.query === "string" ? body.query.trim() : "";
  if (query.length < 3) {
    return NextResponse.json({ configured: true, suggestions: [] }, { status: 200, headers });
  }

  try {
    const suggestions = await fetchPlaceAutocomplete({
      query,
      sessionToken: typeof body.sessionToken === "string" ? body.sessionToken : undefined,
      city: typeof body.city === "string" ? body.city : null,
      state: typeof body.state === "string" ? body.state : null,
    });
    return NextResponse.json({ configured: true, suggestions }, { status: 200, headers });
  } catch {
    return NextResponse.json({ configured: true, suggestions: [], unavailable: true }, { status: 200, headers });
  }
}
