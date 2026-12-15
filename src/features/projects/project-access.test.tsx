import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { qk } from "@/lib/query-keys";
import { ProjectAccessGuard } from "./project-access";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useParams: () => ({ projectId: "p1" }),
  useRouter: () => ({ replace, push: vi.fn() }),
}));

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderGuard(qc: QueryClient) {
  render(
    <QueryClientProvider client={qc}>
      <ProjectAccessGuard>
        <p>Board content</p>
      </ProjectAccessGuard>
    </QueryClientProvider>,
  );
}

describe("ProjectAccessGuard", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => vi.stubGlobal("fetch", fetchMock));
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    replace.mockReset();
  });

  it("shows the project's screens to members", async () => {
    fetchMock.mockResolvedValue(json(200, { id: "p1", name: "Portal" }));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderGuard(qc);
    expect(screen.getByText("Board content")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(replace).not.toHaveBeenCalled();
  });

  it("hides the screen, drops the project's cached data and leaves when access is refused", async () => {
    fetchMock.mockResolvedValue(json(403, { message: "You do not have access to this project." }));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(qk.workItems("p1"), [{ id: "w1" }]);
    renderGuard(qc);

    expect(await screen.findByText("No access to this project")).toBeInTheDocument();
    expect(screen.queryByText("Board content")).not.toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/projects"));
    expect(qc.getQueryData(qk.workItems("p1"))).toBeUndefined();
  });
});
