import assert from "node:assert/strict";
import {
  applyUnsubscribe,
  defaultPreferences,
  simulateSendJob,
  type RecipientAccount,
  type ScheduledTip,
} from "../lib/tips-alerts-core";
import { fillCalendar, fifthWeekNeverRepeatsMonth, NT_FIFTH, NT_YEAR, seasonalTipForDate } from "../lib/tips-schedule";

const now = new Date("2026-03-10T16:00:00Z"); // 10:00 AM America/Denver

const tip: ScheduledTip = {
  id: "msg-1",
  system_key: "furnace",
  tip_key: "furnace:set-it-to-68-f-while-you-re-awake",
  title: "Set it to 68°F while you're awake",
  body: "Go lower while you sleep.",
  audience: "all",
  send_push: true,
  send_email: true,
  send_date: "2026-03-10",
  send_time: "09:00",
  repeat_yearly: false,
  status: "scheduled",
};

function homeowner(id: string, email: string, extra: Partial<RecipientAccount> = {}): RecipientAccount {
  return {
    id,
    email,
    role: "homeowner",
    status: "Active",
    hasSystem: true,
    hasAgent: true,
    lastOpenedAt: now.toISOString(),
    preferences: defaultPreferences(),
    ...extra,
  };
}

// 1. Running the send job twice does not send twice.
const first = simulateSendJob({
  now,
  mailingAddress: "Toft, 100 Real St, Salt Lake City, UT 84101",
  weeklyLimit: 2,
  messages: [tip],
  recipients: [homeowner("user-1", "owner@realhome.com")],
});
assert.equal(first.sends.length, 2, "first run should send push and email");
const second = simulateSendJob({
  now,
  mailingAddress: "Toft, 100 Real St, Salt Lake City, UT 84101",
  weeklyLimit: 2,
  messages: [tip],
  recipients: [homeowner("user-1", "owner@realhome.com")],
  existingSends: first.sends,
});
assert.equal(second.sends.length, 0, "second run must not send twice");
assert.ok(second.skipped.every((row) => row.reason === "duplicate"));

// 2. Placeholder MAILING_ADDRESS blocks real homeowners.
const placeholder = simulateSendJob({
  now,
  mailingAddress: "Toft, 123 Placeholder St, Salt Lake City, UT 84101",
  weeklyLimit: 2,
  messages: [tip],
  recipients: [
    homeowner("real-1", "owner@realhome.com"),
    homeowner("test-1", "casey+test@example.com", { isTestAccount: true }),
    { id: "admin-1", email: "admin@toft.com", role: "admin", isAdmin: true, preferences: defaultPreferences() },
  ],
});
assert.ok(placeholder.skipped.some((row) => row.user_id === "real-1" && row.reason === "skipped_placeholder_guard"));
assert.equal(placeholder.sends.filter((row) => row.user_id === "real-1").length, 0);
assert.ok(placeholder.sends.some((row) => row.user_id === "test-1"));
assert.ok(placeholder.sends.some((row) => row.user_id === "admin-1"));

// Normal sends never email test/demo accounts.
const normal = simulateSendJob({
  now,
  mailingAddress: "Toft, 100 Real St, Salt Lake City, UT 84101",
  weeklyLimit: 2,
  messages: [tip],
  recipients: [homeowner("test-2", "demo@toft.test", { isTestAccount: true })],
});
assert.equal(normal.sends.length, 0);
assert.ok(normal.skipped.some((row) => row.reason === "skip_test_account"));

// 3. Fifth-week month uses NT_FIFTH without repeating a tip, and weekly_limit holds.
assert.equal(Object.keys(NT_YEAR).length, 12);
const yearKeys = Object.values(NT_YEAR).flat().map((item) => item.tipKey);
assert.equal(new Set(yearKeys).size, yearKeys.length, "NT_YEAR tips must be unique");
const fifthKeys = NT_FIFTH.map((item) => item.tipKey);
assert.equal(fifthKeys.filter((key) => yearKeys.includes(key)).length, 0, "NT_FIFTH must not repeat NT_YEAR");

