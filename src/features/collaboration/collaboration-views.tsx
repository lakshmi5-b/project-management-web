"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/shared/indicators";
import { ConfirmDialog, PageHeader, Meta } from "@/components/shared/page";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form-controls";
import { Dialog, DialogContent, Tooltip } from "@/components/ui/overlays";
import { Can, useCan } from "@/features/auth/session-context";
import { useActivityFeed } from "@/features/dashboards/api";
import { describeActivity } from "@/features/dashboards/home-view";
import { useProject } from "@/features/projects/api";
import { useUserMap } from "@/features/users/api";
import { toPlainText } from "@/lib/rich-text";
import { Icons } from "@/lib/ui/icons";
import { api, errorMessage } from "@/lib/api/client";
import type { Discussion, DiscussionMessage } from "@/lib/api/types";
import { formatDateTime, formatRelative } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { useDeleteRecord } from "@/lib/api/use-delete";
import { useUrlState } from "@/lib/use-url-state";
import { cn } from "@/lib/utils";

/* ------------------------------- Discussions ------------------------------- */

function useDiscussions(projectId: string) {
  return useQuery({
    queryKey: qk.discussions(projectId),
    queryFn: async ({ signal }) =>
      (await api.get<Discussion[]>(`collaboration/discussions/project/${projectId}`, undefined, signal)).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
  });
}

function useCreateDiscussion(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { title: string; firstMessage: string | null }) => api.post<Discussion>("collaboration/discussions", { projectId, ...v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.discussions(projectId) }),
  });
}

/** A thread's messages, oldest first. Only fetched once the thread is opened. */
function useDiscussionMessages(discussionId: string) {
  return useQuery({
    queryKey: qk.discussionMessages(discussionId),
    queryFn: async ({ signal }) =>
      (
        await api.get<DiscussionMessage[]>(`collaboration/discussions/${discussionId}/messages`, undefined, signal)
      ).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  });
}

function useReply(projectId: string, discussionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageText: string) =>
      api.post<DiscussionMessage>(`collaboration/discussions/${discussionId}/messages`, { messageText }),
    onSuccess: (saved) => {
      // Show the reply at once from the server's response, then refetch so the thread and the
      // list's count and "latest" preview match the server.
      if (saved?.id) {
        qc.setQueryData<DiscussionMessage[]>(qk.discussionMessages(discussionId), (old) =>
          old && !old.some((m) => m.id === saved.id) ? [...old, saved] : old,
        );
      }
      void qc.invalidateQueries({ queryKey: qk.discussionMessages(discussionId) });
      void qc.invalidateQueries({ queryKey: qk.discussions(projectId) });
    },
  });
}

