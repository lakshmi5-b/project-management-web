"use client";

import {
  CodeIcon,
  ListBulletsIcon,
  ListNumbersIcon,
  QuotesIcon,
  TextBIcon,
  TextHTwoIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  type Icon as PhosphorIcon,
} from "@phosphor-icons/react";
import Mention from "@tiptap/extension-mention";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { UserAvatar } from "@/components/shared/indicators";
import { RICH_TEXT_ESCAPE } from "@/components/ui/overlays";
import type { User } from "@/lib/api/types";
import { sanitizeHtml, toHtml, toPlainText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

/* --------------------------------- Display --------------------------------- */

const noop = () => () => {};

/**
 * Shows stored rich text (or older plain text). The HTML is sanitised in the browser before it is
 * rendered; on the server, where there is no DOM to sanitise with, it falls back to plain text.
 */
export function RichText({ value, className }: { value: string | null | undefined; className?: string }) {
  const isClient = useSyncExternalStore(noop, () => true, () => false);
  const html = useMemo(() => (isClient && value ? sanitizeHtml(toHtml(value)) : null), [isClient, value]);
  if (html === null) {
    return <div className={cn("rich-text whitespace-pre-wrap", className)}>{toPlainText(value)}</div>;
  }
  return <div className={cn("rich-text", className)} dangerouslySetInnerHTML={{ __html: html }} />;
}

/* ---------------------------------- Editor --------------------------------- */

interface LiveValues {
  users: User[];
  mention: MentionState | null;
  onChange: (html: string) => void;
  onSubmit?: () => void;
  onCancel?: () => void;
}

/** Latest props and state for the editor callbacks, which are bound once when the editor is created. */
class Live {
  private values: LiveValues = { users: [], mention: null, onChange: () => {} };
  get() {
    return this.values;
  }
  set(values: LiveValues) {
    this.values = values;
  }
}

interface MentionState {
  items: User[];
  index: number;
  left: number;
  top: number;
  pick: (user: User) => void;
}

/**
 * Rich text editor (Tiptap): bold, italic, strikethrough, heading, lists, quote, code, auto-links and,
 * when `mentionUsers` is given, @mentions that store the user's id. `onChange` gets HTML, or "" when
 * the editor is empty.
 */
export function RichTextEditor({
  value,
  onChange,
  label,
  placeholder,
  mentionUsers,
  autoFocus,
  onSubmit,
  onCancel,
  className,
  minHeight = 96,
}: {
  value: string;
  onChange: (html: string) => void;
  label: string;
  placeholder?: string;
  /** People who can be @mentioned. Leave out to turn mentions off. */
  mentionUsers?: User[];
  autoFocus?: boolean;
  /** Ctrl/Cmd+Enter. */
  onSubmit?: () => void;
  /** Escape (when the mention list is closed). */
  onCancel?: () => void;
  className?: string;
  minHeight?: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mention, setMention] = useState<MentionState | null>(null);

  // The editor is created once; this holder lets its callbacks see the latest props and state.
  const [live] = useState(() => new Live());
  useEffect(() => {
    live.set({ users: mentionUsers ?? [], mention, onChange, onSubmit, onCancel });
  });

  const withMentions = mentionUsers !== undefined;

  /** Escape: close the mention list, else cancel editing, else just leave the field. */
  const escape = (dom: Element) => {
    const { mention: open, onCancel: cancel } = live.get();
    if (open) {
      setMention(null);
      return true;
    }
    if (cancel) cancel();
    else if (dom instanceof HTMLElement) dom.blur(); // a second Escape then reaches the dialog around it
    return true;
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } },
      }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
      ...(withMentions
        ? [
            Mention.configure({
              HTMLAttributes: { class: "mention" },
              suggestion: {
                char: "@",
                items: ({ query }: { query: string }) => {
                  const q = query.toLowerCase();
                  return live.get().users
                    .filter((u) => u.fullName.toLowerCase().includes(q) || u.userName.toLowerCase().includes(q))
                    .slice(0, 6);
                },
                render: () => {
                  const show = (props: {
                    items: User[];
                    clientRect?: (() => DOMRect | null) | null;
                    command: (attrs: { id: string; label: string }) => void;
                  }) => {
                    const rect = props.clientRect?.();
                    const wrap = wrapRef.current?.getBoundingClientRect();
                    if (!rect || !wrap || props.items.length === 0) return setMention(null);
                    setMention((prev) => ({
                      items: props.items,
                      index: Math.min(prev?.index ?? 0, props.items.length - 1),
                      left: Math.max(rect.left - wrap.left, 0),
                      top: rect.bottom - wrap.top + 4,
                      pick: (u) => props.command({ id: u.id, label: u.fullName }),
                    }));
                  };
                  return {
                    onStart: show,
                    onUpdate: show,
                    onExit: () => setMention(null),
                    onKeyDown: ({ event }: { event: KeyboardEvent }) => {
                      const m = live.get().mention;
                      if (!m) return false;
                      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                        const step = event.key === "ArrowDown" ? 1 : -1;
                        setMention({ ...m, index: (m.index + step + m.items.length) % m.items.length });
                        return true;
                      }
                      if (event.key === "Enter" || event.key === "Tab") {
                        m.pick(m.items[m.index]);
                        return true;
                      }
                      if (event.key === "Escape") {
                        setMention(null);
                        return true;
                      }
                      return false;
                    },
                  };
                },
              },
            }),
          ]
        : []),
    ],
    content: toHtml(value),
    autofocus: autoFocus ? "end" : false,
    editorProps: {
      attributes: {
        class: "rich-text rich-text-editor px-3 py-2 outline-none",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
        style: `min-height:${minHeight}px`,
      },
      handleKeyDown: (_view, event) => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          live.get().onSubmit?.();
          return true;
        }
        if (event.key === "Escape") return escape(_view.dom);
        return false;
      },
    },
    onUpdate: ({ editor: e }) => live.get().onChange(e.isEmpty ? "" : e.getHTML()),
  });

  // Inside a dialog or panel the key never reaches the editor (see keepOpenWhileEditing).
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const dom = editor.view.dom;
    const onEscape = () => void escape(dom);
    dom.addEventListener(RICH_TEXT_ESCAPE, onEscape);
    return () => dom.removeEventListener(RICH_TEXT_ESCAPE, onEscape);
    // escape reads only the live holder and a state setter, so it is safe to bind once per editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Follow outside changes to `value` (form reset, clearing after a comment is posted).
  useEffect(() => {
    if (!editor) return;
    const current = editor.isEmpty ? "" : editor.getHTML();
    if (value !== current) editor.commands.setContent(toHtml(value), { emitUpdate: false });
  }, [editor, value]);

  return (
    <div
      ref={wrapRef}
      className={cn(
        "relative rounded-control border border-line bg-surface shadow-control transition-[border-color,box-shadow] focus-within:border-brand-blue focus-within:shadow-focus",
        className,
      )}
    >
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
      {mention && (
        <ul
          role="listbox"
          aria-label="Mention someone"
          className="absolute z-30 w-64 rounded-card bg-surface p-1 shadow-popover animate-scale-in"
          style={{ left: mention.left, top: mention.top }}
        >
          {mention.items.map((u, i) => (
            <li
              key={u.id}
              role="option"
              aria-selected={i === mention.index}
              onMouseDown={(e) => {
                e.preventDefault(); // keep focus in the editor
                mention.pick(u);
              }}
              onMouseEnter={() => setMention({ ...mention, index: i })}
              className={cn(
                "flex items-center gap-2 rounded-control px-2 py-1.5 text-[13px]",
                i === mention.index && "bg-brand-50 text-ink",
              )}
            >
              <UserAvatar name={u.fullName} id={u.id} size="xs" />
              <span className="truncate">{u.fullName}</span>
              <span className="ml-auto text-xs text-slate-400">{u.userName}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const TOOLS: { key: string; label: string; icon: PhosphorIcon; run: (e: Editor) => void; active: (e: Editor) => boolean }[] = [
  { key: "bold", label: "Bold (Ctrl+B)", icon: TextBIcon, run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
  { key: "italic", label: "Italic (Ctrl+I)", icon: TextItalicIcon, run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic") },
  { key: "strike", label: "Strikethrough", icon: TextStrikethroughIcon, run: (e) => e.chain().focus().toggleStrike().run(), active: (e) => e.isActive("strike") },
  { key: "heading", label: "Heading", icon: TextHTwoIcon, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), active: (e) => e.isActive("heading", { level: 2 }) },
  { key: "bullets", label: "Bulleted list", icon: ListBulletsIcon, run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
  { key: "numbers", label: "Numbered list", icon: ListNumbersIcon, run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
  { key: "quote", label: "Quote", icon: QuotesIcon, run: (e) => e.chain().focus().toggleBlockquote().run(), active: (e) => e.isActive("blockquote") },
  { key: "code", label: "Code", icon: CodeIcon, run: (e) => e.chain().focus().toggleCode().run(), active: (e) => e.isActive("code") },
];

function Toolbar({ editor }: { editor: Editor | null }) {
  // Re-render the buttons when the selection or marks change, not on every keystroke elsewhere.
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => (e ? TOOLS.filter((t) => t.active(e)).map((t) => t.key).join(",") : ""),
  });
  const on = new Set((active ?? "").split(","));
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-line bg-canvas/60 px-1.5 py-1" role="toolbar" aria-label="Formatting">
      {TOOLS.map((t, i) => (
        <span key={t.key} className="flex items-center">
          {(i === 3 || i === 4 || i === 6) && <span className="mx-1 h-4 w-px bg-line" aria-hidden />}
          <button
            type="button"
            title={t.label}
            aria-label={t.label}
            aria-pressed={on.has(t.key)}
            disabled={!editor}
            onMouseDown={(e) => e.preventDefault()} // don't steal the selection
            onClick={() => editor && t.run(editor)}
            className={cn(
              "grid size-7 place-items-center rounded-control transition-colors",
              on.has(t.key) ? "bg-brand-100 text-brand-700" : "text-slate-600 hover:bg-slate-200/70 hover:text-ink",
            )}
          >
            <t.icon className="size-4" weight={on.has(t.key) ? "bold" : "regular"} aria-hidden />
          </button>
        </span>
      ))}
    </div>
  );
}
