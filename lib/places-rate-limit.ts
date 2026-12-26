type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function allowPlacesRequest(userId: string, kind: "autocomplete" | "details"): boolean {
  const windowMs = 60 * 1000;
  const maxHits = kind === "autocomplete" ? 60 : 30;
  const key = `${kind}:${userId}`;
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxHits) return false;
  current.count += 1;
  return true;
}
