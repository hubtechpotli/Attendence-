import "server-only";
import { and, between, eq, inArray } from "drizzle-orm";
import { Fragment } from "react";
import { db } from "@/db";
import { dailyReports, reportComments, users } from "@/db/schema";
import { worked } from "@/domain/attendance";
import { formatDate, formatDuration, formatTime, istDate, type MonthStr, monthEnd, monthStart } from "@/domain/time";
import { createT } from "@/i18n";
import { STATUS_TONE } from "@/lib/status";
import { now as clock } from "@/server/clock";
import { loadDays } from "@/server/services/days";
import { itemRows } from "@/server/services/reports";
import { tally } from "@/server/services/stats";
import { MonthCalendar } from "./month-calendar";
import { Comments, ReportItems } from "./report-view";
import { Card, CardTitle, StatusPill } from "./ui/kit";
import type { ReactNode } from "react";

/** One person's month: grid, day detail and totals. Shared by the employee calendar and the admin profile. */
export async function MonthView({ userId, month, day, locale, action }: { userId: string; month: MonthStr; day?: string; locale: string; action?: (date: string) => ReactNode }) {
  const t = createT(locale);
  const start = monthStart(month), end = monthEnd(month);
  const [{ days }, reports, items] = await Promise.all([
    loadDays(db, { start, end, userIds: [userId] }),
    db.select().from(dailyReports).where(and(eq(dailyReports.userId, userId), between(dailyReports.date, start, end))),
    itemRows({ start, end, userId }),
  ]);
  const comments = reports.length ? await db.select({ id: reportComments.id, reportId: reportComments.reportId, body: reportComments.body, createdAt: reportComments.createdAt, author: users.name }).from(reportComments).innerJoin(users, eq(users.id, reportComments.authorId)).where(inArray(reportComments.reportId, reports.map((r) => r.id))) : [];
  const list = days.get(userId) ?? [];
  if (!list.length) return <Card><p className="py-8 text-center text-muted">{t("status.none")}</p></Card>;
  const m = tally(list);
  const totals = [["sum.present", m.present + m.extra, "present"], ["sum.late", m.late, "late"], ["sum.half", m.half, "half_day"], ["sum.absent", m.absent, "absent"], ["sum.leave", m.leave, "paid_leave"], ["status.holiday", m.holidays, "holiday"]] as const;
  return (
    <MonthCalendar
      today={istDate(clock())}
      initial={day}
      key={month}
      days={list.map((d) => {
        const report = reports.find((r) => r.date === d.date && r.status === "submitted");
        const inAt = d.row?.checkInAt, outAt = d.row?.checkOutAt;
        return {
          date: d.date, status: d.status, holiday: d.holiday, reportMissing: !!d.row?.reportMissing,
          detail: (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[17px]">{formatDate(d.date, { weekday: "long", day: "numeric", month: "short" }, locale)}</h2>
                <StatusPill status={d.status} label={d.holiday ?? t(`status.${d.status}`)} />
              </div>
              {inAt && (
                <dl className="tnum mt-4 grid grid-cols-3 gap-2">
                  {[[t("cal.in"), formatTime(inAt, locale)], [t("cal.out"), formatTime(outAt, locale)], [t("cal.hours"), outAt ? formatDuration(outAt.getTime() - inAt.getTime()) : "–"]].map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="font-medium whitespace-nowrap">{v}</dd></div>)}
                </dl>
              )}
              {d.row?.note && d.row.source !== "self" && <p className="mt-3 text-muted">{d.row.note}</p>}
              {worked(d.status) && <div className="mt-4 border-t border-line pt-4">{report ? <ReportItems items={items.filter((i) => i.reportId === report.id)} notes={report.notes} noBrand={t("report.noBrand")} /> : <p className={d.row?.reportMissing ? "text-red-text" : "text-muted"}>{t(d.row?.reportMissing ? "cal.missing" : "cal.noReport")}</p>}</div>}
              {report && comments.some((c) => c.reportId === report.id) && <div className="mt-4"><Comments list={comments.filter((c) => c.reportId === report.id)} /></div>}
              {action?.(d.date)}
            </>
          ),
        };
      })}
      totals={
        <Card>
          <CardTitle action={m.rate !== null && <span className="tnum text-sm text-muted">{t("cal.attendance", { n: m.rate })}</span>}>{t("cal.totals")}</CardTitle>
          <dl className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-x-3 gap-y-3">
            {totals.map(([k, n, s]) => <Fragment key={k}><dt><StatusPill status={s} label={t(k)} className="px-2.5" /></dt><dd className="tnum text-lg font-semibold" data-tone={STATUS_TONE[s]}>{n}</dd></Fragment>)}
          </dl>
        </Card>
      }
    />
  );
}
