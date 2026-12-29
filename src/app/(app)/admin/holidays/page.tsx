import { and, asc, between, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { AddHoliday, ImportIndia, RemoveHoliday } from "@/components/admin/holiday-tools";
import { UrlTabs } from "@/components/filters";
import { Card, EmptyState, PageHeader, Pill } from "@/components/ui/kit";
import { db } from "@/db";
import { holidays, teams } from "@/db/schema";
import { hasMovingHolidays, suggestedHolidays } from "@/domain/holidays-india";
import { formatDate, istDate, monthOf } from "@/domain/time";
import { cn } from "@/lib/cn";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Holidays" };

export default async function HolidaysPage({ searchParams }: { searchParams: Search }) {
  await requireAdmin();
  const q = await readParams(searchParams, clock());
  const today = istDate(clock()), thisYear = Number(today.slice(0, 4));
  const asked = Number(q.get("year"));
  const year = asked >= thisYear - 5 && asked <= thisYear + 2 ? asked : thisYear;
  const [rows, teamList] = await Promise.all([
    db.select({ id: holidays.id, date: holidays.date, name: holidays.name, teamId: holidays.teamId, team: teams.name }).from(holidays).leftJoin(teams, eq(teams.id, holidays.teamId)).where(and(between(holidays.date, `${year}-01-01`, `${year}-12-31`))).orderBy(asc(holidays.date)),
    db.select().from(teams).orderBy(asc(teams.sortOrder)),
  ]);
  const months = [...new Set(rows.map((r) => monthOf(r.date)))];
  return (
    <>
      <PageHeader title="Holidays" hint="Paid days off. Nobody is expected to check in.">
        <ImportIndia key={`${year}-${rows.length}`} year={year} approximate={!hasMovingHolidays(year)} list={suggestedHolidays(year).filter((h) => !rows.some((r) => r.date === h.date))} />
        <AddHoliday today={today} teams={teamList.filter((t) => !t.archivedAt).map(({ id, name }) => ({ id, name }))} />
      </PageHeader>
      <div className="mb-3 w-fit max-w-full"><UrlTabs label="Year" param="year" value={String(year)} tabs={[thisYear - 1, thisYear, thisYear + 1].map((y) => ({ value: String(y), label: String(y) }))} /></div>
      {!rows.length && <Card><EmptyState title={`No holidays in ${year} yet`}>Start with the India list, remove what you do not follow, and add your own.</EmptyState></Card>}
      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {months.map((m) => (
          <Card key={m} className="p-3 sm:p-4">
            <h2 className="px-2 pb-1 text-muted">{formatDate(`${m}-01`, { month: "long" })}</h2>
            <ul>{rows.filter((r) => monthOf(r.date) === m).map((r) => (
              <li key={r.id} className={cn("flex min-h-14 items-center gap-3 rounded-[20px] px-2 py-1", r.date < today && "opacity-60")}>
                <span className="tnum flex size-11 shrink-0 flex-col items-center justify-center rounded-2xl bg-violet-soft leading-none font-semibold text-violet-text">{Number(r.date.slice(8))}<span className="mt-0.5 text-[10px] font-medium">{formatDate(r.date, { weekday: "short" })}</span></span>
                <span className="min-w-0 flex-1 font-medium">{r.name}{r.team && <Pill className="ml-2">{r.team}</Pill>}</span>
                <RemoveHoliday id={r.id} name={r.name} date={r.date} />
              </li>
            ))}</ul>
          </Card>
        ))}
      </div>
    </>
  );
}
