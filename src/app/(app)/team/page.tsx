import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DayList, MonthGrid } from "@/components/admin/attendance-table";
import { LiveDashboard } from "@/components/admin/live-dashboard";
import { ReportCard } from "@/components/admin/report-feed";
import { RequestQueue } from "@/components/admin/request-queue";
import { Filters, Pager, UrlTabs } from "@/components/filters";
import { MonthSwitcher } from "@/components/month-switcher";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";
import { isAdminRole } from "@/domain/roles";
import { addDays, addMonths, istDate, monthEnd, monthOf, monthStart } from "@/domain/time";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { attendanceGrid } from "@/server/grid";
import { requestRows } from "@/server/requests";
import { reportFeed } from "@/server/services/reports";
import { liveToday, teamOptions } from "@/server/services/stats";
import { requireApprover } from "@/server/viewer";

export const metadata: Metadata = { title: "Your team" };

/** A team lead's view: read-only attendance and reports, plus approvals for their own team. */
export default async function TeamPage({ searchParams }: { searchParams: Search }) {
  const v = await requireApprover();
  if (isAdminRole(v.role)) redirect("/admin");
  if (!v.teamId) return <><PageHeader title="Your team" /><Card><EmptyState title="You are not in a team yet">Ask your admin to add you to the team you lead.</EmptyState></Card></>;
  const q = await readParams(searchParams, clock());
  const today = istDate(clock());
  const tab = q.get("tab") ?? (q.get("month") ? "month" : q.get("person") ? "reports" : "today");
  const pending = await requestRows(v, false);
  let body;
  if (tab === "month") {
    const { rows, dates } = await attendanceGrid({ start: monthStart(q.month), end: monthEnd(q.month), teamId: v.teamId });
    body = <><div className="mb-3"><MonthSwitcher month={q.month} max={addMonths(monthOf(today), 1)} /></div><MonthGrid rows={rows} dates={dates} today={today} canEdit={false} /></>;
  } else if (tab === "day") {
    const date = q.date("date") ?? today;
    const { rows } = await attendanceGrid({ start: date, end: date, teamId: v.teamId });
    body = <><Filters className="mb-3" defs={[{ key: "date", label: "Date", type: "date", value: date }]} /><DayList rows={rows} canEdit={false} /></>;
  } else if (tab === "requests") {
    body = pending.length ? <RequestQueue rows={pending} done={false} canRevoke={false} /> : <Card><EmptyState title="You are all caught up">Leave and missed check-in requests from your team land here.</EmptyState></Card>;
  } else if (tab === "reports") {
    // The team filter always applies, so a changed URL cannot reach another team's reports.
    const [feed, options] = await Promise.all([reportFeed({ start: addDays(today, -30), end: today, teamId: v.teamId, userId: q.get("person") }, q.page, 12), teamOptions()]);
    body = (
      <>
        <Filters className="mb-3" defs={[{ key: "person", label: "Everyone", options: options.people.filter((p) => p.teamId === v.teamId).map((p) => ({ value: p.id, label: p.name })) }]} />
        {feed.reports.length ? <div className="grid items-start gap-3 md:grid-cols-2">{feed.reports.map((r) => <ReportCard key={r.id} r={r} admin={false} />)}</div> : <Card><EmptyState title="No reports in the last 30 days">Reports from your team show here once they are sent.</EmptyState></Card>}
        <Pager page={q.page} hasMore={feed.hasMore} />
      </>
    );
  } else body = <LiveDashboard initial={await liveToday(v.teamId)} admin={false} />;
  return (
    <>
      <PageHeader title={v.teamName ?? "Your team"} hint="Your team's attendance and reports." />
      <div className="mb-3"><UrlTabs label="Team views" param="tab" value={tab} tabs={[{ value: "today", label: "Today" }, { value: "requests", label: "Requests", count: pending.length }, { value: "day", label: "Day" }, { value: "month", label: "Month" }, { value: "reports", label: "Reports" }]} /></div>
      {body}
    </>
  );
}
