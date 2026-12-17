// Monaco ships every language, theme and worker inside node_modules. Copying
// that tree into public/ lets the browser load the editor from its own origin
// instead of reaching for a public CDN, so the first open is fast and a
// blocked or offline network does not break the product.
//
// Runs on postinstall so a fresh clone, CI, and a deploy all get the assets
// without anyone remembering a manual step.

import { cp, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(root, "node_modules", "monaco-editor", "min", "vs");
const target = join(root, "public", "monaco", "vs");

if (!existsSync(source)) {
  console.error(`[monaco] missing ${source}. Run npm install first.`);
  process.exit(1);
}

await rm(target, { recursive: true, force: true });
await mkdir(dirname(target), { recursive: true });
await cp(source, target, { recursive: true });
console.log(`[monaco] copied editor assets to public/monaco/vs`);
