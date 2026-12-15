import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Select } from "./select";

beforeAll(() => {
  // jsdom lacks these; Radix popover and cmdk call them.
  Element.prototype.scrollIntoView ??= () => {};
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function Controlled({ onPick }: Readonly<{ onPick: (v: string) => void }>) {
  const [v, setV] = useState("b");
  return (
    <>
      <label htmlFor="pick">Priority</label>
      <Select
        id="pick"
        value={v}
        onChange={(e) => {
          setV(e.target.value);
          onPick(e.target.value);
        }}
      >
        <option value="a">Low</option>
        <option value="b">Medium</option>
        <>
          <option value="c">High</option>
        </>
      </Select>
    </>
  );
}

describe("Select", () => {
  it("shows the current option and reports picks through onChange(e)", async () => {
    const u = userEvent.setup();
    const onPick = vi.fn();
    render(<Controlled onPick={onPick} />);

    const trigger = screen.getByLabelText("Priority");
    expect(trigger).toHaveTextContent("Medium");

    await u.click(trigger);
    await u.click(await screen.findByRole("option", { name: "High" }));

    expect(onPick).toHaveBeenCalledWith("c");
    expect(screen.getByLabelText("Priority")).toHaveTextContent("High");
  });

  it("works uncontrolled through a ref, like react-hook-form's register", async () => {
    const u = userEvent.setup();
    const ref = { current: null as HTMLSelectElement | null };
    const onChange = vi.fn();
    const onBlur = vi.fn();
    render(
      <Select aria-label="Type" name="type" defaultValue="task" ref={ref} onChange={onChange} onBlur={onBlur}>
        <option value="story">Story</option>
        <option value="task">Task</option>
      </Select>,
    );

    expect(ref.current?.value).toBe("task");
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveTextContent("Task");

    await u.click(screen.getByRole("combobox", { name: "Type" }));
    await u.click(await screen.findByRole("option", { name: "Story" }));

    expect(ref.current?.value).toBe("story");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalled();
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveTextContent("Story");
  });

  it("passes disabled to the visible control", () => {
    render(
      <Select aria-label="Role" disabled value="x" onChange={() => {}}>
        <option value="x">Admin</option>
      </Select>,
    );
    expect(screen.getByRole("combobox", { name: "Role" })).toBeDisabled();
  });
});
