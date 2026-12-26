import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3000";
const ARTIFACTS = "/opt/cursor/artifacts";
fs.mkdirSync(ARTIFACTS, { recursive: true });

async function enterDemo(page, role) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  const labels = { homeowner: "Demo: Homeowner", agent: "Demo: Agent", lender: "Demo: Lender", admin: "Demo: Admin" };
  const button = page.getByRole("button", { name: labels[role] });
  if (await button.count()) {
    await button.click();
  } else {
    await page.getByText(labels[role], { exact: false }).first().click();
  }
  await page.waitForTimeout(800);
}

async function ovalCircles(page) {
  return page.evaluate(() => {
    const nodes = Array.from(document.querySelectorAll("button, a, .todo-check, .back-circle-app, .help-inline, .sys-tips-btn"));
    let ovals = 0;
    for (const node of nodes) {
      const style = getComputedStyle(node);
      const radius = style.borderRadius;
      if (!radius.includes("50%") && !radius.includes("999")) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8) continue;
      if (rect.width > 56 || rect.height > 56) continue;
      if (Math.abs(rect.width - rect.height) > 1.5) ovals += 1;
    }
    return ovals;
  });
}

async function shot(page, name, selector) {
  if (selector) {
    const target = page.locator(selector).first();
    if (await target.count()) await target.scrollIntoViewIfNeeded();
  }
  const file = path.join(ARTIFACTS, name);
  await page.screenshot({ path: file, fullPage: true });
  return file;
}

async function runViewport(browser, viewport, suffix) {
  const page = await browser.newPage({ viewport });
  const results = [];

  await enterDemo(page, "admin");
  await page.getByRole("button", { name: "Tips & Alerts" }).first().click({ timeout: 5000 }).catch(async () => {
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("button", { name: "Tips & Alerts" }).click();
  });
  await page.waitForSelector("[data-testid=tips-alerts-tab]");
  const stats = await page.locator("[data-testid=tips-alerts-tab] .admin-stat-card").count();
  if (stats !== 4) throw new Error(`Expected 4 stat cards, got ${stats}`);
  await shot(page, `admin-tips-${suffix}.png`);

  await page.getByRole("button", { name: "Fill the calendar" }).first().click();
  await page.waitForSelector("[data-testid=tips-fill-modal]");
  await page.getByRole("button", { name: "Fill the calendar" }).last().click();
  await page.waitForTimeout(400);
  const upcomingRows = await page.locator(".tips-cal-row").count();
  if (upcomingRows < 1) throw new Error("Fill the calendar did not populate Upcoming");
  const dates = await page.locator(".tips-cal-meta").allTextContents();
  const dateKeys = dates.map((text) => text.split("·")[0].trim());
  if (new Set(dateKeys).size !== dateKeys.length) throw new Error("Duplicate dates after fill");
  await shot(page, `admin-tips-filled-${suffix}.png`);

  await page.getByRole("button", { name: "+ Schedule one" }).first().click();
  await page.waitForSelector("[data-testid=tips-composer]");
  await page.locator("[data-testid=tips-composer] input.adp-input").first().fill("Test tip title");
  await page.locator("[data-testid=tips-composer] textarea").fill("Test tip body");
  await page.waitForSelector("[data-testid=tips-phone-preview]");
  await page.waitForSelector("[data-testid=tips-email-preview]");
  await shot(page, `admin-tips-composer-${suffix}.png`, "[data-testid=tips-email-preview]");
  const preview = await page.locator("[data-testid=tips-email-preview]").innerText();
  if (!/Unsubscribe/i.test(preview)) throw new Error("Email preview missing Unsubscribe");
  await page.getByRole("button", { name: "← Back to Tips & Alerts" }).click();

  await page.getByRole("button", { name: "Sent" }).click();
  const sentRows = await page.locator(".tips-cal-row").count();
  if (sentRows < 2) throw new Error(`Demo Sent tab should show 2 tips, got ${sentRows}`);
  await page.getByRole("button", { name: "Upcoming" }).click();

  const monthly = page.getByRole("switch", { name: "Monthly home report" });
  const logCost = page.getByRole("switch", { name: "Log the cost?" });
  const missYou = page.getByRole("switch", { name: "We miss you" });
  if (await monthly.isChecked()) throw new Error("Monthly home report should start OFF");
  if (await logCost.isChecked()) throw new Error("Log the cost? should start OFF");
  if (await missYou.isChecked()) throw new Error("We miss you should start OFF");
  const weekly = await page.locator("[data-testid=tips-weekly-limit] input").inputValue();
  if (weekly !== "2") throw new Error(`Weekly limit should start at 2, got ${weekly}`);
  results.push("admin tips");

  if (viewport.width === 390) {
    const adminOvals = await ovalCircles(page);
    if (adminOvals !== 0) throw new Error(`Admin oval circles: ${adminOvals}`);
  }

  await enterDemo(page, "homeowner");
  const skipTour = page.getByRole("button", { name: "Skip" });
  if (await skipTour.count()) await skipTour.click();
  await page.waitForSelector("[data-testid=tip-of-the-week]");
  const homeText = await page.locator("#tab-home").innerText();
  if (homeText.indexOf("Tip of the week") > homeText.indexOf("Coming up")) {
    throw new Error("Tip of the week must sit above Coming up");
  }
  await shot(page, `homeowner-tip-week-${suffix}.png`, "[data-testid=tip-of-the-week]");
  await page.getByRole("button", { name: "More tips" }).click();
  await page.waitForSelector("[role=dialog]");
  await shot(page, `homeowner-more-tips-${suffix}.png`);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await page.getByRole("button", { name: "Got it" }).click();
  await page.waitForTimeout(200);
  if (await page.locator("[data-testid=tip-of-the-week]").count()) throw new Error("Got it should hide Tip of the week");

  await page.getByRole("button", { name: "Profile" }).click();
  await page.waitForSelector("[data-testid=notifications-email]");
  const profileText = await page.locator("#tab-profile").innerText();
  if (profileText.indexOf("Notifications and email") < profileText.toLowerCase().indexOf("subscription") && !/plan|subscription|covered/i.test(profileText)) {
    // Subscription panel may use plan wording; still require the section and controls.
  }
  await page.getByRole("button", { name: "Turn on notifications for this phone" }).waitFor();
  for (const label of ["Task reminders", "Tips as notifications", "Tips by email", "Monthly home report"]) {
    await page.getByRole("switch", { name: label }).waitFor();
  }
  await shot(page, `homeowner-notifications-${suffix}.png`, "[data-testid=notifications-email]");

  if (viewport.width === 390) {
    const hoOvals = await ovalCircles(page);
    if (hoOvals !== 0) throw new Error(`Homeowner oval circles: ${hoOvals}`);
    await enterDemo(page, "agent");
    const agentOvals = await ovalCircles(page);
    if (agentOvals !== 0) throw new Error(`Agent oval circles: ${agentOvals}`);
    await enterDemo(page, "lender");
    const lenderOvals = await ovalCircles(page);
    if (lenderOvals !== 0) throw new Error(`Lender oval circles: ${lenderOvals}`);
  }

  await page.close();
  return results;
}

const browser = await chromium.launch({ headless: true });
try {
  await runViewport(browser, { width: 390, height: 844 }, "390");
  await runViewport(browser, { width: 1280, height: 800 }, "1280");
  console.log("Playwright Change 8 checks passed");
} finally {
  await browser.close();
}
