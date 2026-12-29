"use client";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import type { ViewStatus } from "@/domain/attendance";
import { formatDate, weekday } from "@/domain/time";
import { useLocale, useT } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { STATUS_TONE, TONE_SOFT } from "@/lib/status";

export interface CalDay { date: string; status: ViewStatus; holiday: string | null; reportMissing: boolean; detail: ReactNode }

/** A month of days. Tapping one shows its detail beside the grid, or under it on phones. */
export function MonthCalendar({ days, today, initial, totals }: { days: CalDay[]; today: string; initial?: string; totals: ReactNode }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [picked, setPicked] = useState(() => days.find((d) => d.date === initial)?.date ?? days.find((d) => d.date === today)?.date ?? days[0]?.date);
  const day = days.find((d) => d.date === picked);
  // Weeks start on Monday, so the week off sits at the end.
  const lead = days.length ? (weekday(days[0].date) + 6) % 7 : 0;
  const move = (from: string, n: number) => {
    const next = days[days.findIndex((d) => d.date === from) + n];
    if (!next) return;
    setPicked(next.date);
    document.getElementById(`day-${next.date}`)?.focus();
  };
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[1.25fr_1fr]">
      <div className="card p-3 sm:p-5">
        <div className="mb-1 grid grid-cols-7 text-center text-[12px] text-muted" aria-hidden>
          {Array.from({ length: 7 }, (_, i) => <span key={i} className="py-1">{formatDate(`2024-01-0${i + 1}`, { weekday: "short" }, locale)}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {days.map((d, i) => (
            <button
              key={d.date}
              id={`day-${d.date}`}
              type="button"
              style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
              aria-pressed={picked === d.date}
              aria-label={`${formatDate(d.date, { weekday: "long", day: "numeric", month: "long" }, locale)}, ${d.holiday ?? t(`status.${d.status}`)}${d.reportMissing ? `, ${t("cal.missing")}` : ""}`}
              tabIndex={picked === d.date ? 0 : -1}
              onKeyDown={(e) => {
                const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
                if (step) { e.preventDefault(); move(d.date, step); }
              }}
              onClick={() => { setPicked(d.date); router.prefetch("/report"); }}
              className={cn(
                "press tnum relative flex aspect-square min-h-11 w-full items-center justify-center rounded-[14px] text-[15px] font-medium sm:rounded-[18px]",
                d.status === "upcoming" || d.status === "none" ? "text-muted" : TONE_SOFT[STATUS_TONE[d.status]],
                d.status === "none" && "opacity-45",
                d.status === "unpaid_leave" && "hatch",
                d.date === today && "ring-2 ring-ink ring-inset",
                picked === d.date && "bg-primary text-on-primary",
              )}
            >
              {Number(d.date.slice(8))}
              {d.reportMissing && <span aria-hidden className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-red" />}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        {day && <section key={day.date} aria-live="polite" className="card animate-rise p-5 sm:p-6">{day.detail}</section>}
        {totals}
      </div>
    </div>
  );
}
