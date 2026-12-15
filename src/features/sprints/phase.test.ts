import { describe, expect, it } from "vitest";
import { sprint } from "@/tests/factories";
import { currentSprint, sprintPhase } from "./api";

describe("sprintPhase", () => {
  const s = sprint({ startDate: "2026-12-01T00:00:00", endDate: "2026-12-14T00:00:00" });

  it("derives the phase from dates while the server status is Planned", () => {
    expect(sprintPhase(s, "2026-11-30")).toBe("future");
    expect(sprintPhase(s, "2026-12-01")).toBe("active");
    expect(sprintPhase(s, "2026-12-14")).toBe("active");
    expect(sprintPhase(s, "2026-12-15")).toBe("closed");
  });

  it("respects an explicit server status", () => {
    expect(sprintPhase({ ...s, status: "Completed" }, "2026-12-05")).toBe("closed");
    expect(sprintPhase({ ...s, status: "Active" }, "2027-01-30")).toBe("active");
  });
});

describe("currentSprint", () => {
  it("prefers a sprint the server marks Active", () => {
    const a = sprint({ id: "a", status: "Active", startDate: "2020-01-01T00:00:00", endDate: "2020-01-14T00:00:00" });
    const b = sprint({ id: "b" });
    expect(currentSprint([b, a])?.id).toBe("a");
  });

  it("returns nothing when there are no sprints", () => {
    expect(currentSprint(undefined)).toBeUndefined();
    expect(currentSprint([])).toBeUndefined();
  });
});
