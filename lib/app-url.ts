export function getLiveAppUrl(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}

export function inviteUrl(token: string): string {
  return `${getLiveAppUrl()}/signup?invite=${encodeURIComponent(token)}`;
}
