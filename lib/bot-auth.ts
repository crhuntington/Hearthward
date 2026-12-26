import { timingSafeEqual } from "crypto";

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? request.headers.get("Authorization");
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function requireBot(request: Request): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const expected = process.env.SUPPORT_BOT_API_KEY;
  if (!expected) {
    return { ok: false, status: 503, error: "Support bot API is not configured." };
  }
  const token = bearerToken(request);
  if (!token || !safeEqual(token, expected)) {
    return { ok: false, status: 401, error: "Bot authentication required." };
  }
  return { ok: true };
}
