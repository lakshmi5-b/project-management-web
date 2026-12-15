import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { format } from "date-fns";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionProvider, type ClientSession } from "@/features/auth/session-context";
import type { Leave, User } from "@/lib/api/types";
import { LeaveView } from "./leave-view";

let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useSearchParams: () => search,
  usePathname: () => "/leave",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

const hr: User = { id: "hr1", userName: "hana", email: "hana@aapmor.com", fullName: "Hana HR", role: "HR", isActive: true };
const lead: User = { id: "tl1", userName: "lee", email: "lee@aapmor.com", fullName: "Lee Lead", role: "TeamLead", isActive: true };
const pm: User = { id: "pm1", userName: "pat", email: "pat@aapmor.com", fullName: "Pat Manager", role: "ProjectManager", isActive: true };
const dev: User = { id: "u2", userName: "dev", email: "dev@aapmor.com", fullName: "Dev Member", role: "TeamMember", isActive: true };

function leave(p: Partial<Leave>): Leave {
  return {
    id: "l1",
    userId: dev.id,
    fullName: dev.fullName,
    startDate: "2026-12-22T00:00:00",
    endDate: "2026-12-24T00:00:00",
    status: "Planned",
    reason: "Family trip",
    message: "Family trip",
    ...p,
  };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderAs(user: User) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const session: ClientSession = { id: user.id, userName: user.userName, fullName: user.fullName, role: user.role as ClientSession["role"], expiresAt: "2099-01-01T00:00:00Z" };
  render(
    <QueryClientProvider client={qc}>
      <SessionProvider user={session}>
        <LeaveView />
      </SessionProvider>
    </QueryClientProvider>,
  );
}

