import { expect, test } from "@playwright/test";

/**
 * The acceptance test from AGENTS.md, run headlessly.
 *
 * It needs the app and the realtime service already running:
 *   npm run dev          (or next start)
 *   npm run realtime:dev
 *
 * Two independent browser contexts, because two people are the product.
 */
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3200";

async function register(page: import("@playwright/test").Page, name: string) {
  const email = `${name.toLowerCase()}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  await page.goto(`${BASE}/register`);
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', "Passw0rd!2345");
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/, { timeout: 20_000 });
  return email;
}

async function createWorkspace(page: import("@playwright/test").Page, name: string) {
  await page.getByRole("button", { name: /new workspace/i }).first().click();
  const dialog = page.locator('[role="dialog"]');
  await dialog.locator("input").first().fill(name);
  await dialog.getByRole("button", { name: /create|open/i }).last().click();
  await page.waitForURL(/\/workspaces\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await page.locator(".monaco-editor").first().waitFor({ state: "visible", timeout: 30_000 });
  return page.url().split("?")[0];
}

test("two people converge on one file", async ({ browser }) => {
  const aliceCtx = await browser.newContext();
  const bobCtx = await browser.newContext();
  const alice = await aliceCtx.newPage();
  const bob = await bobCtx.newPage();

  await register(alice, "Alice");
  const roomUrl = await createWorkspace(alice, "pairing");

  // Bob is a stranger: he must be refused, not merely hidden from.
  await register(bob, "Bob");
  await bob.goto(roomUrl);
  await expect(bob.getByRole("button", { name: /request access/i })).toBeVisible();
  await expect(bob.locator(".monaco-editor")).toHaveCount(0);

  // Alice approves from the room panel. The panel is open by default, and the
  // People tab is selected automatically when someone is waiting.
  await bob.getByRole("button", { name: /request access/i }).click();
  const peopleTab = alice.locator("aside").getByRole("button", { name: /people/i }).first();
  await peopleTab.waitFor({ state: "visible", timeout: 20_000 }).catch(() => {});
  await peopleTab.click({ timeout: 20_000 }).catch(() => {});
  await alice.getByRole("button", { name: /^approve$/i }).first().click({ timeout: 30_000 });

  // The gate polls its own membership, so Bob arrives without a reload.
  await bob.locator(".monaco-editor").first().waitFor({ state: "visible", timeout: 40_000 });

  // Alice types, Bob reads.
  await alice.locator(".monaco-editor .view-lines").first().click({ position: { x: 120, y: 60 } });
  await alice.keyboard.press("Control+End");
  await alice.keyboard.type("\n// convergence from alice\n", { delay: 8 });
  const aliceTypedAt = Date.now();
  await expect(bob.locator(".monaco-editor").first()).toContainText("convergence from alice", {
    timeout: 20_000,
  });
  console.log(`[sync] alice -> bob arrived in ${Date.now() - aliceTypedAt} ms after typing`);

  // And back the other way.
  await bob.locator(".monaco-editor .view-lines").first().click({ position: { x: 120, y: 60 } });
  await bob.keyboard.press("Control+End");
  await bob.keyboard.type("// reply from bob\n", { delay: 8 });
  const bobTypedAt = Date.now();
  await expect(alice.locator(".monaco-editor").first()).toContainText("reply from bob", {
    timeout: 20_000,
  });
  console.log(`[sync] bob -> alice arrived in ${Date.now() - bobTypedAt} ms after typing`);

  await aliceCtx.close();
  await bobCtx.close();
});
