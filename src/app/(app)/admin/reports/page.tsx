import { Download } from "lucide-react";
import type { Metadata } from "next";
import { ReportCard } from "@/components/admin/report-feed";
import { TotalsTable } from "@/components/admin/totals-table";
import { Filters, Pager, UrlTabs } from "@/components/filters";
import { buttonStyle } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";
import { addDays, dateRange, istDate } from "@/domain/time";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { itemRows, reportFeed } from "@/server/services/reports";
import { teamOptions } from "@/server/services/stats";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const q = await readParams(searchParams, clock());
  const today = istDate(clock());
  const end = q.date("to") ?? today;
  let start = q.date("from") ?? addDays(end, -6);
  if (start > end) start = end;
  if (dateRange(start, end).length > 370) start = addDays(end, -369);
  const filter = { start, end, userId: q.get("person"), teamId: q.uuid("team"), brandId: q.uuid("brand"), activityId: q.uuid("activity") };
  const totals = q.get("view") === "totals";
  const [options, feed, items] = await Promise.all([teamOptions(), totals ? null : reportFeed(filter, q.page, 18), totals ? itemRows(filter) : []]);
  const params = new URLSearchParams(Object.entries({ from: start, to: end, person: filter.userId, team: filter.teamId, brand: filter.brandId, activity: filter.activityId }).filter((e): e is [string, string] => !!e[1]));
  const active = <T extends { id: string; name: string }>(list: (T & { archivedAt?: Date | null })[]) => list.map((x) => ({ value: x.id, label: x.archivedAt ? `${x.name} (archived)` : x.name }));
  const empty = <Card><EmptyState title="No reports in this range">Try a wider date range, or clear a filter. Reports show here once they are sent.</EmptyState></Card>;
  return (
    <>
      <PageHeader title="Reports">
        <UrlTabs label="View" param="view" value={totals ? "totals" : "feed"} tabs={[{ value: "feed", label: "Feed" }, { value: "totals", label: "Totals" }]} />
        <a href={`/api/export/reports?${params}`} className={buttonStyle({ variant: "outline" })}><Download /> Excel</a>
      </PageHeader>
      <Filters className="mb-3" defs={[
        { key: "from", label: "From", type: "date", value: start }, { key: "to", label: "To", type: "date", value: end },
        { key: "person", label: "Everyone", options: active(options.people) }, { key: "team", label: "All teams", options: active(options.teams) }, { key: "brand", label: "All brands", options: active(options.brands) },
        { key: "activity", label: "All activities", options: active(options.activities.filter((a) => !filter.teamId || a.teamId === filter.teamId)) },
      ]} />
      {totals ? (items.length ? <TotalsTable items={items} /> : empty) : feed!.reports.length ? (
        <>
          <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">{feed!.reports.map((r) => <ReportCard key={r.id} r={r} admin />)}</div>
          <Pager page={q.page} hasMore={feed!.hasMore} />
        </>
      ) : empty}
    </>
  );
}
