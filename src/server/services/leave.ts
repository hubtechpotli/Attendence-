import "server-only";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { DbLike, Tx } from "@/db";
import { attendanceDays, holidays, leaveLedger, leaveRequests, users } from "@/db/schema";
import { classifyCheckIn, dayKind, isEmployedOn } from "@/domain/attendance";
import { creditPeriod, leaveBalance, type LeaveKind, splitPaidLeave } from "@/domain/leave";
import type { Settings } from "@/domain/settings";
import { type DateStr, dateRange, istDate, monthOf } from "@/domain/time";
import { now as clock } from "../clock";
import { UserError } from "../errors";
import { assertMonthOpen, clearDay, leavePolicy, loadLedger, writeDay } from "./days";
import { readSettings } from "./settings";

export async function balanceFor(tx: DbLike, userId: string, settings: Settings) {
  return leaveBalance(await loadLedger(tx, userId), monthOf(istDate(clock())), leavePolicy(settings));
}

/** Working days in a range that leave would actually use. */
export async function leaveDates(tx: DbLike, userId: string, start: DateStr, end: DateStr, settings: Settings) {
  const [user] = await tx.select().from(users).where(eq(users.id, userId));
  if (!user) throw new UserError("That person no longer exists.");
  const hols = await tx.select().from(holidays).where(and(gte(holidays.date, start), lte(holidays.date, end)));
  return dateRange(start, end).filter((d) => dayKind(d, settings, hols, user.teamId) === "working" && isEmployedOn(d, user));
}

export async function previewLeave(tx: DbLike, r: { userId: string; kind: LeaveKind; startDate: DateStr; endDate: DateStr }) {
  const s = await readSettings(tx);
  const dates = await leaveDates(tx, r.userId, r.startDate, r.endDate, s);
  if (r.kind !== "paid") return { days: dates.length, paid: 0, unpaid: r.kind === "unpaid" ? dates.length : 0 };
  const [user] = await tx.select({ allowance: users.leaveAllowance }).from(users).where(eq(users.id, r.userId));
  const split = splitPaidLeave({ dates, ledger: await loadLedger(tx, r.userId), policy: leavePolicy(s), allowance: user?.allowance ?? s.leaveAllowance });
  return { days: dates.length, paid: split.paid.length, unpaid: split.unpaid.length };
}

/** Writes the approved days. Days already worked are left alone. */
export async function applyLeave(tx: Tx, r: typeof leaveRequests.$inferSelect, approverId: string) {
  const s = await readSettings(tx);
  await assertMonthOpen(tx, r.startDate);
  await assertMonthOpen(tx, r.endDate);
  const [user] = await tx.select().from(users).where(eq(users.id, r.userId)).for("update");
  const dates = await leaveDates(tx, r.userId, r.startDate, r.endDate, s);
  if (!dates.length) throw new UserError("Those dates are all week offs or holidays, so no leave is needed.");
  const existing = await tx.select().from(attendanceDays).where(and(eq(attendanceDays.userId, r.userId), inArray(attendanceDays.date, dates)));
  const base = { userId: r.userId, source: "leave" as const, editedBy: approverId, note: r.reason };

  if (r.kind === "half_day") {
    const row = existing.find((e) => e.date === r.startDate);
    await writeDay(tx, { ...base, date: r.startDate, status: "half_day", isLate: row?.isLate ?? false }, s);
    return { paidDays: 0, unpaidDays: 0.5 };
  }
  const free = dates.filter((d) => !existing.some((e) => e.date === d && e.checkInAt));
  if (!free.length) throw new UserError("Attendance is already marked for those dates. Edit the day instead.");
  const split = r.kind === "paid"
    ? splitPaidLeave({ dates: free, ledger: await loadLedger(tx, r.userId), policy: leavePolicy(s), allowance: user.leaveAllowance ?? s.leaveAllowance })
    : { paid: [], unpaid: free };
  for (const date of split.paid) await writeDay(tx, { ...base, date, status: "paid_leave" }, s);
  for (const date of split.unpaid) await writeDay(tx, { ...base, date, status: "unpaid_leave" }, s);
  return { paidDays: split.paid.length, unpaidDays: split.unpaid.length };
}

/** Undo an approved request: days it filled go back to what they would have been. */
export async function revertLeave(tx: Tx, r: typeof leaveRequests.$inferSelect) {
  const s = await readSettings(tx);
  const rows = await tx.select().from(attendanceDays).where(and(eq(attendanceDays.userId, r.userId), gte(attendanceDays.date, r.startDate), lte(attendanceDays.date, r.endDate), eq(attendanceDays.source, "leave")));
  for (const row of rows) {
    if (row.checkInAt) {
      const c = classifyCheckIn(row.checkInAt, "working", s);
      await writeDay(tx, { userId: r.userId, date: row.date, ...c, source: "self" }, s);
    } else await clearDay(tx, r.userId, row.date, s);
  }
}

/** Posts one cycle's allowance. The unique ledger ref makes repeats harmless. */
export async function creditLeave(tx: DbLike, user: { id: string; leaveAllowance: number | null }, month: string, settings: Settings) {
  const delta = user.leaveAllowance ?? settings.leaveAllowance;
  if (delta <= 0) return false;
  const period = creditPeriod(month, settings.leaveCycle);
  const rows = await tx.insert(leaveLedger).values({ userId: user.id, period, bucket: "regular", delta, ref: `credit:${period}`, note: "Leave allowance" }).onConflictDoNothing().returning({ id: leaveLedger.id });
  return rows.length > 0;
}

export async function hasOverlap(tx: DbLike, userId: string, start: DateStr, end: DateStr) {
  const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(leaveRequests).where(and(eq(leaveRequests.userId, userId), inArray(leaveRequests.status, ["pending", "approved"]), lte(leaveRequests.startDate, end), gte(leaveRequests.endDate, start)));
  return r.n > 0;
}
