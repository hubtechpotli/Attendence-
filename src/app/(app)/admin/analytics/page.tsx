import type { Metadata } from "next";
import Link from "next/link";
import { AttendanceTrend, OutputTrend } from "@/components/admin/charts";
import { Output } from "@/components/admin/live-dashboard";
import { Filters } from "@/components/filters";
import { MonthSwitcher } from "@/components/month-switcher";
import { Avatar, Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/kit";
import { dateRange, istDate, monthEnd, monthOf, monthStart } from "@/domain/time";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { getSettings } from "@/server/services/settings";
import { analytics, attendanceTrend, teamOptions } from "@/server/services/stats";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const q = await readParams(searchParams, clock());
  const today = istDate(clock());
  const team = q.uuid("team");
  const start = monthStart(q.month), end = monthEnd(q.month) < today ? monthEnd(q.month) : today;
  const [settings, options, d, trend] = await Promise.all([getSettings(), teamOptions(), analytics({ start, end: end < start ? start : end, teamId: team }), attendanceTrend(60, team)]);
  const colors = new Map(options.brands.map((b) => [b.name, b.color]));
  const people = d.perPerson.filter((p) => p.rate !== null || p.output > 0);
  return (
    <>
      <PageHeader title="Analytics"><MonthSwitcher month={q.month} max={monthOf(today)} /></PageHeader>
      <Filters className="mb-3" defs={[{ key: "team", label: "All teams", options: options.teams.filter((t) => !t.archivedAt).map((t) => ({ value: t.id, label: t.name })) }]} />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Card><CardTitle>Items reported each day</CardTitle><OutputTrend data={dateRange(start, end < start ? start : end).filter((x) => d.byDay.has(x)).map((x) => ({ date: x, value: d.byDay.get(x)! }))} /></Card>
        <Card><CardTitle>Attendance and late marks, last 60 days</CardTitle><AttendanceTrend data={trend.filter((t) => t.onTime + t.late + t.absent > 0)} /></Card>
        <Output title="By brand" dots rows={d.byBrand.map((b) => ({ ...b, color: colors.get(b.name) }))} />
        <Output title="By activity" rows={d.byActivity.slice(0, 8)} />
        <Card className="lg:col-span-2">
          <CardTitle>{settings.leaderboardEnabled ? "Leaderboard" : "By person"}</CardTitle>
          {!people.length ? <EmptyState title="No activity this month">Pick an earlier month, or wait for the first reports.</EmptyState> : (
            <ol className="divide-y divide-line">
              {(settings.leaderboardEnabled ? people : [...people].sort((a, b) => a.name.localeCompare(b.name))).map((p, i) => (
                <li key={p.id}>
                  <Link href={`/admin/employees/${p.id}?month=${q.month}`} className="press flex min-h-16 items-center gap-3 rounded-[20px] py-2 hover:bg-surface-2">
                    {settings.leaderboardEnabled && <span className={`tnum flex size-9 shrink-0 items-center justify-center rounded-full font-semibold ${i === 0 ? "bg-accent text-on-accent" : "text-muted"}`}>{i + 1}</span>}
                    <Avatar name={p.name} image={p.image} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="tnum block text-[13px] text-muted">{p.rate === null ? "No working days" : `${p.rate}% attendance`}{p.late > 0 && `, ${p.late} late`}{p.missingReports > 0 && `, ${p.missingReports} ${p.missingReports === 1 ? "report" : "reports"} missing`}</span></span>
                    <span className="tnum text-right"><span className="block text-xl font-semibold">{p.output.toLocaleString("en-IN")}</span><span className="block text-[13px] text-muted">items</span></span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
