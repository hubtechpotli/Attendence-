import { Download } from "lucide-react";
import type { Metadata } from "next";
import { DayList, MonthGrid } from "@/components/admin/attendance-table";
import { Filters, UrlTabs } from "@/components/filters";
import { MonthSwitcher } from "@/components/month-switcher";
import { buttonStyle } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";
import { addMonths, istDate, monthEnd, monthOf, monthStart } from "@/domain/time";
import { readParams, type Search } from "@/lib/params";
import { STATUS_LABEL } from "@/lib/status";
import { now as clock } from "@/server/clock";
import { attendanceGrid } from "@/server/grid";
import { teamOptions } from "@/server/services/stats";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const q = await readParams(searchParams, clock());
  const today = istDate(clock());
  const month = q.get("view") === "month" || (!q.get("view") && !!q.get("month"));
  const date = q.date("date") ?? today;
  const team = q.uuid("team"), status = q.get("status");
  const [{ rows, dates }, options] = await Promise.all([attendanceGrid(month ? { start: monthStart(q.month), end: monthEnd(q.month), teamId: team } : { start: date, end: date, teamId: team }), teamOptions()]);
  const list = month ? rows : rows.filter((r) => r.days[0].status !== "none" && (!status || r.days[0].status === status));
  const exportMonth = month ? q.month : monthOf(date);
  return (
    <>
      <PageHeader title="Attendance" hint="Tap any entry to change it.">
        <UrlTabs label="View" param="view" value={month ? "month" : "day"} tabs={[{ value: "day", label: "Day" }, { value: "month", label: "Month" }]} />
        {month && <MonthSwitcher month={q.month} max={addMonths(monthOf(today), 1)} />}
        <a href={`/api/export/attendance?month=${exportMonth}${team ? `&team=${team}` : ""}`} className={buttonStyle({ variant: "outline" })}><Download /> Excel</a>
      </PageHeader>
      <Filters
        className="mb-3"
        defs={[
          ...(month ? [] : [{ key: "date", label: "Date", type: "date" as const, value: date }]),
          { key: "team", label: "All teams", options: options.teams.filter((t) => !t.archivedAt).map((t) => ({ value: t.id, label: t.name })) },
          ...(month ? [] : [{ key: "status", label: "Any status", options: (["present", "late", "half_day", "absent", "paid_leave", "unpaid_leave", "pending", "extra_day"] as const).map((s) => ({ value: s, label: STATUS_LABEL[s] })) }]),
        ]}
      />
      {!list.length ? <Card><EmptyState title="Nobody to show">{status || team ? "No one matches these filters. Clear one to see more." : "People appear here from their joining date. Add them in Employees."}</EmptyState></Card> : month ? <MonthGrid rows={list} dates={dates} today={today} canEdit /> : <DayList rows={list} canEdit />}
    </>
  );
}
