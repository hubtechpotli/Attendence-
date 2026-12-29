"use client";
import { useState } from "react";
import { Avatar, StatusPill } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { formatDate, formatHM, weekday } from "@/domain/time";
import { cn } from "@/lib/cn";
import { STATUS_CODE, STATUS_LABEL, STATUS_TONE, TONE_SOFT } from "@/lib/status";
import { DayEditor, type EditDay } from "./day-editor";

export interface GridRow { id: string; name: string; team: string | null; image: string | null; rate: number | null; days: (EditDay & { reportMissing: boolean; holiday: string | null })[] }

function useEditor(canEdit: boolean) {
  const [day, setDay] = useState<EditDay | null>(null);
  const [open, setOpen] = useState(false);
  return {
    edit: (d: EditDay) => { if (canEdit && d.status !== "none") { setDay(d); setOpen(true); } },
    sheet: day && <Sheet open={open} onOpenChange={setOpen} title={day.name} description={formatDate(day.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}><DayEditor key={`${day.userId}${day.date}${day.status}`} day={day} onDone={() => setOpen(false)} /></Sheet>,
  };
}

export function DayList({ rows, canEdit }: { rows: GridRow[]; canEdit: boolean }) {
  const { edit, sheet } = useEditor(canEdit);
  return (
    <div className="card p-2 sm:p-3">
      <ul className="divide-y divide-line">
        {rows.map((r) => {
          const d = r.days[0];
          return (
            <li key={r.id}>
              <button type="button" disabled={!canEdit} onClick={() => edit(d)} className="grid min-h-18 w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-[20px] px-3 py-3 text-left enabled:hover:bg-surface-2 sm:grid-cols-[auto_1.4fr_1fr_1fr_auto]">
                <Avatar name={r.name} image={r.image} />
                <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span><span className="block truncate text-[13px] text-muted">{r.team ?? "No team"}</span></span>
                <span className="tnum hidden sm:block">{d.checkIn ? <>{formatHM(d.checkIn)}{d.checkOut && <span className="text-muted"> to {formatHM(d.checkOut)}</span>}</> : <span className="text-muted">No check-in</span>}</span>
                <span className="hidden truncate text-[13px] text-muted sm:block">{d.reportMissing ? <span className="text-red-text">Report missing</span> : d.outside ? "Outside office" : d.source && d.source !== "self" ? d.note : ""}</span>
                <span className="flex flex-col items-end gap-1"><StatusPill status={d.status} label={d.holiday ?? undefined} />{d.checkIn && <span className="tnum text-[13px] text-muted sm:hidden">{formatHM(d.checkIn)}</span>}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {sheet}
    </div>
  );
}

export function MonthGrid({ rows, dates, today, canEdit }: { rows: GridRow[]; dates: string[]; today: string; canEdit: boolean }) {
  const { edit, sheet } = useEditor(canEdit);
  return (
    <div className="card overflow-hidden p-2 sm:p-3">
      <div className="overflow-x-auto pb-1" tabIndex={0} role="region" aria-label="Month grid, scrolls sideways">
        <table className="border-separate border-spacing-[3px] text-center">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 min-w-32 bg-surface px-2 text-left text-[13px] font-medium text-muted sm:min-w-44">Name</th>
              {dates.map((d) => <th key={d} scope="col" className={cn("min-w-10 pb-1 text-[12px] leading-tight font-medium text-muted", d === today && "text-ink")}><span className="block">{"SMTWTFS"[weekday(d)]}</span><span className={cn("tnum mx-auto flex size-6 items-center justify-center rounded-full", d === today && "bg-primary text-on-primary")}>{Number(d.slice(8))}</span></th>)}
              <th scope="col" className="px-3 text-[13px] font-medium text-muted">Rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="sticky left-0 z-10 max-w-32 bg-surface px-2 text-left font-medium sm:max-w-44"><span className="block truncate">{r.name}</span></th>
                {r.days.map((d) => (
                  <td key={d.date} className="p-0">
                    <button type="button" disabled={!canEdit || d.status === "none"} onClick={() => edit(d)} title={`${formatDate(d.date, { day: "numeric", month: "short" })}: ${d.holiday ?? STATUS_LABEL[d.status]}${d.reportMissing ? ", report missing" : ""}`} aria-label={`${r.name}, ${formatDate(d.date, { day: "numeric", month: "long" })}: ${d.holiday ?? STATUS_LABEL[d.status]}`} className={cn("relative flex h-11 w-10 items-center justify-center rounded-xl text-[13px] font-semibold enabled:hover:ring-2 enabled:hover:ring-ink", d.status === "upcoming" || d.status === "none" ? "text-muted" : TONE_SOFT[STATUS_TONE[d.status]], d.status === "unpaid_leave" && "hatch")}>
                      {STATUS_CODE[d.status]}
                      {d.reportMissing && <span aria-hidden className="absolute top-1 right-1 size-1.5 rounded-full bg-red" />}
                    </button>
                  </td>
                ))}
                <td className="tnum px-3 font-semibold">{r.rate === null ? "–" : `${r.rate}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 px-2 pt-3 text-[13px] text-muted">{(["present", "late", "half_day", "absent", "paid_leave", "unpaid_leave", "holiday", "extra_day"] as const).map((s) => <span key={s}><b className="text-ink">{STATUS_CODE[s]}</b> {STATUS_LABEL[s]}</span>)}<span><span className="mr-1 inline-block size-1.5 rounded-full bg-red align-middle" />Report missing</span></p>
      {sheet}
    </div>
  );
}
