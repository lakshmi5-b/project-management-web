import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { ErrorState } from "./states";

describe("ErrorState", () => {
  it("shows the message and a retry button for ordinary failures", async () => {
    const retry = vi.fn();
    render(<ErrorState error={new ApiError(500, "Something went wrong. Try again.")} onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("explains a permission problem and offers no retry", () => {
    render(<ErrorState error={new ApiError(403, "You don't have permission to do that.")} onRetry={() => {}} />);
    expect(screen.getByText("You don't have access to this")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
