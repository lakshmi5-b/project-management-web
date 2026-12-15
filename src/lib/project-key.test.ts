import { describe, expect, it } from "vitest";
import { statusCategory } from "@/lib/api/enums";
import { PROJECT_KEY_PATTERN, suggestProjectKey } from "./project-key";

describe("project keys (mirror the backend's ProjectKeys)", () => {
  it.each([
    ["Internal PMS Platform", "IPP"],
    ["Aapmor Project Management Platform Web", "APMP"],
    ["Payroll", "PAYR"],
    ["HR", "HR"],
  ])("suggests %s → %s", (name, key) => expect(suggestProjectKey(name)).toBe(key));

  it("validates the key format", () => {
    expect(PROJECT_KEY_PATTERN.test("PMS")).toBe(true);
    expect(PROJECT_KEY_PATTERN.test("pms")).toBe(false);
    expect(PROJECT_KEY_PATTERN.test("1PM")).toBe(false);
    expect(PROJECT_KEY_PATTERN.test("ABCDEFGHIJK")).toBe(false);
  });
});

describe("status groups", () => {
  it("groups standard and legacy statuses", () => {
    expect(statusCategory("New")).toBe("ToDo");
    expect(statusCategory("Assigned")).toBe("ToDo");
    expect(statusCategory("Testing")).toBe("InProgress");
    expect(statusCategory("Completed")).toBe("Done");
    expect(statusCategory("Closed")).toBe("Done");
  });

  it("prefers the group the API sends", () => expect(statusCategory("Testing", "Done")).toBe("Done"));
});
