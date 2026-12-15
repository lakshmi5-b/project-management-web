import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/overlays";
import { SessionProvider, type ClientSession } from "@/features/auth/session-context";
import type { DiscussionMessage, User } from "@/lib/api/types";
import { DiscussionThread } from "./collaboration-views";

const ada: User = { id: "u1", userName: "ada", email: "ada@aapmor.com", fullName: "Ada Admin", role: "Administrator", isActive: true };
const max: User = { id: "u2", userName: "max", email: "max@aapmor.com", fullName: "Max Member", role: "TeamMember", isActive: true };

function message(p: Partial<DiscussionMessage>): DiscussionMessage {
  return { id: "m", discussionId: "d1", authorId: ada.id, messageText: "", createdAt: "2026-12-14T09:00:00Z", ...p };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function renderThread(role: ClientSession["role"] = "Administrator") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const session: ClientSession = { id: ada.id, userName: "ada", fullName: ada.fullName, role, expiresAt: "2099-01-01T00:00:00Z" };
  render(
    <QueryClientProvider client={qc}>
      <TooltipProvider>
        <SessionProvider user={session}>
          <DiscussionThread id="thread-d1" projectId="p1" discussionId="d1" />
        </SessionProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

describe("Discussion thread", () => {
  const fetchMock = vi.fn<typeof fetch>();
  let messages: DiscussionMessage[];

  beforeEach(() => {
    // Out of order on purpose: the thread must read oldest first.
    messages = [
      message({ id: "m2", authorId: max.id, messageText: "Second, from Max", createdAt: "2026-12-14T10:00:00Z" }),
      message({ id: "m1", authorId: ada.id, messageText: "First line\nsecond line", createdAt: "2026-12-14T09:00:00Z" }),
    ];
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url === "/api/pms/users") return json(200, [ada, max]);
      if (url === "/api/pms/collaboration/discussions/d1/messages" && (init?.method ?? "GET") === "GET") {
        return json(200, messages);
      }
      if (url === "/api/pms/collaboration/discussions/d1/messages" && init?.method === "POST") {
        const saved = message({ id: "m3", messageText: JSON.parse(init.body as string).messageText, createdAt: "2026-12-14T11:00:00Z" });
        messages = [...messages, saved];
        return json(200, saved);
      }
      return json(404, { message: `Unexpected ${url}` });
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("shows every message oldest first, with the author's name", async () => {
    renderThread();
    const list = await screen.findByRole("list", { name: "Messages" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("First line");
    expect(items[1]).toHaveTextContent("Second, from Max");
    await waitFor(() => expect(within(items[1]).getByText("Max Member")).toBeInTheDocument());
  });

  it("posts a reply and adds it to the thread", async () => {
    const u = userEvent.setup();
    renderThread();
    await screen.findByRole("list", { name: "Messages" });
    await u.type(screen.getByLabelText("Reply"), "  Looks good to me  ");
    await u.click(screen.getByRole("button", { name: "Reply" }));

    await waitFor(() => expect(screen.getByText("Looks good to me")).toBeInTheDocument());
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(post![1]!.body as string)).toEqual({ messageText: "Looks good to me" });
    expect(screen.getByLabelText("Reply")).toHaveValue("");
  });

  it("hides the reply box from people who can't post", async () => {
    renderThread("Stakeholder");
    await screen.findByRole("list", { name: "Messages" });
    expect(screen.queryByLabelText("Reply")).not.toBeInTheDocument();
  });
});
