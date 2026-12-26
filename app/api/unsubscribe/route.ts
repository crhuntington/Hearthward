import { NextResponse } from "next/server";
import { unsubscribeUser, verifyUnsubscribeToken } from "@/lib/tips-alerts-server";

export const dynamic = "force-dynamic";

function confirmationPage(ok: boolean, message: string) {
  return new NextResponse(
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${ok ? "Unsubscribed" : "Unsubscribe"} · Toft</title>
    <style>
      body { margin: 0; font-family: Figtree, Arial, sans-serif; background: #F7F4EF; color: #22303E; }
      main { max-width: 420px; margin: 12vh auto; background: #fff; border-radius: 16px; padding: 28px 24px; box-shadow: 0 10px 40px rgba(34,48,62,.08); }
      h1 { font-size: 22px; margin: 0 0 8px; }
      p { margin: 0; color: #5c564c; line-height: 1.5; }
    </style>
  </head>
  <body>
    <main>
      <h1>${ok ? "You are unsubscribed" : "Could not unsubscribe"}</h1>
      <p>${message}</p>
    </main>
  </body>
</html>`,
    { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

async function handle(request: Request) {
  const url = new URL(request.url);
  const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
  const token = url.searchParams.get("token") || (typeof body.token === "string" ? body.token : "");
  const userId = token ? verifyUnsubscribeToken(token) : null;
  if (!userId) {
    if (request.headers.get("accept")?.includes("application/json") || request.method === "POST") {
      return NextResponse.json({ error: "Invalid unsubscribe link." }, { status: 400 });
    }
    return confirmationPage(false, "This unsubscribe link is invalid or expired.");
  }
  await unsubscribeUser(userId);
  if (request.headers.get("accept")?.includes("application/json") && request.method === "POST" && !request.headers.get("content-type")?.includes("application/x-www-form-urlencoded")) {
    return NextResponse.json({ ok: true });
  }
  return confirmationPage(true, "Tips and reports by email are off. You can turn them back on in Profile.");
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData();
    const token = String(form.get("token") || new URL(request.url).searchParams.get("token") || "");
    const userId = token ? verifyUnsubscribeToken(token) : null;
    if (!userId) return confirmationPage(false, "This unsubscribe link is invalid or expired.");
    await unsubscribeUser(userId);
    return confirmationPage(true, "Tips and reports by email are off. You can turn them back on in Profile.");
  }
  return handle(request);
}
