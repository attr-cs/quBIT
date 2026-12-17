import { describe, expect, it } from "vitest";
import { languageForFile } from "@/lib/utils";

/**
 * Detection decides which grammar Monaco loads. A wrong answer is not an error
 * the user sees; it is a file that opens as plain grey text.
 */
describe("languageForFile", () => {
  it("reads the common web extensions", () => {
    expect(languageForFile("index.ts")).toBe("typescript");
    expect(languageForFile("App.tsx")).toBe("typescript");
    expect(languageForFile("main.js")).toBe("javascript");
    expect(languageForFile("styles.css")).toBe("css");
    expect(languageForFile("README.md")).toBe("markdown");
    expect(languageForFile("schema.json")).toBe("json");
  });

  it("reads a second tier beyond the web", () => {
    expect(languageForFile("worker.py")).toBe("python");
    expect(languageForFile("main.go")).toBe("go");
    expect(languageForFile("lib.rs")).toBe("rust");
    expect(languageForFile("App.java")).toBe("java");
    expect(languageForFile("deploy.sh")).toBe("shell");
    expect(languageForFile("query.sql")).toBe("sql");
    expect(languageForFile("build.lua")).toBe("lua");
    expect(languageForFile("Main.kt")).toBe("kotlin");
  });

  it("recognises extensionless names", () => {
    expect(languageForFile("Dockerfile")).toBe("dockerfile");
    expect(languageForFile("dockerfile")).toBe("dockerfile");
    expect(languageForFile("Makefile")).toBe("makefile");
    expect(languageForFile("Gemfile")).toBe("ruby");
    expect(languageForFile("CMakeLists.txt")).toBe("cmake");
  });

  it("ignores case and takes the last extension", () => {
    expect(languageForFile("INDEX.TS")).toBe("typescript");
    expect(languageForFile("component.test.tsx")).toBe("typescript");
    expect(languageForFile("archive.tar.gz")).toBe("plaintext");
  });

  it("falls back to plain text instead of guessing", () => {
    expect(languageForFile("notes")).toBe("plaintext");
    expect(languageForFile("data.unknownext")).toBe("plaintext");
  });
});
