import { SYSTEM_TIPS, type BuiltInTipSystemKey } from "./system-tips";

export type SeasonalTip = {
  tipKey: string;
  systemKey: BuiltInTipSystemKey;
  title: string;
  body: string;
};

export type FillCadence = "weekly" | "biweekly";
export type EmailCadence = "every" | "every_other" | "monthly" | "none";

export type FillCalendarInput = {
  months: 3 | 6 | 12;
  cadence: FillCadence;
  weekday: number;
  time: string;
  emailCadence: EmailCadence;
  weeklyLimit: number;
  existingDates?: string[];
  existingTipKeys?: string[];
  fromDate?: Date;
};

export type FilledCalendarItem = {
  system_key: BuiltInTipSystemKey;
  tip_key: string;
  title: string;
  body: string;
  send_date: string;
  send_time: string;
  send_push: boolean;
  send_email: boolean;
  audience: "has";
};

function slug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function pick(systemKey: BuiltInTipSystemKey, title: string): SeasonalTip {
  for (const group of SYSTEM_TIPS[systemKey].groups) {
    const tip = group.tips.find((item) => item.title === title);
    if (tip) {
      return {
        tipKey: `${systemKey}:${slug(title)}`,
        systemKey,
        title: tip.title,
        body: tip.body,
      };
    }
  }
  throw new Error(`Missing seasonal tip ${systemKey}: ${title}`);
}

/** Four weekly tips for each month. Keys stay unique across the year. */
export const NT_YEAR: Record<number, SeasonalTip[]> = {
  1: [
    pick("furnace", "Set it to 68°F while you're awake"),
    pick("filter", "Change it at least every 3 months"),
    pick("smoke", "Test them every month"),
    pick("waterheater", "Set it to 120°F"),
  ],
  2: [
    pick("furnace", "Small changes count"),
    pick("co", "Test them every month"),
    pick("extinguisher", "Check it every month"),
    pick("windows", "Seal the leaks"),
  ],
  3: [
    pick("roof", "Look it over twice a year"),
    pick("gutters", "Clean them in spring and late fall"),
    pick("ac", "Book a check-up in spring"),
    pick("sprinkler", "Aerate in spring or fall"),
  ],
  4: [
    pick("ac", "Change the filter"),
    pick("windows", "Check the caulk every year"),
    pick("roof", "Trim branches back"),
    pick("sprinkler", "Check every sprinkler head monthly"),
  ],
  5: [
    pick("ac", "Keep the outdoor unit clean"),
    pick("sprinkler", "Water deeper, less often"),
    pick("fridge", "Set the fridge to 35 to 38°F"),
    pick("sprinkler", "Cut it at about 3 inches"),
  ],
  6: [
    pick("ac", "Set it as high as you're comfortable with"),
    pick("ac", "Close blinds on sunny windows"),
    pick("sprinkler", "Get a smart controller"),
    pick("fridge", "Check the door seal"),
  ],
  7: [
    pick("ac", "Seal leaky ducts"),
    pick("ac", "Check the drain"),
    pick("sprinkler", "Water early in the morning"),
    pick("filter", "Look at it every month"),
  ],
  8: [
    pick("filter", "A clean filter pays for itself"),
    pick("fridge", "Keep it away from heat"),
    pick("washerdryer", "Clean the lint filter every load"),
    pick("sprinkler", "Change the timer with the seasons"),
  ],
  9: [
    pick("furnace", "Book a tune-up in the fall"),
    pick("gutters", "Watch them in the rain"),
    pick("roof", "Know the warning signs"),
    pick("chimney", "Have it inspected every year"),
  ],
  10: [
    pick("furnace", "Check the filter every month in winter"),
    pick("gutters", "Clear them before the first freeze"),
    pick("chimney", "Burn dry wood"),
    pick("smoke", "Replace the whole alarm after 10 years"),
  ],
  11: [
    pick("furnace", "Keep a carbon monoxide alarm near bedrooms"),
    pick("waterheater", "Drain a quart every 3 months"),
    pick("gutters", "Send water away from the house"),
    pick("windows", "Before you replace them"),
  ],
  12: [
    pick("roof", "Keep attic heat in"),
    pick("chimney", "Close the damper when it's not in use"),
    pick("smoke", "Know the sounds"),
    pick("co", "Put one on every level"),
  ],
};

/** Extra tips used only when a month has a fifth weekday. Never repeats NT_YEAR. */
export const NT_FIFTH: SeasonalTip[] = [
  pick("waterheater", "Hotter water burns fast"),
  pick("windows", "Find drafts with incense"),
  pick("roof", "Check the attic and ceilings"),
  pick("gutters", "Consider gutter guards"),
  pick("fridge", "Open the door less"),
  pick("washerdryer", "Wash in cold"),
  pick("sprinkler", "Seeing puddles or runoff?"),
  pick("filter", "Buy the exact size"),
  pick("chimney", "Never burn trash or treated wood"),
  pick("extinguisher", "Remember PASS"),
  pick("waterheater", "Wrap the hot water pipes"),
  pick("co", "Keep generators 20 feet away"),
];

export function allSeasonalTips(): SeasonalTip[] {
  return [...Object.values(NT_YEAR).flat(), ...NT_FIFTH];
}

