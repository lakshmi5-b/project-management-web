"use client";

import { useState } from "react";
import { toast } from "sonner";
import { TypeIcon, UserAvatar } from "@/components/shared/indicators";
import { LimitationNote } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { useRevealPoker, useStartPoker, useVotePoker } from "@/features/sprints/api";
import { useUserMap } from "@/features/users/api";
import type { PlanningPokerSession, WorkItem } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const DECK = [0, 1, 2, 3, 5, 8, 13, 21];

/**
 * SPR-05 planning poker. Start a session, vote, reveal; reveal writes the rounded average to the
 * item's story points. The API has no "get session" endpoint, so other people's votes appear only
 * after reveal and the session lives in this dialog.
 */
export function PlanningPokerDialog({ item, onClose }: { item: WorkItem; onClose: () => void }) {
  const start = useStartPoker();
  const vote = useVotePoker();
  const reveal = useRevealPoker(item.projectId);
  const users = useUserMap();
  const [session, setSession] = useState<PlanningPokerSession | null>(null);
  const [myVote, setMyVote] = useState<number | null>(null);

  const begin = async () => {
    if (!item.sprintId) return;
    try {
      setSession(await start.mutateAsync({ workItemId: item.id, sprintId: item.sprintId }));
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  const cast = async (points: number) => {
    if (!session) return;
    try {
      const res = await vote.mutateAsync({ sessionId: session.id, points });
      setMyVote(points);
      setSession((s) => (s ? { ...s, voteCount: res.voteCount } : res));
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  const doReveal = async () => {
    if (!session) return;
    try {
      const res = await reveal.mutateAsync(session.id);
      setSession(res);
      if (res.finalPoints !== null) toast.success(`${item.taskCode} estimated at ${res.finalPoints} points`);
    } catch {
      // Already reported by the mutation cache (toast); stay open so nothing is lost.
    }
  };

  const revealed = session?.status === "Revealed";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        title="Planning poker"
        description={
          <span className="flex items-center gap-1.5">
            <TypeIcon type={item.itemType} /> <span className="font-medium tabular-nums">{item.taskCode}</span> {item.title}
          </span>
        }
        footer={
          <>
            <Button onClick={onClose}>{revealed ? "Done" : "Close"}</Button>
            {session && !revealed && (
              <Button variant="primary" onClick={doReveal} loading={reveal.isPending} disabled={session.voteCount === 0}>
                Reveal cards
              </Button>
            )}
          </>
        }
      >
        {!item.sprintId ? (
          <LimitationNote>Add this item to a sprint first. The server ties poker sessions to a sprint.</LimitationNote>
        ) : !session ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-[13px] text-slate-700">
              Current estimate: <strong>{item.storyPoints ?? "none"}</strong>. Start a session, have everyone vote, then reveal.
            </p>
            <Button variant="primary" onClick={begin} loading={start.isPending}>
              Start session
            </Button>
          </div>
        ) : revealed ? (
          <div>
            <p className="text-[13px] text-slate-600">Agreed estimate (rounded average)</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{session.finalPoints ?? "—"}</p>
            <ul className="mt-4 flex flex-wrap gap-3">
              {session.votes?.map((v) => (
                <li key={v.userId} className="flex flex-col items-center gap-1">
                  <span className="flex h-14 w-10 items-center justify-center rounded-md border border-slate-300 text-lg font-semibold tabular-nums">
                    {v.points}
                  </span>
                  <UserAvatar name={users.get(v.userId)?.fullName ?? "Unknown"} id={v.userId} size="xs" />
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div>
            <p className="mb-3 text-[13px] text-slate-600">
              Pick your estimate. {session.voteCount} vote{session.voteCount === 1 ? "" : "s"} cast so far.
            </p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Story points">
              {DECK.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={myVote === n}
                  onClick={() => cast(n)}
                  disabled={vote.isPending}
                  className={cn(
                    "flex h-16 w-11 items-center justify-center rounded-md border text-lg font-semibold tabular-nums transition-transform hover:-translate-y-0.5",
                    myVote === n ? "border-brand-blue bg-brand-50 text-brand-700" : "border-slate-300 bg-surface text-slate-800",
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Others can vote on this session from their own screen only once session sharing is available on the server.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