describe("Leave page", () => {
  // These click through multi-step dialogs; under full-suite load they can pass the 5 s default.
  vi.setConfig({ testTimeout: 20_000 });
  const fetchMock = vi.fn<typeof fetch>();
  let pending: Leave[];
  let mine: Leave[];

  beforeAll(() => {
    // jsdom lacks these; Radix popover and cmdk call them.
    Element.prototype.scrollIntoView ??= () => {};
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  });

  beforeEach(() => {
    search = new URLSearchParams();
    pending = [
      leave({}),
      leave({ id: "l2", userId: hr.id, fullName: hr.fullName, message: "Own request", reason: "Own request" }),
      // Addressed to the team lead; HR and admins can still decide it.
      leave({ id: "l3", approverId: lead.id, approverName: lead.fullName, message: "For Lee", reason: "For Lee" }),
    ];
    mine = [];
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url.startsWith("/api/pms/users")) return json(200, [hr, lead, dev]);
      if (url === "/api/pms/leave/pending/mine") return json(200, mine);
      if (url === "/api/pms/leave" && method === "POST") return json(200, leave({ id: "new", userId: hr.id }));
      if (url === "/api/pms/leave/pending") return json(200, pending);
      if (url.startsWith("/api/pms/leave/user/")) return json(200, []);
      if (url.startsWith("/api/pms/notifications") || url.startsWith("/api/pms/resources")) return json(200, []);
      const status = /^\/api\/pms\/leave\/(\w+)\/status$/.exec(url);
      if (status && method === "PATCH") {
        const id = status[1];
        pending = pending.filter((l) => l.id !== id);
        return json(200, { ...leave({ id }), status: "Approved" });
      }
      return json(404, { message: `Unexpected ${method} ${url}` });
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  function patchBodies() {
    return fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([url, init]) => ({ url: String(url), body: JSON.parse(init!.body as string) }));
  }

  it("opens on the review queue for HR, and approves in one click", async () => {
    const u = userEvent.setup();
    renderAs(hr);
    const queue = await screen.findByRole("list", { name: "Leave to review" });
    const rows = within(queue).getAllByRole("listitem");
    // l3 names Lee as approver, but HR can decide any request.
    expect(rows).toHaveLength(3);
    expect(rows[2]).toHaveTextContent("Waiting for Lee Lead");
    expect(within(rows[2]).getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent("Dev Member");
    expect(rows[0]).toHaveTextContent("Waiting for HR, a project manager or an administrator");
    expect(rows[0]).toHaveTextContent("3 days");
    expect(rows[0]).toHaveTextContent("Pending");

    await u.click(within(rows[0]).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(patchBodies()).toEqual([{ url: "/api/pms/leave/l1/status", body: { status: 2, reason: null } }]));
  });

  it("doesn't let an approver decide their own request", async () => {
    renderAs(hr);
    const queue = await screen.findByRole("list", { name: "Leave to review" });
    const own = within(queue).getAllByRole("listitem")[1];
    expect(own).toHaveTextContent("Your request");
    expect(within(own).queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  });

  it("rejects with the reason the requester will see", async () => {
    const u = userEvent.setup();
    renderAs(hr);
    const queue = await screen.findByRole("list", { name: "Leave to review" });
    await u.click(within(within(queue).getAllByRole("listitem")[0]).getByRole("button", { name: "Reject" }));
    await u.type(await screen.findByLabelText("Reason"), "Release week");
    await u.click(screen.getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(patchBodies()).toEqual([{ url: "/api/pms/leave/l1/status", body: { status: 3, reason: "Release week" } }]));
  });

  it("requires an approver, never offers yourself, and sends the one you pick", async () => {
    const u = userEvent.setup();
    renderAs(hr);
    await u.click(screen.getByRole("button", { name: /Request leave/ }));
    const dialog = await screen.findByRole("dialog", { name: "Request leave" });
    expect(within(dialog).queryByLabelText("Person")).not.toBeInTheDocument();

    await u.click(within(dialog).getByRole("button", { name: "Send request" }));
    expect(await within(dialog).findByText("Choose the first day")).toBeInTheDocument();
    expect(within(dialog).getByText("Choose who approves it")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);

    await u.click(within(dialog).getByRole("combobox", { name: /approver/i }));
    expect(screen.queryByRole("option", { name: /hana hr/i })).not.toBeInTheDocument();
    // Team members aren't offered as approvers.
    expect(screen.queryByRole("option", { name: /dev member/i })).not.toBeInTheDocument();
    await u.click(await screen.findByRole("option", { name: /lee lead/i }));
    expect(within(dialog).queryByText("Choose who approves it")).not.toBeInTheDocument();

    const today = format(new Date(), "EEEE d MMMM yyyy");
    await u.click(within(dialog).getByRole("button", { name: /first day/i }));
    await u.click(await screen.findByRole("button", { name: today }));
    await u.click(within(dialog).getByRole("button", { name: /last day/i }));
    await u.click(await screen.findByRole("button", { name: today }));
    await u.click(within(dialog).getByRole("button", { name: "Send request" }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => String(url) === "/api/pms/leave" && init?.method === "POST");
      expect(post).toBeDefined();
      expect(JSON.parse(post![1]!.body as string)).toMatchObject({ userId: hr.id, approverId: lead.id });
    });
  });

  it("still lets a team member decide an older request that names them", async () => {
    mine = [leave({ id: "l4", approverId: dev.id, approverName: dev.fullName, userId: lead.id, fullName: lead.fullName })];
    search = new URLSearchParams("tab=review");
    const u = userEvent.setup();
    renderAs(dev);
    const queue = await screen.findByRole("list", { name: "Leave to review" });
    const row = within(queue).getByRole("listitem");
    expect(row).toHaveTextContent("Lee Lead");
    expect(row).toHaveTextContent("Waiting for Dev Member");
    // Team members can't list everyone's leave.
    expect(screen.queryByRole("tab", { name: /All leave/ })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/pms/leave/pending")).toBe(false);

    await u.click(within(row).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(patchBodies()).toEqual([{ url: "/api/pms/leave/l4/status", body: { status: 2, reason: null } }]));
  });

  it("doesn't let a project manager decide a request addressed to someone else", async () => {
    renderAs(pm);
    const queue = await screen.findByRole("list", { name: "Leave to review" });
    const [open, , forLee] = within(queue).getAllByRole("listitem");
    expect(within(open).getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(forLee).toHaveTextContent("For the named approver");
    expect(within(forLee).queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  });

  it("opens a team member on their own leave, with no review tab", async () => {
    renderAs(dev);
    expect(await screen.findByText("No leave yet")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /To review/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Request leave/ })).toBeInTheDocument();
  });
});