export function tipByKey(tipKey: string | null | undefined): SeasonalTip | null {
  if (!tipKey) return null;
  return allSeasonalTips().find((tip) => tip.tipKey === tipKey) ?? null;
}

export function toISODateUTC(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseISODateLocal(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function weekdayOccurrenceInMonth(date: Date): number {
  const weekday = date.getDay();
  let count = 0;
  for (let day = 1; day <= date.getDate(); day += 1) {
    if (new Date(date.getFullYear(), date.getMonth(), day).getDay() === weekday) count += 1;
  }
  return count;
}

export function isoWeekKey(date: Date): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - day + 3);
  const firstThursday = new Date(copy.getFullYear(), 0, 4);
  const week = 1 + Math.round(((copy.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
  return `${copy.getFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function nextWeekdayOnOrAfter(from: Date, weekday: number): Date {
  const next = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const delta = (weekday - next.getDay() + 7) % 7;
  next.setDate(next.getDate() + delta);
  return next;
}

export function addMonthsDate(from: Date, months: number): Date {
  return new Date(from.getFullYear(), from.getMonth() + months, from.getDate());
}

export function seasonalTipForDate(date: Date): SeasonalTip {
  const month = date.getMonth() + 1;
  const occurrence = weekdayOccurrenceInMonth(date);
  if (occurrence >= 5) {
    return NT_FIFTH[(month - 1) % NT_FIFTH.length];
  }
  const weeks = NT_YEAR[month] ?? NT_YEAR[1];
  return weeks[Math.min(occurrence, weeks.length) - 1] ?? weeks[0];
}

export function tipOfTheWeek(now = new Date()): SeasonalTip {
  return seasonalTipForDate(now);
}

export function nextMondayISO(from = new Date()): string {
  const next = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const day = next.getDay();
  const add = day === 0 ? 1 : 8 - day;
  next.setDate(next.getDate() + add);
  return toISODateUTC(next);
}

function emailForIndex(index: number, cadence: EmailCadence, date: Date, monthEmailUsed: Set<string>): boolean {
  if (cadence === "none") return false;
  if (cadence === "every") return true;
  if (cadence === "every_other") return index % 2 === 0;
  const key = `${date.getFullYear()}-${date.getMonth() + 1}`;
  if (monthEmailUsed.has(key)) return false;
  monthEmailUsed.add(key);
  return true;
}

export function fillCalendar(input: FillCalendarInput): FilledCalendarItem[] {
  const months = input.months;
  const weeklyLimit = Math.max(0, input.weeklyLimit);
  const usedDates = new Set(input.existingDates ?? []);
  const usedTips = new Set(input.existingTipKeys ?? []);
  const weekCounts = new Map<string, number>();
  const monthEmailUsed = new Set<string>();
  const start = input.fromDate ? new Date(input.fromDate) : new Date();
  const first = nextWeekdayOnOrAfter(start, input.weekday);
  const end = addMonthsDate(first, months);
  const step = input.cadence === "biweekly" ? 14 : 7;
  const items: FilledCalendarItem[] = [];
  let cursor = new Date(first);
  let index = 0;

  while (cursor < end) {
    const sendDate = toISODateUTC(cursor);
    const weekKey = isoWeekKey(cursor);
    const weekCount = weekCounts.get(weekKey) ?? 0;
    if (!usedDates.has(sendDate) && weekCount < weeklyLimit) {
      const occurrence = weekdayOccurrenceInMonth(cursor);
      let tip = occurrence >= 5 ? NT_FIFTH[(cursor.getMonth()) % NT_FIFTH.length] : seasonalTipForDate(cursor);
      if (usedTips.has(tip.tipKey)) {
        const fallback = [...(NT_YEAR[cursor.getMonth() + 1] ?? []), ...NT_FIFTH, ...allSeasonalTips()].find(
          (candidate) => !usedTips.has(candidate.tipKey),
        );
        if (fallback) tip = fallback;
      }
      if (!usedTips.has(tip.tipKey) || occurrence >= 5) {
        if (occurrence >= 5 && usedTips.has(tip.tipKey)) {
          const fifth = NT_FIFTH.find((candidate) => !usedTips.has(candidate.tipKey));
          if (fifth) tip = fifth;
        }
        if (!usedTips.has(tip.tipKey)) {
          items.push({
            system_key: tip.systemKey,
            tip_key: tip.tipKey,
            title: tip.title,
            body: tip.body,
            send_date: sendDate,
            send_time: input.time,
            send_push: true,
            send_email: emailForIndex(index, input.emailCadence, cursor, monthEmailUsed),
            audience: "has",
          });
          usedDates.add(sendDate);
          usedTips.add(tip.tipKey);
          weekCounts.set(weekKey, weekCount + 1);
          index += 1;
        }
      }
    }
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + step);
  }

  return items;
}

export function fifthWeekNeverRepeatsMonth(year: number, month: number, weekday: number): boolean {
  const dates: Date[] = [];
  const last = new Date(year, month, 0).getDate();
  for (let day = 1; day <= last; day += 1) {
    const date = new Date(year, month - 1, day);
    if (date.getDay() === weekday) dates.push(date);
  }
  if (dates.length < 5) return true;
  const monthTips = dates.slice(0, 4).map((date) => seasonalTipForDate(date).tipKey);
  const fifth = seasonalTipForDate(dates[4]).tipKey;
  return !monthTips.includes(fifth);
}
