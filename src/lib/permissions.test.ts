import { describe, expect, it } from "vitest";
import { atLeast, canEdit, type Role } from "@/lib/permissions";

/**
 * These functions are the only thing standing between a viewer and writing to
 * someone else's file, so they are tested directly rather than through a page.
 */
describe("role policy", () => {
  it("lets owners and editors write, and nobody else", () => {
    expect(canEdit("owner")).toBe(true);
    expect(canEdit("editor")).toBe(true);
    expect(canEdit("viewer")).toBe(false);
  });

  it("orders roles owner > editor > viewer", () => {
    expect(atLeast("owner", "owner")).toBe(true);
    expect(atLeast("editor", "owner")).toBe(false);
    expect(atLeast("owner", "editor")).toBe(true);
    expect(atLeast("viewer", "editor")).toBe(false);
    expect(atLeast("viewer", "viewer")).toBe(true);
    expect(atLeast("editor", "viewer")).toBe(true);
  });

  it("never lets a viewer satisfy an editing requirement", () => {
    const roles: Role[] = ["viewer", "editor", "owner"];
    for (const role of roles) {
      expect(canEdit(role)).toBe(atLeast(role, "editor"));
    }
  });
});
