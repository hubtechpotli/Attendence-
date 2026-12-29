"use client";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { decideRegularisation } from "@/actions/attendance";
import { decideLeave, revokeLeave } from "@/actions/leave";
import { Confirm } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Avatar, Card, Pill } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { formatDateTime } from "@/domain/time";
import { cn } from "@/lib/cn";
import { useAct } from "@/lib/use-act";
import type { RequestRow } from "@/server/requests";

type Decision = "approve" | "half_day" | "reject";
const TONE = { approved: "green", rejected: "red", cancelled: "grey" } as const;

export function RequestQueue({ rows, done, canRevoke }: { rows: RequestRow[]; done: boolean; canRevoke: boolean }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [picked, setPicked] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState<RequestRow[] | null>(null);
  const [note, setNote] = useState("");
  const live = rows.filter((r) => picked.includes(r.id));

  const decide = (list: RequestRow[], d: Decision, why = "") =>
    act(
      async () => {
        const leave = list.filter((r) => r.type === "leave").map((r) => r.id), att = list.filter((r) => r.type === "attendance").map((r) => r.id);
        if (leave.length) { const r = await decideLeave({ ids: leave, approve: d !== "reject", note: why }); if (!r.ok) return r; }
        if (att.length) { const r = await decideRegularisation({ ids: att, decision: d === "approve" ? "present" : d, note: why }); if (!r.ok) return r; }
        return { ok: true as const, data: null };
      },
      { success: `${list.length === 1 ? list[0].name : `${list.length} requests`} ${d === "reject" ? "rejected" : "approved"}`, onOk: () => { setPicked([]); setRejecting(null); setNote(""); router.refresh(); }, onFail: () => router.refresh() },
    );

  return (
    <>
      <ul className="grid gap-3 lg:grid-cols-2">
        {rows.map((r) => {
          const on = picked.includes(r.id);
          return (
            <li key={r.id}>
              <Card className={cn("flex h-full flex-col gap-4", on && "ring-2 ring-ink")}>
                <div className="flex items-start gap-3">
                  <Avatar name={r.name} image={r.image} />
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{r.name}</p><p className="truncate text-[13px] text-muted">{r.team ?? "No team"}, asked {formatDateTime(r.at)}</p></div>
                  {done ? <Pill tone={TONE[r.status as keyof typeof TONE]}>{r.status[0].toUpperCase() + r.status.slice(1)}</Pill> : (
                    <button type="button" role="checkbox" aria-checked={on} aria-label={`Select ${r.name}`} onClick={() => setPicked(on ? picked.filter((x) => x !== r.id) : [...picked, r.id])} className="press -m-2 flex size-11 items-center justify-center">
                      <span className={cn("flex size-6 items-center justify-center rounded-lg border-2", on ? "border-primary bg-primary text-on-primary" : "border-grey")}>{on && <Check className="size-4" strokeWidth={3} />}</span>
                    </button>
                  )}
                </div>
                <div className="flex-1"><p className="font-semibold">{r.title}</p><p className="text-[13px] text-muted">{r.detail}</p><p className="mt-2">{r.reason}</p>{r.note && <p className="mt-2 rounded-input bg-surface-2 px-4 py-2.5 text-muted">{r.note}</p>}</div>
                {!done && (
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={busy} onClick={() => decide([r], "approve")}>{r.type === "attendance" ? "Mark present" : "Approve"}</Button>
                    {r.type === "attendance" && <Button variant="soft" disabled={busy} onClick={() => decide([r], "half_day")}>Half day</Button>}
                    <Button variant="danger" disabled={busy} onClick={() => setRejecting([r])}>Reject</Button>
                  </div>
                )}
                {done && canRevoke && r.type === "leave" && r.status === "approved" && <Confirm trigger={<Button variant="soft" size="sm" className="self-start">Undo this leave</Button>} title="Undo this leave?" action="Undo leave" success="Leave undone" run={() => revokeLeave({ id: r.id })}>Those days go back to normal and any leave balance used is returned.</Confirm>}
              </Card>
            </li>
          );
        })}
      </ul>
      {live.length > 0 && (
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-20 mt-3 flex animate-rise items-center gap-2 rounded-full bg-primary p-2 pl-5 text-on-primary lg:bottom-6">
          <span className="tnum flex-1 truncate font-medium">{live.length} selected</span>
          <Button variant="ghost" className="text-on-primary hover:bg-transparent" onClick={() => setRejecting(live)}>Reject</Button>
          <Button variant="accent" busy={busy} onClick={() => decide(live, "approve")}>Approve all</Button>
        </div>
      )}
      <Sheet open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)} title={rejecting?.length === 1 ? `Reject ${rejecting[0].name}'s request?` : `Reject ${rejecting?.length ?? 0} requests?`}>
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (rejecting) decide(rejecting, "reject", note); }}>
          <Field label="Reason" hint="They will see this in their inbox.">{(p) => <Textarea {...p} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          <Button type="submit" size="lg" block variant="danger" busy={busy}>Reject</Button>
        </form>
      </Sheet>
    </>
  );
}
