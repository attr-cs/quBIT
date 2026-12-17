import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".agents/**",
    ".claude/**",
    "node_modules/**",
    "drizzle/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    // Copied from node_modules/monaco-editor by postinstall. Third-party
    // build output is not ours to lint.
    "public/monaco/**",
  ]),
]);
