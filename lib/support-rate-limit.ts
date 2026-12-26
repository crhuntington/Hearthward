type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_HITS = 5;

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "unknown";
}

export function allowGuestTicket(ip: string, email: string): boolean {
  const now = Date.now();
  const keys = [`ip:${ip}`, `email:${email.toLowerCase()}`];
  for (const key of keys) {
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
      continue;
    }
    if (current.count >= MAX_HITS) return false;
    current.count += 1;
  }
  return true;
}
