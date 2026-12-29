"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { resetDay, setDay } from "@/actions/attendance";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { DAY_STATUSES, type DayStatus, type ViewStatus } from "@/domain/attendance";
import { formatDate } from "@/domain/time";
import { cn } from "@/lib/cn";
import { STATUS_LABEL, STATUS_TONE, TONE_SOFT, TONE_SOLID } from "@/lib/status";
import { useAct } from "@/lib/use-act";

export interface EditDay { userId: string; name: string; date: string; status: ViewStatus; checkIn: string; checkOut: string; note: string | null; source: string | null; selfie: string | null; map: string | null; outside: boolean }

export function DayEditor({ day, onDone }: { day: EditDay; onDone: () => void }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const stored = (DAY_STATUSES as readonly string[]).includes(day.status);
  const [status, setStatus] = useState<DayStatus | null>(stored ? (day.status as DayStatus) : null);
  const [checkIn, setIn] = useState(day.checkIn);
  const [checkOut, setOut] = useState(day.checkOut);
  const [note, setNote] = useState("");
  const done = () => { onDone(); router.refresh(); };
  const atWork = status && !["absent", "paid_leave", "unpaid_leave", "holiday", "week_off"].includes(status);
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); act(() => setDay({ userId: day.userId, date: day.date, status, checkIn: atWork ? checkIn : "", checkOut: atWork ? checkOut : "", note }), { success: `${day.name}, ${formatDate(day.date, { day: "numeric", month: "short" })} saved`, onOk: done }); }}>
      {(day.note || day.outside || day.selfie || day.map) && (
        <div className="rounded-input bg-surface-2 px-4 py-3 text-muted">
          {day.note && <p>{day.note}</p>}
          <p className="flex flex-wrap gap-x-4">{day.outside && <span className="text-amber-text">Checked in outside the office</span>}{day.map && <a className="text-ink underline underline-offset-4" href={day.map} target="_blank" rel="noopener noreferrer">See location</a>}{day.selfie && <a className="text-ink underline underline-offset-4" href={`/api/files/${day.selfie}`} target="_blank">See selfie</a>}</p>
        </div>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Mark as</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Status">
          {DAY_STATUSES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={status === s} onClick={() => setStatus(s)} className={cn("press flex h-12 items-center gap-2 rounded-full px-4 font-medium", status === s ? "bg-primary text-on-primary" : TONE_SOFT[STATUS_TONE[s]])}>
              <span aria-hidden className={cn("size-2 rounded-full", TONE_SOLID[STATUS_TONE[s]])} />{STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </fieldset>
      {atWork && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Clocked in">{(p) => <Input {...p} type="time" value={checkIn} onChange={(e) => setIn(e.target.value)} />}</Field>
          <Field label="Clocked out">{(p) => <Input {...p} type="time" value={checkOut} onChange={(e) => setOut(e.target.value)} />}</Field>
        </div>
      )}
      <Field label="Why is this changing?" hint="They will see this note. It is also kept in the audit log.">{(p) => <Textarea {...p} rows={2} required minLength={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      <div className="flex gap-2 max-sm:flex-col-reverse">
        {day.source && <Button size="lg" variant="ghost" disabled={busy || note.trim().length < 3} onClick={() => act(() => resetDay({ userId: day.userId, date: day.date, note }), { success: "Entry cleared", onOk: done })}>Clear entry</Button>}
        <Button type="submit" size="lg" className="sm:ml-auto" busy={busy} disabled={!status}>Save change</Button>
      </div>
    </form>
  );
}
