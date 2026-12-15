import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/overlays";
import { SessionProvider, type ClientSession } from "@/features/auth/session-context";
import type { Project } from "@/lib/api/types";
import { ProjectsView } from "./projects-view";

vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/projects",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

const portal = {
  id: "p1",
  key: "IPP",
  name: "Internal PMS Platform",
  clientName: "Internal",
  projectType: "Internal",
  projectManagerId: "pm1",
  projectManagerName: "Pat Manager",
  priority: "High",
  status: "Active",
  startDate: "2026-12-10T00:00:00",
  endDate: "2027-06-10T00:00:00",
  isArchived: false,
} as unknown as Project;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderAs(session: Pick<ClientSession, "id" | "role">) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <SessionProvider user={{ userName: "x", fullName: "X", expiresAt: "2099-01-01T00:00:00Z", ...session }}>
          <ProjectsView />
        </SessionProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("Projects list › Allocate resources", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeAll(() => {
    Element.prototype.scrollIntoView ??= () => {};
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  beforeEach(() => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith("/api/pms/projects/p1/members")) return json(200, []);
      if (url.startsWith("/api/pms/projects")) return json(200, [portal]);
      if (url.startsWith("/api/pms/users")) return json(200, []);
      return json(200, []);
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  async function openMenu(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole("button", { name: "Actions for Internal PMS Platform" }));
    return screen.findByRole("menu");
  }

  it("is offered to the project's own manager and opens the allocation dialog", async () => {
    const user = userEvent.setup();
    renderAs({ id: "pm1", role: "ProjectManager" });
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("menuitem", { name: /allocate resources/i }));
    expect(await screen.findByRole("dialog", { name: "Allocate resources" })).toBeInTheDocument();
  });

  it("is offered to administrators", async () => {
    const user = userEvent.setup();
    renderAs({ id: "admin", role: "Administrator" });
    const menu = await openMenu(user);
    expect(within(menu).getByRole("menuitem", { name: /allocate resources/i })).toBeInTheDocument();
  });

  it("is hidden from a project manager who doesn't run this project", async () => {
    const user = userEvent.setup();
    renderAs({ id: "other-pm", role: "ProjectManager" });
    const menu = await openMenu(user);
    expect(within(menu).queryByRole("menuitem", { name: /allocate resources/i })).not.toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /edit details/i })).toBeInTheDocument();
  });
});
