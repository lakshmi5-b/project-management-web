"use client";

import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/shared/indicators";
import { ConfirmDialog } from "@/components/shared/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Tooltip } from "@/components/ui/overlays";
import { RichText, RichTextEditor } from "@/components/ui/rich-text";
import { useCan, useSession } from "@/features/auth/session-context";
import { useActiveUsers, useUserMap } from "@/features/users/api";
import type { User } from "@/lib/api/types";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { qk } from "@/lib/query-keys";
import { formatDateTime, formatRelative } from "@/lib/format";
import { isEmptyRichText, isHtml, mentionIds } from "@/lib/rich-text";
import { useAddComment, useComments } from "../api";

/**
 * COL-01 comments and COL-02 @mentions, with rich text. Mentioned users get an in-app notification
 * from the backend.
 */
export function CommentsSection({ workItemId }: { workItemId: string }) {
  const { data, isLoading, error, refetch } = useComments(workItemId);
  const users = useUserMap();
  const canComment = useCan("comment.create");
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<string | null>(null);
  const remove = useDeleteRecord("collaboration/comments", qk.comments(workItemId));
  const sorted = useMemo(() => [...(data ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [data]);

  return (
    <div className="flex flex-col gap-4">
      {canComment && <CommentComposer workItemId={workItemId} />}
      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : error ? (
        <p role="alert" className="text-[13px] text-slate-600">
          Couldn&apos;t load comments.{" "}
          <button type="button" onClick={() => refetch()} className="font-medium text-brand-blue hover:underline">
            Try again
          </button>
        </p>
      ) : sorted.length === 0 ? (
        <p className="text-[13px] text-slate-500">No comments yet.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {sorted.map((c) => {
            const author = users.get(c.authorId);
            return (
              <li key={c.id} className="group flex gap-3">
                <UserAvatar name={author?.fullName ?? "Unknown user"} id={c.authorId} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px]">
                    <span className="font-medium text-slate-900">{author?.fullName ?? "Unknown user"}</span>{" "}
                    <time className="text-xs text-slate-500" dateTime={c.createdAt} title={formatDateTime(c.createdAt)}>
                      {formatRelative(c.createdAt)}
                    </time>
                  </p>
                  {isHtml(c.commentText) ? (
                    <RichText value={c.commentText} className="mt-0.5" />
                  ) : (
                    // Comments written before rich text: plain text, with "@Full Name" highlighted.
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-6 text-slate-800">
                      <MentionText text={c.commentText} users={[...users.values()]} />
                    </p>
                  )}
                </div>
                {canDelete && (
                  <Tooltip content="Delete comment">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="text-slate-400 opacity-0 hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100"
                      aria-label={`Delete comment from ${author?.fullName ?? "unknown user"}`}
                      onClick={() => setDeleting(c.id)}
                    >
                      <Trash2 />
                    </Button>
                  </Tooltip>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this comment?"
        description="It's removed from the work item for everyone."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting);
          toast.success("Comment deleted");
        }}
      />
    </div>
  );
}

/** Highlights "@Full Name" for known users. Plain text only; never rendered as HTML. */
function MentionText({ text, users }: { text: string; users: User[] }) {
  const names = users.map((u) => u.fullName).filter(Boolean).sort((a, b) => b.length - a.length);
  if (names.length === 0) return <>{text}</>;
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(@(?:${escaped.join("|")}))`, "g"));
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith("@") && names.includes(part.slice(1)) ? (
          <span key={i} className="rounded bg-brand-50 px-0.5 font-medium text-brand-700">
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function CommentComposer({ workItemId }: { workItemId: string }) {
  const me = useSession();
  const { data: users } = useActiveUsers();
  const add = useAddComment(workItemId);
  const [html, setHtml] = useState("");
  const [open, setOpen] = useState(false);
  const empty = isEmptyRichText(html);

  const submit = async () => {
    if (empty || add.isPending) return;
    // Mentions carry the user id, so two people with the same name are never confused.
    try {
      await add.mutateAsync({ commentText: html, mentionUserIds: mentionIds(html) });
      setHtml("");
      setOpen(false);
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  return (
    <div className="flex gap-3">
      <UserAvatar name={me.fullName} id={me.id} size="md" />
      <div className="min-w-0 flex-1">
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="w-full rounded-control border border-line bg-surface px-3 py-1.5 text-left text-[13px] text-slate-400 shadow-control transition-colors hover:border-slate-300"
          >
            Add a comment… type @ to mention someone
          </button>
        ) : (
          <>
            <RichTextEditor
              label="Add a comment"
              value={html}
              onChange={setHtml}
              placeholder="Add a comment… type @ to mention someone"
              mentionUsers={users}
              autoFocus
              minHeight={72}
              onSubmit={() => void submit()}
              onCancel={() => {
                if (empty) setOpen(false);
              }}
            />
            <div className="mt-2 flex items-center gap-2">
              <Button size="sm" variant="primary" onClick={submit} loading={add.isPending} disabled={empty}>
                Save
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setHtml("");
                  setOpen(false);
                }}
              >
                Cancel
              </Button>
              <span className="ml-auto text-xs text-slate-400">Ctrl+Enter to save</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
