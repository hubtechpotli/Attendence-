import { eq } from "drizzle-orm";
import { Download } from "lucide-react";
import type { Metadata } from "next";
import { FinaliseButton, type PayRow, PayrollSheet, ReopenButton } from "@/components/admin/payroll-sheet";
import { MonthSwitcher } from "@/components/month-switcher";
import { buttonStyle } from "@/components/ui/button";
import { Card, EmptyState, HighlightCard, PageHeader, Pill, StatTile } from "@/components/ui/kit";
import { db } from "@/db";
import { payslips, users } from "@/db/schema";
import { formatPaise } from "@/domain/money";
import { can } from "@/domain/roles";
import { addMonths, formatDateTime, formatMonth, istDate, monthOf } from "@/domain/time";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { computeMonth, getRun } from "@/server/services/payroll";
import { requireSalary } from "@/server/viewer";

export const metadata: Metadata = { title: "Payroll" };

export default async function PayrollPage({ searchParams }: { searchParams: Search }) {
  const v = await requireSalary();
  const now = clock();
  const q = await readParams(searchParams, now);
  const current = monthOf(istDate(now));
  const month = q.get("month") ? q.month : addMonths(current, -1);
  const label = formatMonth(month);
  const run = await getRun(db, month);
  const final = run?.status === "finalised";
  let rows: PayRow[];
  if (final) {
    // A final month is read from its payslips, so later changes never move old numbers.
    const slips = await db.select({ p: payslips, image: users.image }).from(payslips).innerJoin(users, eq(users.id, payslips.userId)).where(eq(payslips.runId, run.id));
    rows = slips.map(({ p, image }) => ({ userId: p.userId, name: p.snapshot.employee.name, image, team: p.snapshot.employee.team, result: p.snapshot.result, adjustments: p.snapshot.adjustments.map((a) => ({ ...a, id: null })), slip: { id: p.id, paidOn: p.paidOn, mode: p.paymentMode, emailed: !!p.emailedAt } }));
  } else rows = (await computeMonth(db, month)).filter((l) => l.result.counts.notEmployed < l.result.daysInMonth).map((l) => ({ userId: l.person.id, name: l.person.name, image: l.person.image, team: l.person.team, result: l.result, adjustments: l.adjustments, slip: null }));
  rows.sort((a, b) => a.name.localeCompare(b.name));
  const sum = (f: (r: PayRow) => number) => rows.reduce((n, r) => n + f(r), 0);
  const total = sum((r) => r.result.netPaise);
  const unset = rows.filter((r) => !r.result.monthlyPaise);
  return (
    <>
      <PageHeader title="Payroll">
        <MonthSwitcher month={month} max={current} />
        <a href={`/api/export/payroll?month=${month}`} className={buttonStyle({ variant: "outline" })}><Download /> Excel</a>
        {final ? can.super(v) && <ReopenButton month={month} label={label} /> : month < current && rows.length > 0 && <FinaliseButton month={month} label={label} people={rows.length} total={total} />}
      </PageHeader>
      <div className="mb-3 grid gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
        <HighlightCard><div className="flex items-start justify-between gap-3"><p className="font-medium">Net pay, {label}</p><Pill className="bg-on-accent text-accent">{final ? "Final" : month === current ? "In progress" : "Draft"}</Pill></div><p className="tnum mt-6 text-[clamp(2.25rem,9vw,3.5rem)] leading-none font-semibold tracking-tighter">{formatPaise(total)}</p><p className="mt-2 text-on-accent-muted">{final ? `Finalised ${formatDateTime(run.finalisedAt!)}` : month === current ? "Counts only the days so far. You can finalise once the month is over." : `${rows.length} people, not finalised yet`}</p></HighlightCard>
        <StatTile label="Bonuses and extra days" value={formatPaise(sum((r) => r.result.bonusPaise + r.result.extraDayPaise))} />
        <StatTile label="Penalties and advances" value={formatPaise(sum((r) => r.result.latePenaltyPaise + r.result.advancePaise + r.result.otherDeductionPaise))} />
      </div>
      {unset.length > 0 && !final && <p role="status" className="mb-3 rounded-input bg-amber-soft px-4 py-3 text-amber-text">No salary set for {unset.map((r) => r.name).join(", ")}. Add it on their Employees page before you finalise.</p>}
      {rows.length ? <PayrollSheet key={month} month={month} rows={rows} final={final} /> : <Card><EmptyState title={`Nobody was employed in ${label}`}>Payroll fills in by itself from attendance once people join.</EmptyState></Card>}
    </>
  );
}
