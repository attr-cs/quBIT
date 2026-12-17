// Runs the web app and the realtime websocket service together.
// `node scripts/dev.mjs` -> next dev + tsx watch
// `node scripts/dev.mjs --prod` -> next start + tsx
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const prod = process.argv.includes("--prod");
const forwarded = process.argv.slice(2).filter((arg) => arg !== "--prod" && arg !== "--");
const isWindows = process.platform === "win32";
const npmCmd = isWindows ? "npm.cmd" : "npm";

const children = [];
let shuttingDown = false;

function launch(label, args, env = process.env) {
  const child = spawn(npmCmd, args, {
    cwd: root,
    env,
    stdio: "inherit",
    shell: isWindows,
  });
  child.on("exit", (code) => {
    if (shuttingDown) return;
    console.log(`[dev] ${label} exited with code ${code ?? 0}`);
    shutdown(code ?? 0);
  });
  child.on("error", (error) => {
    console.error(`[dev] ${label} failed to start:`, error.message);
    shutdown(1);
  });
  children.push(child);
  return child;
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.pid || child.exitCode !== null) continue;
    if (isWindows) {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  }
  setTimeout(() => process.exit(code), 500);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

// Realtime must not inherit the web server's PORT.
const realtimeEnv = { ...process.env };
delete realtimeEnv.PORT;
realtimeEnv.REALTIME_PORT = process.env.REALTIME_PORT ?? "1234";

launch(
  "realtime",
  ["exec", "--", "tsx", ...(prod ? [] : ["watch"]), "realtime/server.ts"],
  realtimeEnv,
);
launch("web", ["exec", "--", "next", prod ? "start" : "dev", ...forwarded]);
