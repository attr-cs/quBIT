import "../realtime/env";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { Client } from "pg";
import { chromium, type BrowserContext, type Page } from "@playwright/test";

/**
 * Repeatable two-browser smoke run for the collaboration core.
 *
 * Two people sign up, share one workspace, type into the same file, and the
 * text must converge in both editors and survive a save. Set SMOKE_REUSE=1 to
 * run against an already running dev server. Screenshots land in
 * test-results/smoke/.
 *
 * Usage: npm run smoke:collab
 */

const ROOT = path.resolve(__dirname, "..");
const APP_URL = process.env.SMOKE_APP_URL ?? "http://localhost:3100";
const ARTIFACTS = path.join(ROOT, "test-results", "smoke");
const REUSE_SERVER = process.env.SMOKE_REUSE === "1";

type TestUser = { name: string; email: string; password: string };

function log(message: string) {
  console.log(`[smoke] ${message}`);
}

start().catch((error) => {
  console.error("[smoke] crashed:", error);
  process.exitCode = 1;
});

async function start() {
  await mkdir(ARTIFACTS, { recursive: true });
  const server = REUSE_SERVER ? null : await startServer();
  const browser = await chromium.launch();
  let guestContext: BrowserContext | null = null;
  let ownerContext: BrowserContext | null = null;

  try {
    log(`using ${APP_URL}`);
    const owner = makeUser("owner");
    const guest = makeUser("guest");

    ownerContext = await browser.newContext();
    const ownerPage = await signUp(ownerContext, owner);
    log("owner signed up");
    const workspaceUrl = await createWorkspace(ownerPage);
    log(`workspace created: ${workspaceUrl}`);
    const fileId = await findFileId(ownerPage, workspaceUrl);
    const fileUrl = `${workspaceUrl}?file=${fileId}`;

    guestContext = await browser.newContext();
    const guestPageHandle = await signUp(guestContext, guest);
    const guestId = testUserId(guestPageHandle);
    log("guest signed up");
    await joinWorkspace(workspaceUrl, guestId);

    const guestPage = await guestContext.newPage();
    await openEditor(ownerPage, fileUrl);
    log("owner editor open");
    await openEditor(guestPage, fileUrl);
    log("guest editor open");

    const marker = `qubit-${randomBytes(3).toString("hex")}`;
    await typeIntoEditor(ownerPage, `// ${marker}\n`);
    log(`typed ${marker}`);
    await waitForText(guestPage, marker);
    log("guest rendered the owner's edit");

    await ownerPage.keyboard.press("Control+s");
    const failures: string[] = [];
    const saved = await waitForSavedContent(fileId, marker);
    if (!saved) failures.push("The file was not saved to the database after Ctrl+S.");

    await ownerPage.screenshot({ path: path.join(ARTIFACTS, "owner.png") });
    await guestPage.screenshot({ path: path.join(ARTIFACTS, "guest.png") });

    if (failures.length > 0) {
      for (const failure of failures) console.error(`[smoke] FAIL - ${failure}`);
      process.exitCode = 1;
      return;
    }
    log(`PASS - both browsers converged on "${marker}" and it persisted`);
  } finally {
    await guestContext?.close().catch(() => undefined);
    await ownerContext?.close().catch(() => undefined);
    await browser.close().catch(() => undefined);
    if (server) await stopServer(server);
  }
}

function makeUser(label: string): TestUser {
  return {
    name: `Smoke ${label}`,
    email: `smoke-${label}-${randomBytes(4).toString("hex")}@qubit.test`,
    password: "smoke-test-password-1",
  };
}

async function signUp(context: BrowserContext, user: TestUser) {
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  await page.goto(`${APP_URL}/register`, { waitUntil: "domcontentloaded" });
  await page.getByLabel(/^name$/i).fill(user.name);
  await page.getByLabel(/^email$/i).fill(user.email);
  await page.getByLabel(/^password$/i).fill(user.password);
  const responsePromise = page.waitForResponse((response) => response.url().includes("/api/auth/sign-up"));
  await page.getByRole("button", { name: /create account/i }).click();
  const response = await responsePromise;
  if (!response.ok()) {
    throw new Error(`Sign-up failed with ${response.status()}: ${await response.text()}`);
  }
  const body = (await response.json().catch(() => ({}))) as { user?: { id?: string } };
  if (!body.user?.id) throw new Error("Sign-up did not return a user id.");
  await page.waitForURL(/dashboard/, { timeout: 30_000 });
  attachTestUserId(page, body.user.id);
  return page;
}

