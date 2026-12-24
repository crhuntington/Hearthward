import type { MaintenanceTask, TaskStatus } from "@/lib/types";

export function todayISO(now = new Date()): string {
  return toISODate(now);
}

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(days: number, from = new Date()): string {
  const next = new Date(from);
  next.setDate(next.getDate() + days);
  return toISODate(next);
}

export function parseISODate(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function formatDisplayDate(value: string | null | undefined): string {
  if (!value) return "No date";
  const date = value.includes("T") ? new Date(value) : parseISODate(value);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDisplayDateTime(value: string | null | undefined): string {
  if (!value) return "No date";
  const date = value.includes("T") ? new Date(value) : parseISODate(value);
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} at ${date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}

export function greetingForHour(hour = new Date().getHours()): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function currentSeason(date = new Date()): string {
  const month = date.getMonth();
  if (month <= 1 || month === 11) return "Winter";
  if (month <= 4) return "Spring";
  if (month <= 7) return "Summer";
  return "Fall";
}

export function computeTaskStatus(
  dueDate: string | null,
  completed: boolean,
  now = new Date(),
): TaskStatus {
  if (completed) return "completed";
  if (!dueDate) return "upcoming";
  const today = todayISO(now);
  if (dueDate < today) return "overdue";
  const dueSoon = addDays(14, now);
  if (dueDate <= dueSoon) return "due";
  return "upcoming";
}

export function withComputedStatus(task: MaintenanceTask, now = new Date()): MaintenanceTask {
  if (task.status === "completed") return task;
  return {
    ...task,
    status: computeTaskStatus(task.due_date, false, now),
  };
}

export function daysFromFrequency(frequency: string | null | undefined): number | null {
  if (!frequency) return null;
  const value = frequency.toLowerCase();
  if (value.includes("30") || (value.includes("month") && !value.includes("6"))) return 30;
  if (value.includes("60")) return 60;
  if (value.includes("90") || value.includes("quarter")) return 90;
  if (value.includes("6 month") || value.includes("twice") || value.includes("180") || value.includes("182")) return 182;
  if (value.includes("year") || value.includes("annual") || value.includes("365")) return 365;
  const match = value.match(/(\d+)\s*day/);
  if (match) return Number(match[1]);
  return null;
}

export function calcNextDue(startDate: string | null | undefined, frequencyDays: number | null | undefined): string | null {
  if (!startDate || !frequencyDays || frequencyDays <= 0) return null;
  return addDays(frequencyDays, parseISODate(startDate));
}

export function homeAgeInsight(yearBuilt: number | null | undefined): string | null {
  if (!yearBuilt || yearBuilt < 1800) return null;
  const age = new Date().getFullYear() - yearBuilt;
  if (age >= 25) {
    return `A ${yearBuilt} home usually has original windows and an aging water heater. We'll factor its age into your schedule.`;
  }
  if (age >= 12) {
    return `A ${yearBuilt} home is entering the years when roofs, HVAC, and water heaters often need closer attention.`;
  }
  return `A ${yearBuilt} home is still relatively new. We'll keep the schedule light and focused on seasonal care.`;
}
