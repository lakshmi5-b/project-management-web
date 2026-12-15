import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, errorMessage } from "./client";

function respond(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("api client", () => {
  const fetchMock = vi.fn<typeof fetch>();
  const assign = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(window, "location", { value: { ...window.location, assign, pathname: "/projects", search: "?x=1" }, writable: true });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    assign.mockReset();
  });

  it("calls the same-origin proxy and drops empty query values", async () => {
    fetchMock.mockResolvedValue(respond(200, [{ id: "1" }]));
    const data = await api.get("projects", { includeArchived: false, q: "", projectId: undefined });
    expect(data).toEqual([{ id: "1" }]);
    expect(fetchMock).toHaveBeenCalledWith("/api/pms/projects?includeArchived=false", expect.objectContaining({ method: "GET" }));
  });

  it("sends JSON bodies", async () => {
    fetchMock.mockResolvedValue(respond(200, { ok: true }));
    await api.post("risks", { a: 1 });
    const [, init] = fetchMock.mock.calls[0];
    expect(init?.body).toBe('{"a":1}');
    expect((init?.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("returns undefined for 204 No Content", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api.post("x")).resolves.toBeUndefined();
  });

  it("uses the server's message when there is one", async () => {
    fetchMock.mockResolvedValue(respond(409, { message: "Document is checked out by another user." }));
    await expect(api.post("documents/1/checkout")).rejects.toMatchObject({ status: 409, message: "Document is checked out by another user." });
  });

  it("falls back to a plain message per status", async () => {
    fetchMock.mockResolvedValue(new Response("oops", { status: 403 }));
    const err = await api.get("permissions").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(errorMessage(err)).toBe("You don't have permission to do that.");
  });

  it("sends the user to sign in when the session has expired", async () => {
    fetchMock.mockResolvedValue(respond(401));
    await expect(api.get("projects")).rejects.toMatchObject({ status: 401 });
    expect(assign).toHaveBeenCalledWith("/login?expired=1&next=%2Fprojects%3Fx%3D1");
  });

  it("reports network failures as offline", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.get("projects")).rejects.toMatchObject({ status: 0 });
  });
});
