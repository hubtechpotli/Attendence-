import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { DbLike, Tx } from "@/db";
import { payrollAdjustments, payrollRuns, payslips, type PayslipSnapshot, salaryStructures, users } from "@/db/schema";
import { calculatePayroll, type PayrollResult } from "@/domain/payroll";
import { type MonthStr, monthEnd, monthStart } from "@/domain/time";
import { UserError } from "../errors";
import { type DayView, loadDays, type Person } from "./days";

export interface PayrollLine {
  person: Person;
  result: PayrollResult;
  adjustments: (typeof payrollAdjustments.$inferSelect)[];
  days: DayView[];
}

/** The live sheet for a month, worked out from attendance every time. */
export async function computeMonth(tx: DbLike, month: MonthStr, userIds?: string[]): Promise<PayrollLine[]> {
  const { people, days, settings } = await loadDays(tx, { start: monthStart(month), end: monthEnd(month), userIds });
  if (!people.length) return [];
  const ids = people.map((p) => p.id);
  const [salaries, adjustments] = await Promise.all([
    tx.select().from(salaryStructures).where(inArray(salaryStructures.userId, ids)),
    tx.select().from(payrollAdjustments).where(and(eq(payrollAdjustments.month, month), inArray(payrollAdjustments.userId, ids))).orderBy(asc(payrollAdjustments.createdAt)),
  ]);
  return people.map((person) => {
    const mine = adjustments.filter((a) => a.userId === person.id);
    const list = days.get(person.id)!;
    return {
      person,
      adjustments: mine,
      days: list,
      result: calculatePayroll({
        month,
        days: list.map((d) => ({ date: d.date, status: d.status, reportPenalty: d.row?.reportPenalty })),
        salaries: salaries.filter((s) => s.userId === person.id),
        adjustments: mine,
        settings,
      }),
    };
  });
}

export async function getRun(tx: DbLike, month: MonthStr) {
  const [run] = await tx.select().from(payrollRuns).where(eq(payrollRuns.month, month));
  return run ?? null;
}

export async function finaliseMonth(tx: Tx, month: MonthStr, actorId: string) {
  await tx.insert(payrollRuns).values({ month }).onConflictDoNothing();
  const [run] = await tx.select().from(payrollRuns).where(eq(payrollRuns.month, month)).for("update");
  if (run.status === "finalised") throw new UserError("This month is already finalised.");
  const { settings } = await loadDays(tx, { start: monthStart(month), end: monthStart(month) });
  const lines = await computeMonth(tx, month);
  if (lines.some((l) => !l.result.complete)) throw new UserError("This month still has days to come. Finalise it once the last day is over.");
  const negative = lines.filter((l) => l.result.netPaise < 0);
  if (negative.length) throw new UserError(`Deductions are larger than pay for ${negative.map((l) => l.person.name).join(", ")}. Adjust them first.`);
  const payable = lines.filter((l) => l.result.monthlyPaise > 0 || l.result.netPaise > 0);
  if (!payable.length) throw new UserError("Nobody has a salary set for this month. Add salaries in Employees first.");

  const codes = await tx.select({ id: users.id, code: users.employeeCode }).from(users).where(inArray(users.id, payable.map((l) => l.person.id)));
  const ids: string[] = [];
  for (const l of payable) {
    const snapshot: PayslipSnapshot = {
      result: l.result,
      adjustments: l.adjustments.map((a) => ({ kind: a.kind, amountPaise: a.amountPaise, note: a.note })),
      employee: { name: l.person.name, email: l.person.email, code: codes.find((c) => c.id === l.person.id)?.code ?? null, designation: l.person.designation, team: l.person.team, joiningDate: l.person.joiningDate },
      company: { name: settings.companyName, address: settings.companyAddress, phone: settings.companyPhone, taxId: settings.companyTaxId },
    };
    const values = { snapshot, netPaise: l.result.netPaise, emailedAt: null };
    const [slip] = await tx.insert(payslips).values({ runId: run.id, userId: l.person.id, month, ...values }).onConflictDoUpdate({ target: [payslips.runId, payslips.userId], set: values }).returning({ id: payslips.id });
    ids.push(slip.id);
  }
  await tx.update(payrollRuns).set({ status: "finalised", finalisedAt: new Date(), finalisedBy: actorId }).where(eq(payrollRuns.id, run.id));
  return { count: ids.length, skipped: lines.length - payable.length, total: payable.reduce((n, l) => n + l.result.netPaise, 0), payslipIds: ids };
}
