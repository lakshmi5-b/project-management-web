import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "./same-origin";

const h = (init: Record<string, string>) => new Headers(init);

describe("isSameOriginRequest", () => {
  it("trusts Sec-Fetch-Site when the browser sends it", () => {
    expect(isSameOriginRequest(h({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isSameOriginRequest(h({ "sec-fetch-site": "cross-site", origin: "https://pmt.example", host: "pmt.example" }))).toBe(false);
    expect(isSameOriginRequest(h({ "sec-fetch-site": "same-site" }))).toBe(false);
  });

  it("compares Origin with the public host, not the container URL", () => {
    expect(isSameOriginRequest(h({ origin: "https://pmt.example", host: "pmt.example" }))).toBe(true);
    expect(isSameOriginRequest(h({ origin: "https://pmt.example", host: "29998b5bea2a:8080", "x-forwarded-host": "pmt.example" }))).toBe(true);
    expect(isSameOriginRequest(h({ origin: "https://evil.example", host: "pmt.example" }))).toBe(false);
    expect(isSameOriginRequest(h({ origin: "null", host: "pmt.example" }))).toBe(false);
  });

  it("lets through requests that carry neither header (not a browser cross-site write)", () => {
    expect(isSameOriginRequest(h({ host: "pmt.example" }))).toBe(true);
  });
});
