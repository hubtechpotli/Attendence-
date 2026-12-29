"use server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { payrollAdjustments, payrollRuns, payslips, users } from "@/db/schema";
import { formatPaise, rupeesToPaise } from "@/domain/money";
import { can } from "@/domain/roles";
import { formatMonth } from "@/domain/time";
import { adjustmentSchema, dateStr, monthStr, uuid } from "@/lib/validation";
import type { Tx } from "@/db";
import { runAction } from "@/server/action";
import { UserError } from "@/server/errors";
import { finaliseMonth, getRun } from "@/server/services/payroll";
import { deliverPayslips } from "@/server/services/payslip-mail";

async function assertDraft(tx: Tx, month: string) {
  if ((await getRun(tx, month))?.status === "finalised") throw new UserError("This month is finalised. Reopen it to make changes.");
}

export async function addAdjustment(raw: unknown) {
  return runAction(adjustmentSchema, raw, can.salary, async ({ input, viewer, tx, audit }) => {
    await assertDraft(tx, input.month);
    const [person] = await tx.select({ name: users.name }).from(users).where(eq(users.id, input.userId));
    if (!person) throw new UserError("That person no longer exists.");
    const amountPaise = rupeesToPaise(input.amount);
    const [a] = await tx.insert(payrollAdjustments).values({ month: input.month, userId: input.userId, kind: input.kind, amountPaise, note: input.note, createdBy: viewer.id }).returning();
    await audit({ action: "payroll.adjust", entity: "payroll", entityId: a.id, summary: `Added ${input.kind} of ${formatPaise(amountPaise)} for ${person.name}, ${formatMonth(input.month)}. ${input.note}`, after: input });
  });
}

export async function removeAdjustment(raw: unknown) {
  return runAction(z.object({ id: uuid }), raw, can.salary, async ({ input, tx, audit }) => {
    const [a] = await tx.select().from(payrollAdjustments).where(eq(payrollAdjustments.id, input.id));
    if (!a) return;
    await assertDraft(tx, a.month);
    await tx.delete(payrollAdjustments).where(eq(payrollAdjustments.id, a.id));
    await audit({ action: "payroll.adjust_remove", entity: "payroll", entityId: a.id, summary: `Removed a ${a.kind} of ${formatPaise(a.amountPaise)}`, before: a });
  });
}

export async function finalisePayroll(raw: unknown) {
  return runAction(z.object({ month: monthStr }), raw, can.salary, async ({ input, viewer, tx, audit, onCommit }) => {
    const r = await finaliseMonth(tx, input.month, viewer.id);
    await audit({ action: "payroll.finalise", entity: "payroll", entityId: input.month, summary: `Finalised ${formatMonth(input.month)}: ${r.count} payslips, ${formatPaise(r.total)}`, after: { count: r.count, total: r.total } });
    onCommit(() => deliverPayslips(r.payslipIds));
    return { count: r.count, skipped: r.skipped };
  });
}

export async function reopenPayroll(raw: unknown) {
  return runAction(z.object({ month: monthStr, reason: z.string().trim().min(5, "Write why it is being reopened").max(300) }), raw, can.super, async ({ input, viewer, tx, audit }) => {
    const run = await getRun(tx, input.month);
    if (run?.status !== "finalised") throw new UserError("This month is not finalised.");
    await tx.update(payrollRuns).set({ status: "draft", reopenedAt: new Date(), reopenedBy: viewer.id, reopenReason: input.reason }).where(eq(payrollRuns.id, run.id));
    await audit({ action: "payroll.reopen", entity: "payroll", entityId: input.month, summary: `Reopened ${formatMonth(input.month)}. ${input.reason}`, before: { status: "finalised" }, after: { status: "draft", reason: input.reason } });
  });
}

export async function markPaid(raw: unknown) {
  return runAction(z.object({ payslipIds: z.array(uuid).min(1).max(500), paidOn: dateStr, mode: z.enum(["Bank transfer", "UPI", "Cash", "Cheque"]) }), raw, can.salary, async ({ input, tx, audit }) => {
    const rows = await tx.update(payslips).set({ paidOn: input.paidOn, paymentMode: input.mode }).where(inArray(payslips.id, input.payslipIds)).returning({ month: payslips.month });
    await audit({ action: "payroll.paid", entity: "payroll", entityId: rows[0]?.month, summary: `Marked ${rows.length} ${rows.length === 1 ? "payslip" : "payslips"} paid by ${input.mode}`, after: input });
  });
}

export async function resendPayslip(raw: unknown) {
  return runAction(z.object({ payslipId: uuid }), raw, can.salary, async ({ input, tx, audit, onCommit }) => {
    const [p] = await tx.select({ id: payslips.id }).from(payslips).innerJoin(payrollRuns, eq(payrollRuns.id, payslips.runId)).where(and(eq(payslips.id, input.payslipId), eq(payrollRuns.status, "finalised")));
    if (!p) throw new UserError("Finalise the month first.");
    await audit({ action: "payroll.resend", entity: "payroll", entityId: p.id, summary: "Sent a payslip again" });
    onCommit(() => deliverPayslips([p.id], false));
  });
}
