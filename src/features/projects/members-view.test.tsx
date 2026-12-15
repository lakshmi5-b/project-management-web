import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/overlays";
import { SessionProvider, type ClientSession } from "@/features/auth/session-context";
import type { Project, ProjectMember, User } from "@/lib/api/types";
import { canManageMembers, MembersView } from "./members-view";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useParams: () => ({ projectId: "p1" }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/projects/p1/members",
  useRouter: () => ({ replace, push: vi.fn() }),
}));

const pm: User = { id: "pm1", userName: "pat", email: "pat@aapmor.com", fullName: "Pat Manager", role: "ProjectManager", isActive: true };
const dev: User = { id: "u2", userName: "dev", email: "dev@aapmor.com", fullName: "Dev Member", role: "TeamMember", isActive: true };
const newbie: User = { id: "u3", userName: "nia", email: "nia@aapmor.com", fullName: "Nia New", role: "TeamMember", isActive: true };
const sam: User = { id: "u5", userName: "sam", email: "sam@aapmor.com", fullName: "Sam Second", role: "TeamLead", isActive: true };
const gone: User = { id: "u4", userName: "old", email: "old@aapmor.com", fullName: "Old Leaver", role: "TeamMember", isActive: false };

const project = { id: "p1", name: "Portal", projectManagerId: pm.id } as Project;

function member(u: User, projectRole: string): ProjectMember {
  return {
    id: `m-${u.id}`,
    projectId: "p1",
    userId: u.id,
    userName: u.userName,
    fullName: u.fullName,
    email: u.email,
    globalRole: u.role,
    projectRole,
    assignedById: pm.id,
    assignedAt: "2026-12-01T00:00:00Z",
  };
}

