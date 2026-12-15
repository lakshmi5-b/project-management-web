import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/api/types";
import { UserDialog } from "./user-dialogs";

const admin: User = { id: "a1", userName: "admin", email: "admin@aapmor.com", fullName: "Ada Admin", role: "Administrator", isActive: true };
const member: User = { id: "m1", userName: "member", email: "member@aapmor.com", fullName: "Max Member", role: "TeamMember", isActive: true };

function renderDialog(props: Partial<React.ComponentProps<typeof UserDialog>> = {}) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <UserDialog users={[admin, member]} meId={admin.id} onClose={onClose} {...props} />
    </QueryClientProvider>,
  );
  return { onClose };
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("Add user dialog", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => vi.stubGlobal("fetch", fetchMock));
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  async function fill(values: { name?: string; userName?: string; email?: string; password?: string }) {
    const u = userEvent.setup();
    if (values.name) await u.type(screen.getByLabelText(/Full name/), values.name);
    if (values.userName) await u.type(screen.getByLabelText(/Username/), values.userName);
    if (values.email) await u.type(screen.getByLabelText(/Email/), values.email);
    if (values.password) await u.type(screen.getByLabelText(/Temporary password/), values.password);
    await u.click(screen.getByRole("button", { name: "Add user" }));
  }

  it("rejects a short password and a taken username without calling the API", async () => {
    renderDialog();
    await fill({ name: "New Person", userName: "MEMBER", email: "new@aapmor.com", password: "short" });
    expect(await screen.findByText("Use at least 8 characters")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("catches a duplicate email before the server's database does", async () => {
    renderDialog();
    await fill({ name: "New Person", userName: "newperson", email: "Member@aapmor.com", password: "long-enough-1" });
    expect(await screen.findByText("Another user already has this email")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the new user with the role as a number", async () => {
    fetchMock.mockResolvedValue(json(201, { ...member, id: "n1", userName: "newperson" }));
    const { onClose } = renderDialog();
    await fill({ name: " New Person ", userName: "newperson", email: "new@aapmor.com", password: "long-enough-1" });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/pms/users");
    expect(JSON.parse(init!.body as string)).toEqual({
      userName: "newperson",
      email: "new@aapmor.com",
      password: "long-enough-1",
      fullName: "New Person",
      role: 4,
    });
  });

  it("shows the server's 409 on the username field", async () => {
    fetchMock.mockResolvedValue(json(409, { message: "Username already exists." }));
    const { onClose } = renderDialog();
    await fill({ name: "New Person", userName: "someone", email: "new@aapmor.com", password: "long-enough-1" });
    expect(await screen.findByText("This username is taken")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("Edit user dialog", () => {
  it("locks your own Administrator role", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <UserDialog user={admin} users={[admin, member]} meId={admin.id} onClose={() => {}} />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText(/Role/)).toBeDisabled();
    expect(screen.getByText("You can't remove your own Administrator role.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Username/)).toBeDisabled();
  });
it("shows and keeps the HR role", () => {
    const hr: User = { id: "h1", userName: "hr", email: "hr@aapmor.com", fullName: "Hana HR", role: "HR", isActive: true };
    render(
      <QueryClientProvider client={new QueryClient()}>
        <UserDialog user={hr} users={[admin, member, hr]} meId={admin.id} onClose={() => {}} />
      </QueryClientProvider>,
    );
    const select = screen.getByRole("combobox", { name: /Role/ });
    expect(select).toBeEnabled();
    expect(select).toHaveTextContent("HR");
  });

  it("never shows an unknown role as a different one, and blocks saving it", () => {
    const odd = { ...member, id: "o1", role: "Auditor" } as unknown as User;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <UserDialog user={odd} users={[admin, member, odd]} meId={admin.id} onClose={() => {}} />
      </QueryClientProvider>,
    );
    const select = screen.getByRole("combobox", { name: /Role/ });
    expect(select).toBeDisabled();
    expect(select).toHaveTextContent("Auditor");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });
});