function attachTestUserId(page: Page, id: string) {
  (page as Page & { testUserId?: string }).testUserId = id;
}

function testUserId(page: Page) {
  const id = (page as Page & { testUserId?: string }).testUserId;
  if (!id) throw new Error("Missing test user id.");
  return id;
}

async function createWorkspace(page: Page) {
  // The page renders three identical triggers (header, empty state, footer);
  // clicking each in turn keeps the test resilient to layout changes.
  const triggers = page.getByRole("button", { name: /new workspace/i });
  const dialog = page.locator('[role="dialog"][data-state="open"]');
  for (let index = 0; index < (await triggers.count()); index += 1) {
    await triggers.nth(index).click({ timeout: 5000 }).catch(() => undefined);
    if (await dialog.isVisible().catch(() => false)) break;
  }
  await page.fill('input[name="name"]', `Smoke room ${randomBytes(3).toString("hex")}`);
  await page.getByRole("button", { name: /create workspace/i }).click();
  await page.waitForURL(/\/workspaces\/[0-9a-f-]{36}/, { timeout: 30_000 });
  const url = new URL(page.url());
  return `${url.origin}${url.pathname}`;
}

async function findFileId(page: Page, workspaceUrl: string) {
  await page.goto(workspaceUrl, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/file=/, { timeout: 30_000 });
  const match = page.url().match(/file=([0-9a-f-]{36})/);
  if (!match) throw new Error("The workspace did not open a starter file.");
  return match[1];
}

async function withDb<T>(work: (client: Client) => Promise<T>) {
  const client = new Client({
    connectionString:
      process.env.DATABASE_URL ?? "postgresql://postgres:admin@localhost:5432/qubit_app",
  });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

async function joinWorkspace(workspaceUrl: string, userId: string) {
  const workspaceId = workspaceUrl.split("/").pop();
  if (!workspaceId) throw new Error("Missing workspace id.");
  await withDb(async (client) => {
    await client.query(
      `INSERT INTO workspace_members (id, workspace_id, user_id, role)
       VALUES ($1, $2, $3, 'editor')
       ON CONFLICT (workspace_id, user_id) DO NOTHING`,
      [randomUUID(), workspaceId, userId],
    );
  });
}

async function openEditor(page: Page, fileUrl: string) {
  page.setDefaultTimeout(30_000);
  await page.goto(fileUrl, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".monaco-editor .view-lines", { timeout: 60_000 });
  await page.waitForTimeout(1500);
}

async function typeIntoEditor(page: Page, text: string) {
  await page.locator(".monaco-editor .view-lines").first().click({ position: { x: 120, y: 60 } });
  await page.keyboard.press("Control+Home");
  await page.keyboard.type(text, { delay: 10 });
}

async function waitForText(page: Page, text: string) {
  await page.waitForFunction(
    (needle) => document.querySelector(".monaco-editor")?.textContent?.includes(needle) ?? false,
    text,
    { timeout: 15_000 },
  );
}

async function waitForSavedContent(fileId: string, marker: string) {
  return withDb(async (client) => {
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const result = await client.query("SELECT content FROM files WHERE id = $1", [fileId]);
      if (String(result.rows[0]?.content ?? "").includes(marker)) return true;
      await sleep(500);
    }
    return false;
  });
}

async function startServer() {
  // Empty realtime URL tests the HTTPS sync transport used on Vercel, so the
  // smoke run does not depend on a separate websocket process.
  const child = spawn("npx", ["next", "dev", "--port", "3100"], {
    cwd: ROOT,
    env: { ...process.env, NEXT_PUBLIC_REALTIME_URL: "" },
    stdio: ["ignore", "pipe", "pipe"],
    shell: true,
  });

  const logs: string[] = [];
  child.stdout?.on("data", (chunk: Buffer) => logs.push(chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => logs.push(chunk.toString()));

  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`next dev exited early:\n${logs.join("")}`);
    try {
      const response = await fetch(`${APP_URL}/login`, { signal: AbortSignal.timeout(3000) });
      if (response.ok) return child;
    } catch {
      // still booting
    }
    await sleep(500);
  }
  throw new Error(`next dev did not become ready.\n${logs.join("")}`);
}

async function stopServer(child: ReturnType<typeof spawn>) {
  if (child.exitCode !== null) return;
  if (process.platform === "win32" && child.pid) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill();
  }
  await sleep(800);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
