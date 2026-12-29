import { and, desc, eq, isNull, or } from "drizzle-orm";
import { ChevronRight, Flame, NotebookPen, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ReportCountdown, TodayCard } from "@/components/employee/today-card";
import { buttonStyle } from "@/components/ui/button";
import { Avatar, Card, CardTitle, Pill, Progress, SegmentedBar } from "@/components/ui/kit";
import { db } from "@/db";
import { announcements, dailyReports, regularisationRequests } from "@/db/schema";
import { worked } from "@/domain/attendance";
import { isAdminRole } from "@/domain/roles";
import { formatDate, formatDateTime, formatHM, hmToSeconds, istDate, istSeconds, monthOf, monthStart } from "@/domain/time";
import { createT } from "@/i18n";
import { loadDays } from "@/server/services/days";
import { targetProgress } from "@/server/services/reports";
import { streaksFor, tally } from "@/server/services/stats";
import { now as clock } from "@/server/clock";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const v = await requireViewer();
  if (isAdminRole(v.role)) redirect("/admin");
  const t = createT(v.locale);
  const now = clock();
  const today = istDate(now);
  const [{ settings: s, days }, [report], [request], streaks, targets, [news]] = await Promise.all([
    loadDays(db, { start: monthStart(monthOf(today)), end: today, userIds: [v.id] }),
    db.select({ status: dailyReports.status }).from(dailyReports).where(and(eq(dailyReports.userId, v.id), eq(dailyReports.date, today))),
    db.select({ status: regularisationRequests.status, note: regularisationRequests.decisionNote }).from(regularisationRequests).where(and(eq(regularisationRequests.userId, v.id), eq(regularisationRequests.date, today))),
    streaksFor(db, v.id),
    targetProgress(db, v),
    db.select().from(announcements).where(or(isNull(announcements.teamId), v.teamId ? eq(announcements.teamId, v.teamId) : undefined)).orderBy(desc(announcements.createdAt)).limit(1),
  ]);
  const list = days.get(v.id) ?? [];
  const day = list.at(-1) ?? { kind: "working" as const, holiday: null, status: "none" as const, row: null };
  const m = tally(list);
  const secs = istSeconds(now);
  const locked = secs >= hmToSeconds(s.reportCutoff);
  const isIn = worked(day.status);
  const hour = secs / 3600;
  const summary = [
    { label: t("sum.present"), value: m.present + m.extra, tone: "green" as const },
    { label: t("sum.late"), value: m.late, tone: "amber" as const },
    { label: t("sum.half"), value: m.half, tone: "orange" as const },
    { label: t("sum.absent"), value: m.absent, tone: "red" as const },
    { label: t("sum.leave"), value: m.leave, tone: "blue" as const },
  ];

  return (
    <div className="space-y-3">
      <header className="flex items-center justify-between gap-4 px-1 pb-1">
        <div className="min-w-0">
          <p className="text-muted">{t(hour < 12 ? "greet.morning" : hour < 17 ? "greet.afternoon" : "greet.evening")}, {formatDate(today, { weekday: "short", day: "numeric", month: "short" }, v.locale)}</p>
          <h1 className="truncate text-[28px] leading-tight">{v.name.split(" ")[0]}</h1>
        </div>
        <Link href="/profile" aria-label={t("nav.profile")} className="press rounded-full lg:hidden"><Avatar name={v.name} image={v.image} size={48} /></Link>
      </header>

      <TodayCard
        key={`${today}-${day.row?.checkInAt?.toISOString()}-${day.row?.checkOutAt?.toISOString()}`}
        serverNow={now.toISOString()}
        times={{ checkInOpen: s.checkInOpen, onTimeUntil: s.onTimeUntil, halfDayAfter: s.halfDayAfter, checkInClose: s.checkInClose, reportCutoff: s.reportCutoff, clockOutEnabled: s.clockOutEnabled, allowExtraDay: s.allowExtraDay, locationCapture: s.locationCapture, selfieAtCheckIn: s.selfieAtCheckIn }}
        day={{ kind: day.kind, holiday: day.holiday, status: day.status, checkInAt: day.row?.checkInAt?.toISOString() ?? null, checkOutAt: day.row?.checkOutAt?.toISOString() ?? null, autoOut: day.row?.autoCheckOut ?? false }}
        request={request ?? null}
      />

      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px]">{t("home.report")}</h2>
              <p className="mt-1 text-muted">{!isIn && !report ? (locked ? t("home.reportLocked", { time: formatHM(s.reportCutoff) }) : t("home.reportAfterIn")) : <ReportCountdown serverNow={now.toISOString()} cutoff={s.reportCutoff} />}</p>
            </div>
            <Pill dot tone={report?.status === "submitted" ? "green" : locked && isIn ? "red" : report ? "amber" : "grey"}>{t(report?.status === "submitted" ? "home.reportSent" : report ? "home.reportDraft" : "home.reportTodo")}</Pill>
          </div>
          {(isIn || report) && (
            <Link href="/report" className={buttonStyle({ variant: report?.status === "submitted" || locked ? "soft" : "primary", size: "lg", block: true, className: "mt-5" })}>
              <NotebookPen /> {t(locked ? "home.viewReport" : report ? "home.editReport" : "home.writeReport")}
            </Link>
          )}
        </Card>

        <Card>
          <CardTitle action={<Link href="/calendar" className="flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink">{t("nav.calendar")} <ChevronRight className="size-4" /></Link>}>{t("home.thisMonth")}</CardTitle>
          <SegmentedBar label={t("home.thisMonth")} parts={summary} />
          <dl className="mt-4 grid grid-cols-5 gap-1">
            {summary.map((x) => <div key={x.label} className="min-w-0"><dd className="tnum text-[22px] leading-tight font-semibold">{x.value}</dd><dt className="truncate text-[12px] text-muted">{x.label}</dt></div>)}
          </dl>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {([["home.streakTime", streaks.onTime], ["home.streakReport", streaks.reports]] as const).map(([k, n]) => (
          <Card key={k} className="flex items-center gap-3 p-4 sm:p-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2"><Flame className={n > 0 ? "size-5 text-orange" : "size-5 text-muted"} /></span>
            <div className="min-w-0"><p className="tnum text-lg leading-tight font-semibold">{t(n === 1 ? "home.day" : "home.days", { n })}</p><p className="text-[13px] leading-tight text-muted">{t(k)}</p></div>
          </Card>
        ))}
      </div>

      {targets.length > 0 && (
        <Card>
          <CardTitle>{t("home.targets")}</CardTitle>
          <ul className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {targets.map((x) => (
              <li key={x.id}>
                <div className="mb-1.5 flex justify-between gap-3"><span className="min-w-0 truncate">{x.name} <span className="text-muted">{t(x.period === "daily" ? "home.today" : "home.month")}</span></span><span className="tnum font-medium">{x.done} / {x.quantity}</span></div>
                <Progress value={x.done} max={x.quantity} label={x.name} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {v.role === "team_lead" && (
        <Link href="/team" className="card press flex min-h-16 items-center gap-3 p-4 lg:hidden"><span className="flex size-11 items-center justify-center rounded-full bg-surface-2"><UsersRound className="size-5" /></span><span className="flex-1 font-medium">{t("nav.team")}</span><ChevronRight className="size-5 text-muted" /></Link>
      )}

      {news && (
        <Card>
          <p className="text-[13px] text-muted">{t("home.latest")}, {formatDateTime(news.createdAt, v.locale)}</p>
          <h2 className="mt-1 text-[17px]">{news.title}</h2>
          <p className="mt-1 whitespace-pre-line text-muted">{news.body}</p>
        </Card>
      )}
    </div>
  );
}