/** COL-03 project discussions: a list of topics; opening one shows its thread and a reply box. */
export function DiscussionsView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const { data, isLoading, error, refetch } = useDiscussions(projectId);
  const users = useUserMap();
  const [creating, setCreating] = useState(false);
  // The open thread lives in the URL (?thread=<id>), so a link to a discussion opens it.
  const url = useUrlState();
  const openId = url.get("thread");
  const toggle = (id: string) => url.set({ thread: openId === id ? null : id });
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<Discussion | null>(null);
  const remove = useDeleteRecord("collaboration/discussions", qk.discussions(projectId));

  return (
    <div className="pb-10">
      <PageHeader
        crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]}
        title="Discussions"
        actions={
          <Can cap="discussion.create">
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Start discussion
            </Button>
          </Can>
        }
      />
      <div className="px-6">
        <div className="overflow-hidden rounded-card border border-line bg-surface">
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={4} cols={3} />
          ) : !data?.length ? (
            <EmptyState icon={Icons.chat} title="No discussions yet" description="Start a topic for questions that don't belong to a single work item." />
          ) : (
            <ul>
              {data.map((d) => {
                const author = users.get(d.createdById)?.fullName ?? "Unknown";
                const open = openId === d.id;
                const preview = d.latestMessageText ?? d.firstMessageText;
                const lastAt = d.latestMessageAt ?? d.createdAt;
                const panelId = `thread-${d.id}`;
                return (
                  <li key={d.id} className="border-b border-slate-100 last:border-b-0">
                    <div className={cn("flex items-start", open && "bg-slate-50")}>
                      <button
                        type="button"
                        onClick={() => toggle(d.id)}
                        aria-expanded={open}
                        aria-controls={panelId}
                        className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:-outline-offset-2"
                      >
                        <ChevronRight
                          className={cn(
                            "mt-2 size-4 shrink-0 text-slate-400 motion-safe:transition-transform",
                            open && "rotate-90",
                          )}
                          aria-hidden
                        />
                        <UserAvatar name={author} id={d.createdById} size="md" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-medium text-slate-900">{d.title}</span>
                          {preview && !open && (
                            <span className="block truncate text-[13px] text-slate-600">{preview}</span>
                          )}
                          <span className="block text-xs text-slate-500">
                            <Meta>
                              <span>Started by {author}</span>
                              <span>
                                {d.messageCount} {d.messageCount === 1 ? "message" : "messages"}
                              </span>
                              <span title={formatDateTime(lastAt)}>Last activity {formatRelative(lastAt)}</span>
                            </Meta>
                          </span>
                        </span>
                      </button>
                      {canDelete && (
                        <Tooltip content="Delete discussion">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="mr-3 mt-3 text-slate-400 hover:text-red-600"
                            aria-label={`Delete discussion ${d.title}`}
                            onClick={() => setDeleting(d)}
                          >
                            <Trash2 />
                          </Button>
                        </Tooltip>
                      )}
                    </div>
                    {open && <DiscussionThread id={panelId} projectId={projectId} discussionId={d.id} />}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      {creating && (
        <CreateDiscussionDialog
          projectId={projectId}
          onClose={() => setCreating(false)}
          onCreated={(id) => url.set({ thread: id })}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete "${deleting?.title ?? "discussion"}"?`}
        description="The discussion and every message in it are removed for everyone."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          if (openId === deleting.id) url.set({ thread: null });
          toast.success("Discussion deleted");
        }}
      />
    </div>
  );
}

/** The open thread: every message oldest first, then the reply box for people who can post. */
export function DiscussionThread({ id, projectId, discussionId }: { id: string; projectId: string; discussionId: string }) {
  const { data, isLoading, error, refetch } = useDiscussionMessages(discussionId);
  const users = useUserMap();
  const canPost = useCan("discussion.create");
  const canDelete = useCan("record.delete");
  const [deleting, setDeleting] = useState<DiscussionMessage | null>(null);
  const remove = useDeleteRecord("collaboration/messages", qk.discussionMessages(discussionId), qk.discussions(projectId));

  return (
    <div id={id} className="border-t border-slate-100 bg-slate-50/60 py-3 pl-11 pr-4 sm:pl-[4.5rem]">
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} className="py-6" />
      ) : isLoading ? (
        <div aria-busy aria-label="Loading messages">
          <TableSkeleton rows={2} cols={2} />
        </div>
      ) : !data?.length ? (
        <p className="py-2 text-[13px] text-slate-500">No messages in this discussion yet.</p>
      ) : (
        <ol className="flex flex-col gap-4" aria-label="Messages">
          {data.map((m) => {
            const name = users.get(m.authorId)?.fullName ?? "Unknown user";
            return (
              <li key={m.id} className="group flex items-start gap-3">
                <UserAvatar name={name} id={m.authorId} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-500">
                    <span className="mr-2 text-[13px] font-medium text-slate-900">{name}</span>
                    <time dateTime={m.createdAt} title={formatDateTime(m.createdAt)}>
                      {formatRelative(m.createdAt)}
                    </time>
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-5 text-slate-800">
                    {m.messageText}
                  </p>
                </div>
                {canDelete && (
                  <Tooltip content="Delete message">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="text-slate-400 opacity-0 hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100"
                      aria-label={`Delete message from ${name}`}
                      onClick={() => setDeleting(m)}
                    >
                      <Trash2 />
                    </Button>
                  </Tooltip>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {canPost && <ReplyBox projectId={projectId} discussionId={discussionId} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this message?"
        description="It's removed from the discussion for everyone."
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success("Message deleted");
        }}
      />
    </div>
  );
}

function ReplyBox({ projectId, discussionId }: { projectId: string; discussionId: string }) {
  const reply = useReply(projectId, discussionId);
  const [text, setText] = useState("");
  const fieldId = `reply-${discussionId}`;
  const send = async () => {
    const message = text.trim();
    if (!message || reply.isPending) return;
    try {
      await reply.mutateAsync(message);
      setText("");
    } catch (e) {
      // Keep the draft so nothing typed is lost; say what went wrong.
      toast.error(`Couldn't post the reply: ${errorMessage(e)}`);
    }
  };
  return (
    <div className="mt-4 border-t border-slate-200 pt-3">
      <label htmlFor={fieldId} className="sr-only">
        Reply
      </label>
      <Textarea
        id={fieldId}
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void send();
          }
        }}
        placeholder="Write a reply… (Ctrl+Enter to send)"
      />
      <div className="mt-2 flex justify-end">
        <Button size="sm" variant="primary" onClick={send} loading={reply.isPending} disabled={!text.trim()}>
          Reply
        </Button>
      </div>
    </div>
  );
}

function CreateDiscussionDialog({
  projectId,
  onClose,
  onCreated,
}: {
  projectId: string;
  onClose: () => void;
  onCreated: (discussionId: string) => void;
}) {
  const create = useCreateDiscussion(projectId);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [err, setErr] = useState<string | undefined>();
  const submit = async () => {
    if (title.trim().length < 3) {
      setErr("Give the topic a title");
      return;
    }
    try {
      const created = await create.mutateAsync({ title: title.trim(), firstMessage: message.trim() || null });
      toast.success("Discussion started");
      if (created?.id) onCreated(created.id);
      onClose();
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Start discussion"
        footer={
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit} loading={create.isPending}>
              Post
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="Topic" htmlFor="dc-title" required error={err}>
            <Input id="dc-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Message" htmlFor="dc-msg">
            <Textarea id="dc-msg" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------- Activity --------------------------------- */

const ENTITY_FILTERS = ["WorkItem", "Comment", "Document", "Approval", "Sprint", "Risk", "Issue", "ChangeRequest", "Project"];

/** COL-04 activity stream for one project, grouped by day. */
export function ActivityView() {
  const { projectId } = useParams<{ projectId: string }>();
  const { data: project } = useProject(projectId);
  const [take, setTake] = useState(100);
  const { data, isLoading, error, refetch, isFetching } = useActivityFeed(projectId, take);
  const users = useUserMap();
  const [entity, setEntity] = useState("");

  const groups = useMemo(() => {
    const out = new Map<string, NonNullable<typeof data>>();
    for (const a of data ?? []) {
      if (entity && a.entityType !== entity) continue;
      const day = new Date(a.createdAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      out.set(day, [...(out.get(day) ?? []), a]);
    }
    return [...out.entries()];
  }, [data, entity]);

  return (
    <div className="pb-10">
      <PageHeader crumbs={[{ label: "Projects", href: "/projects" }, { label: project?.name ?? "…" }]} title="Activity" />
      <div className="px-6">
        <div className="pb-3">
          <Select aria-label="Filter by type" value={entity} onChange={(e) => setEntity(e.target.value)} className="w-auto min-w-44">
            <option value="">All activity</option>
            {ENTITY_FILTERS.map((e) => (
              <option key={e} value={e}>
                {e.replace(/([a-z])([A-Z])/g, "$1 $2")}
              </option>
            ))}
          </Select>
        </div>
        <div className="rounded-card border border-line bg-surface">
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton rows={8} cols={3} />
          ) : groups.length === 0 ? (
            <EmptyState icon={Icons.history} title="No activity yet" description="Changes people make in this project will be listed here." />
          ) : (
            <>
              {groups.map(([day, list]) => (
                <section key={day}>
                  <h2 className="sticky top-0 border-b border-slate-100 bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-600">{day}</h2>
                  <ul>
                    {list.map((a) => {
                      const who = (a.userId && users.get(a.userId)?.fullName) || "System";
                      return (
                        <li key={a.id} className="flex items-start gap-3 border-b border-slate-100 px-4 py-2.5 last:border-b-0">
                          <UserAvatar name={who} id={a.userId} size="sm" />
                          <div className="min-w-0 flex-1 text-[13px]">
                            <p>
                              <span className="font-medium text-slate-900">{who}</span>{" "}
                              <span className="text-slate-600">{describeActivity(a.entityType, a.action)}</span>
                            </p>
                            {a.details && <p className="truncate text-xs text-slate-500">{toPlainText(a.details)}</p>}
                          </div>
                          <span className="shrink-0 text-xs text-slate-400" title={formatDateTime(a.createdAt)}>
                            {new Date(a.createdAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              {(data?.length ?? 0) >= take && (
                <div className="border-t border-line p-2 text-center">
                  <Button size="sm" variant="ghost" onClick={() => setTake((t) => t + 100)} loading={isFetching}>
                    Load older activity
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