function json(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderAs(user: User) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const session: ClientSession = { id: user.id, userName: user.userName, fullName: user.fullName, role: user.role, expiresAt: "2099-01-01T00:00:00Z" };
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <SessionProvider user={session}>
          <MembersView />
        </SessionProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("Project members", () => {
  // These click through multi-step dialogs; under full-suite load they can pass the 5 s default.
  vi.setConfig({ testTimeout: 20_000 });
  const fetchMock = vi.fn<typeof fetch>();

  beforeAll(() => {
    // jsdom lacks these; Radix popover and cmdk call them.
    Element.prototype.scrollIntoView ??= () => {};
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });
  let members: ProjectMember[];
  let refuse: Set<string>;

  beforeEach(() => {
    members = [member(pm, "ProjectManager"), member(dev, "TeamMember")];
    refuse = new Set();
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url === "/api/pms/projects/p1") return json(200, project);
      if (url.startsWith("/api/pms/users")) return json(200, [pm, dev, newbie, sam, gone]);
      // Nia and Sam have resource profiles; Sam is already half-booked elsewhere.
      if (url === "/api/pms/resources" && method === "GET")
        return json(200, [
          { id: "r3", userId: newbie.id, fullName: newbie.fullName, totalAllocationPercent: 0, isOnBench: true },
          { id: "r5", userId: sam.id, fullName: sam.fullName, totalAllocationPercent: 50, isOnBench: false },
        ]);
      if (url === "/api/pms/resources/allocate/bulk" && method === "POST") return json(200, []);
      if (url === "/api/pms/projects/p1/members" && method === "GET") return json(200, members);
      if (url === "/api/pms/projects/p1/members" && method === "POST") {
        const body = JSON.parse(init!.body as string) as { userId: string };
        if (refuse.has(body.userId)) return json(400, { message: "Cannot assign an inactive user." });
        const u = [newbie, sam].find((x) => x.id === body.userId)!;
        members = [...members, member(u, "TeamLead")];
        return json(200, members.at(-1));
      }
      const one = /^\/api\/pms\/projects\/p1\/members\/(\w+)$/.exec(url);
      if (one && method === "PUT") return json(200, members.find((m) => m.userId === one[1]));
      if (one && method === "DELETE") {
        members = members.filter((m) => m.userId !== one[1]);
        return json(204);
      }
      return json(404, { message: `Unexpected ${method} ${url}` });
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  const bodies = (method: string) =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === method)
      .map(([url, init]) => ({ url: String(url), body: init?.body ? JSON.parse(init.body as string) : undefined }));

  async function openAllocate(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole("button", { name: /allocate resources/i }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Nia New");
    return dialog;
  }

  it("allocates several people at once, sending the role as the API's number", async () => {
    const user = userEvent.setup();
    renderAs(pm);
    expect(await screen.findByText("Dev Member")).toBeInTheDocument();
    const dialog = await openAllocate(user);

    // Members already on the project are shown but can't be picked; inactive accounts aren't listed.
    expect(within(dialog).getByRole("checkbox", { name: /dev member/i })).toBeDisabled();
    expect(within(dialog).queryByText("Old Leaver")).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("checkbox", { name: /nia new/i }));
    await user.click(within(dialog).getByRole("checkbox", { name: /sam second/i }));
    await user.click(within(dialog).getByRole("combobox", { name: /project role/i }));
    await user.click(await screen.findByRole("option", { name: "Team Lead" }));
    const pct = within(dialog).getByLabelText(/allocation %/i);
    await user.clear(pct);
    await user.type(pct, "60");
    await user.click(within(dialog).getByRole("button", { name: "Allocate 2 people" }));

    // First they join the project, then their time is allocated so they leave the bench.
    await waitFor(() =>
      expect(bodies("POST").map((c) => ({ ...c, body: c.url.endsWith("bulk") ? { ...c.body, startDate: "<today>" } : c.body }))).toEqual([
        { url: "/api/pms/projects/p1/members", body: { userId: "u3", projectRole: 3 } },
        { url: "/api/pms/projects/p1/members", body: { userId: "u5", projectRole: 3 } },
        {
          url: "/api/pms/resources/allocate/bulk",
          body: {
            projectId: "p1",
            startDate: "<today>",
            endDate: null,
            defaultAllocationPercentage: 60,
            allocations: [{ resourceProfileId: "r3" }, { resourceProfileId: "r5" }],
          },
        },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByText("Sam Second")).toBeInTheDocument();
  });

  it("filters the list by search and asks for at least one person", async () => {
    const user = userEvent.setup();
    renderAs(pm);
    const dialog = await openAllocate(user);
    await user.click(within(dialog).getByRole("button", { name: "Allocate" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Choose at least one person");
    expect(bodies("POST")).toEqual([]);
    // Each person shows their account role.
    expect(within(dialog).getByRole("checkbox", { name: /sam second.*team lead$/i })).toBeInTheDocument();

    await user.type(within(dialog).getByRole("searchbox", { name: /search people/i }), "sam");
    expect(within(dialog).getByText("Sam Second")).toBeInTheDocument();
    expect(within(dialog).queryByText("Nia New")).not.toBeInTheDocument();
  });

  it("keeps the people who failed selected and says why", async () => {
    refuse = new Set([sam.id]);
    const user = userEvent.setup();
    renderAs(pm);
    const dialog = await openAllocate(user);
    await user.click(within(dialog).getByRole("checkbox", { name: /nia new/i }));
    await user.click(within(dialog).getByRole("checkbox", { name: /sam second/i }));
    await user.click(within(dialog).getByRole("button", { name: "Allocate 2 people" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Couldn't allocate Sam Second: Cannot assign an inactive user.");
    // Nia was added (now on the project); only Sam is still selected for a retry.
    await waitFor(() => expect(within(dialog).getByRole("checkbox", { name: /nia new/i })).toBeDisabled());
    expect(within(dialog).getByRole("checkbox", { name: /sam second/i })).toBeChecked();
    expect(within(dialog).getByRole("button", { name: "Allocate" })).toBeInTheDocument();
  });

  it("removes a member after confirming, but never the project manager", async () => {
    const user = userEvent.setup();
    renderAs(pm);
    expect(await screen.findByRole("button", { name: "Remove Pat Manager" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Remove Dev Member" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(bodies("DELETE").map((c) => c.url)).toEqual(["/api/pms/projects/p1/members/u2"]));
    await waitFor(() => expect(screen.queryByText("Dev Member")).not.toBeInTheDocument());
  });

  it("is read-only for people who can't manage members", async () => {
    renderAs(dev);
    expect(await screen.findByText("Pat Manager")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /allocate resources/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^remove /i })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /project role for/i })).not.toBeInTheDocument();
  });
});

describe("canManageMembers", () => {
  const ms = [member(pm, "ProjectManager"), member(dev, "TeamMember")];
  it("follows the API: admins, the project's manager, or a member holding the ProjectManager role", () => {
    expect(canManageMembers({ id: "x", role: "Administrator" }, project, ms)).toBe(true);
    expect(canManageMembers({ id: pm.id, role: "ProjectManager" }, project, ms)).toBe(true);
    expect(canManageMembers({ id: "other-pm", role: "ProjectManager" }, project, ms)).toBe(false);
    expect(canManageMembers({ id: "co-pm", role: "ProjectManager" }, project, [...ms, member({ ...pm, id: "co-pm" }, "ProjectManager")])).toBe(true);
    // A project role alone isn't enough: the API also requires the ProjectManager account role.
    expect(canManageMembers({ id: dev.id, role: "TeamMember" }, project, [member(dev, "ProjectManager")])).toBe(false);
    expect(canManageMembers({ id: "h", role: "HR" }, project, ms)).toBe(false);
  });
});
