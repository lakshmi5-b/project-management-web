import { describe, expect, it } from "vitest";
import { riskScore } from "./api";

describe("riskScore", () => {
  it("multiplies impact by probability", () => {
    expect(riskScore({ impact: "High", probability: "High" })).toBe(9);
    expect(riskScore({ impact: "High", probability: "Low" })).toBe(3);
    expect(riskScore({ impact: "Low", probability: "Low" })).toBe(1);
  });

  it("treats an unknown level as low", () => {
    expect(riskScore({ impact: "Severe", probability: "Medium" })).toBe(2);
  });
});
