import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const palette = [
  "#C6FF3D",
  "#FF7A59",
  "#5B8CFF",
  "#F5C84C",
  "#FF5C9A",
  "#66E3C4",
  "#B48CFF",
  "#FF9F43",
] as const;

export function colorForId(id: string) {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }
  return palette[hash % palette.length];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "??";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function timeAgo(value: Date | number | string) {
  const date = value instanceof Date ? value : new Date(value);
  const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const languageByExtension: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  json: "json",
  md: "markdown",
  mdx: "markdown",
  css: "css",
  scss: "scss",
  html: "html",
  htm: "html",
  py: "python",
  rb: "ruby",
  go: "go",
  rs: "rust",
  java: "java",
  kt: "kotlin",
  swift: "swift",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  hpp: "cpp",
  cs: "csharp",
  php: "php",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  sql: "sql",
  yml: "yaml",
  yaml: "yaml",
  toml: "ini",
  xml: "xml",
  vue: "html",
  svelte: "html",
  lua: "lua",
  dart: "dart",
  scala: "scala",
  sc: "scala",
  r: "r",
  pl: "perl",
  pm: "perl",
  hs: "plaintext",
  ex: "elixir",
  exs: "elixir",
  erl: "elixir",
  zig: "plaintext",
  nim: "plaintext",
  clj: "clojure",
  cljs: "clojure",
  groovy: "groovy",
  gradle: "groovy",
  tf: "hcl",
  hcl: "hcl",
  proto: "protobuf",
  graphql: "graphql",
  gql: "graphql",
  ps1: "powershell",
  bat: "bat",
  cmd: "bat",
  asm: "mips",
  s: "mips",
  tex: "latex",
  jl: "julia",
  ml: "fsharp",
  fs: "fsharp",
  fsx: "fsharp",
  vb: "vb",
  sv: "systemverilog",
  v: "verilog",
  vhd: "plaintext",
  ini: "ini",
  env: "ini",
  cfg: "ini",
  conf: "ini",
  properties: "ini",
  csv: "plaintext",
  tsv: "plaintext",
  txt: "plaintext",
  diff: "diff",
  patch: "diff",
  astro: "html",
  hbs: "handlebars",
  ejs: "html",
  twig: "html",
  nix: "nix",
  sol: "solidity",
  wasm: "wat",
  wat: "wat",
};

/**
 * Filenames that carry no extension but still name a language. Without these a
 * Dockerfile or a Makefile opens as a blank sheet of plain text.
 */
const languageByFileName: Record<string, string> = {
  dockerfile: "dockerfile",
  containerfile: "dockerfile",
  makefile: "makefile",
  gemfile: "ruby",
  rakefile: "ruby",
  procfile: "plaintext",
  "cmakelists.txt": "cmake",
  ".gitignore": "plaintext",
  ".env": "ini",
};

export function languageForFile(name: string) {
  const base = name.split("/").pop()?.toLowerCase() ?? name.toLowerCase();
  if (base in languageByFileName) return languageByFileName[base];
  const extension = name.includes(".") ? name.split(".").pop()?.toLowerCase() : undefined;
  return extension ? (languageByExtension[extension] ?? "plaintext") : "plaintext";
}


export function isTextFile(name: string) {
  return languageForFile(name) !== "plaintext" || name.endsWith(".txt");
}
