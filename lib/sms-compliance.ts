export const SMS_OPT_OUT_LINE = "Reply STOP to opt out.";

export type TextConsentRow = {
  client_id: string;
  phone?: string | null;
  client_timezone?: string | null;
  agreed_at?: string | null;
  opted_out_at?: string | null;
};

export function withSmsOptOut(body: string): string {
  const trimmed = body.trim();
  if (/reply stop to opt out\.?/i.test(trimmed)) return trimmed;
  return `${trimmed}\n\n${SMS_OPT_OUT_LINE}`;
}

export function isStopMessage(body: string): boolean {
  return /^\s*stop\s*$/i.test(body);
}

export function hourInTimeZone(timeZone: string, at = new Date()): number {
  const zone = timeZone || "America/Denver";
  try {
    const hour = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: zone,
    }).format(at);
    const parsed = Number(hour);
    return Number.isFinite(parsed) ? parsed : at.getUTCHours();
  } catch {
    return hourInTimeZone("America/Denver", at);
  }
}

export function isQuietHours(timeZone: string, at = new Date()): boolean {
  const hour = hourInTimeZone(timeZone, at);
  return hour >= 21 || hour < 8;
}

export function smsSkipReason(consent: TextConsentRow | undefined, at = new Date()): string | null {
  if (!consent?.agreed_at) return "skipped_no_consent";
  if (consent.opted_out_at) return "skipped_opted_out";
  if (isQuietHours(consent.client_timezone || "America/Denver", at)) return "skipped_quiet_hours";
  return null;
}
