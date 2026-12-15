"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react";
import { Combobox, type ComboOption } from "@/components/ui/combobox";

/**
 * Drop-in replacement for a native <select> with <option> children, drawn with the same list panel
 * as every other dropdown (the browser's own option list can't be styled and looked different).
 *
 * Call sites don't change: `value` + `onChange={(e) => e.target.value}` and react-hook-form's
 * `{...register("x")}` both keep working, because a visually hidden native <select> still holds the
 * value. Picking an option sets that element's value and fires a real `change` event on it, so
 * React's onChange and RHF see an ordinary select change. Closing the list fires `focusout` (onBlur).
 */
export function Select({
  className,
  children,
  id,
  value,
  defaultValue,
  disabled,
  ref,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  ...nativeProps
}: Readonly<ComponentProps<"select">>) {
  const options = readOptions(children);
  const native = useRef<HTMLSelectElement | null>(null);
  const fallbackId = useId();
  const triggerId = id ?? fallbackId;
  const controlled = value !== undefined;

  // Uncontrolled selects (RHF register, defaultValue) keep their value in the DOM element; mirror it
  // so the trigger shows the right label, including after RHF's reset() or setValue().
  const [domValue, setDomValue] = useState(() => String(defaultValue ?? options[0]?.value ?? ""));
  // Runs after every render on purpose: RHF changes the DOM value without telling React. It can't
  // loop, because it only sets state when the DOM and the mirror differ.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = native.current;
    if (!controlled && el && el.value !== domValue) setDomValue(el.value);
  });
  const current = controlled ? String(value) : domValue;

  const setRefs = useCallback(
    (el: HTMLSelectElement | null) => {
      native.current = el;
      assignRef(ref, el);
    },
    [ref],
  );

  const choose = (next: string) => {
    const el = native.current;
    if (!el) return;
    el.value = next;
    if (!controlled) setDomValue(next);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  return (
    <>
      <Combobox
        id={triggerId}
        value={current}
        onChange={choose}
        options={options}
        disabled={disabled}
        invalid={ariaInvalid === true || ariaInvalid === "true"}
        label={ariaLabel}
        className={className}
        onOpenChange={(open) => {
          if (!open) native.current?.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        }}
      />
      <select
        ref={setRefs}
        value={value}
        defaultValue={defaultValue}
        disabled={disabled}
        aria-hidden
        tabIndex={-1}
        className="sr-only"
        // RHF focuses the first invalid field; send that focus to the visible trigger.
        onFocus={() => document.getElementById(triggerId)?.focus()}
        {...nativeProps}
      >
        {children}
      </select>
    </>
  );
}

function assignRef<T>(ref: Ref<T> | undefined, el: T | null) {
  if (typeof ref === "function") ref(el);
  else if (ref) ref.current = el;
}

/** Flattens <option> children (through fragments and arrays) into list options. */
function readOptions(children: ReactNode): ComboOption[] {
  const out: ComboOption[] = [];
  const walk = (nodes: ReactNode) => {
    Children.forEach(nodes, (node) => {
      if (!isValidElement<{ value?: unknown; children?: ReactNode }>(node)) return;
      if (node.type === "option") {
        const label = textOf(node.props.children);
        const v = node.props.value;
        out.push({ value: typeof v === "string" || typeof v === "number" ? String(v) : label, label });
      } else {
        walk(node.props.children);
      }
    });
  };
  walk(children);
  return out;
}

function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}
