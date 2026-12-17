import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The realtime process runs outside Next.js, so it does not get .env.local
 * automatically. Load it before any module reads process.env.
 */
export function loadLocalEnv() {
  for (const name of [".env.local", ".env"]) {
    try {
      const raw = readFileSync(resolve(process.cwd(), name), "utf8");
      for (const line of raw.split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (!match) continue;
        const [, key, rawValue] = match;
        if (process.env[key] !== undefined) continue;
        const value = rawValue.replace(/^(['"])(.*)\1$/, "$2");
        process.env[key] = value;
      }
    } catch {
      // Try the next candidate.
    }
  }
}

loadLocalEnv();