let foundFifth = false;
for (let month = 1; month <= 12; month += 1) {
  for (let weekday = 0; weekday <= 6; weekday += 1) {
    if (!fifthWeekNeverRepeatsMonth(2026, month, weekday)) {
      throw new Error(`Fifth week repeated a tip in 2026-${month} weekday ${weekday}`);
    }
    const last = new Date(2026, month, 0).getDate();
    const dates: Date[] = [];
    for (let day = 1; day <= last; day += 1) {
      const date = new Date(2026, month - 1, day);
      if (date.getDay() === weekday) dates.push(date);
    }
    if (dates.length >= 5) {
      foundFifth = true;
      const fifth = seasonalTipForDate(dates[4]);
      assert.ok(NT_FIFTH.some((item) => item.tipKey === fifth.tipKey));
    }
  }
}
assert.ok(foundFifth, "2026 should include at least one fifth-week month");

const filled = fillCalendar({
  months: 12,
  cadence: "weekly",
  weekday: 2,
  time: "09:00",
  emailCadence: "none",
  weeklyLimit: 2,
  fromDate: new Date(2026, 0, 1),
});
const dates = filled.map((item) => item.send_date);
assert.equal(new Set(dates).size, dates.length, "no date is used twice");
const tipKeys = filled.map((item) => item.tip_key);
assert.equal(new Set(tipKeys).size, tipKeys.length, "filled calendar never repeats a tip");
const weekCounts = new Map<string, number>();
for (const item of filled) {
  const date = new Date(`${item.send_date}T00:00:00`);
  const day = (date.getDay() + 6) % 7;
  const monday = new Date(date);
  monday.setDate(date.getDate() - day);
  const key = monday.toISOString().slice(0, 10);
  weekCounts.set(key, (weekCounts.get(key) ?? 0) + 1);
}
assert.ok([...weekCounts.values()].every((count) => count <= 2), "weekly_limit holds");

const limited = fillCalendar({
  months: 3,
  cadence: "weekly",
  weekday: 2,
  time: "09:00",
  emailCadence: "none",
  weeklyLimit: 1,
  fromDate: new Date(2026, 0, 1),
});
assert.ok(limited.length > 0);
assert.ok(limited.length <= 14);

// 4. Turning tips off / unsubscribing stops sends immediately.
const tipsOff = simulateSendJob({
  now,
  mailingAddress: "Toft, 100 Real St, Salt Lake City, UT 84101",
  weeklyLimit: 2,
  messages: [tip],
  recipients: [
    homeowner("off-1", "owner@realhome.com", {
      preferences: { ...defaultPreferences(), push_tips: false, email_tips: false },
    }),
  ],
});
assert.equal(tipsOff.sends.length, 0);
assert.ok(tipsOff.skipped.every((row) => row.reason === "tips_off"));

const unsubPrefs = applyUnsubscribe(defaultPreferences(), now.toISOString());
const unsub = simulateSendJob({
  now,
  mailingAddress: "Toft, 100 Real St, Salt Lake City, UT 84101",
  weeklyLimit: 2,
  messages: [{ ...tip, send_push: false, send_email: true }],
  recipients: [homeowner("unsub-1", "owner@realhome.com", { preferences: unsubPrefs })],
});
assert.equal(unsub.sends.length, 0);
assert.ok(unsub.skipped.some((row) => row.reason === "unsubscribed" || row.reason === "tips_off"));

console.log("Change 8 verification passed");
console.log(`- first run sends: ${first.sends.length}`);
console.log(`- second run sends: ${second.sends.length}`);
console.log(`- placeholder skipped real homeowners: ${placeholder.skipped.filter((row) => row.reason === "skipped_placeholder_guard").length}`);
console.log(`- filled 12-month calendar items: ${filled.length}`);
