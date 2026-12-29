import "server-only";
import { and, asc, between, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import type { DbLike } from "@/db";
import { attendanceDays, dailyReports, holidays, leaveLedger, payrollRuns, teams, users } from "@/db/schema";
import { type DayKind, dayKind, type DayStatus, isEmployedOn, resolveDay, type ViewStatus, worked } from "@/domain/attendance";
import { leaveBalance, type LedgerEntry } from "@/domain/leave";
import type { Settings } from "@/domain/settings";
import { type DateStr, dateRange, hmToSeconds, istDate, istSeconds, monthOf } from "@/domain/time";
import { now as clock } from "../clock";
import { UserError } from "../errors";
import { readSettings } from "./settings";

export type AttendanceRow = typeof attendanceDays.$inferSelect;
export interface Person {
  id: string;
  name: string;
  email: string;
  image: string | null;
  teamId: string | null;
  team: string | null;
  designation: string | null;
  joiningDate: string | null;
  lastWorkingDate: string | null;
  banned: boolean;
}
export interface DayView {
  date: DateStr;
  kind: DayKind;
  holiday: string | null;
  status: ViewStatus;
  row: AttendanceRow | null;
}

/** People who mark attendance and were employed at some point in the window. */
export async function loadPeople(tx: DbLike, f: { start: DateStr; end: DateStr; userIds?: string[]; teamId?: string | null }): Promise<Person[]> {
  return tx
    .select({
      id: users.id, name: users.name, email: users.email, image: users.image, teamId: users.teamId, team: teams.name,
      designation: users.designation, joiningDate: users.joiningDate, lastWorkingDate: users.lastWorkingDate, banned: users.banned,
    })
    .from(users)
    .leftJoin(teams, eq(teams.id, users.teamId))
    .where(
      and(
        eq(users.tracksAttendance, true),
        or(isNull(users.joiningDate), lte(users.joiningDate, f.end)),
        or(isNull(users.lastWorkingDate), gte(users.lastWorkingDate, f.start)),
        f.userIds ? inArray(users.id, f.userIds.length ? f.userIds : [""]) : undefined,
        f.teamId ? eq(users.teamId, f.teamId) : undefined,
      ),
    )
    .orderBy(asc(users.name));
}

/** The one place that decides what each person's days look like. Calendar, grid, stats and payroll all read this. */
export async function loadDays(tx: DbLike, f: { start: DateStr; end: DateStr; userIds?: string[]; teamId?: string | null; settings?: Settings }) {
  const now = clock();
  const settings = f.settings ?? (await readSettings(tx));
  const people = await loadPeople(tx, f);
  const ids = people.map((p) => p.id);
  const hols = await tx.select().from(holidays).where(between(holidays.date, f.start, f.end));
  const rows = ids.length ? await tx.select().from(attendanceDays).where(and(inArray(attendanceDays.userId, ids), between(attendanceDays.date, f.start, f.end))) : [];
  const byKey = new Map(rows.map((r) => [`${r.userId}|${r.date}`, r]));
  const dates = dateRange(f.start, f.end);
  const days = new Map<string, DayView[]>();
  for (const p of people) {
    days.set(
      p.id,
      dates.map((date) => {
        const kind = dayKind(date, settings, hols, p.teamId);
        const row = byKey.get(`${p.id}|${date}`) ?? null;
        return {
          date,
          kind,
          row,
          holiday: kind === "holiday" ? (hols.find((h) => h.date === date && (!h.teamId || h.teamId === p.teamId))?.name ?? null) : null,
          status: resolveDay({ date, now, kind, record: row?.status ?? null, employment: p }),
        };
      }),
    );
  }
  return { now, settings, people, days, holidays: hols, dates };
}

export async function assertMonthOpen(tx: DbLike, date: DateStr) {
  const [run] = await tx.select({ s: payrollRuns.status }).from(payrollRuns).where(eq(payrollRuns.month, monthOf(date)));
  if (run?.s === "finalised") throw new UserError("Payroll for that month is finalised, so its days are locked. The super admin can reopen it.");
}

export async function loadLedger(tx: DbLike, userId: string): Promise<LedgerEntry[]> {
  return tx.select({ period: leaveLedger.period, bucket: leaveLedger.bucket, delta: leaveLedger.delta }).from(leaveLedger).where(eq(leaveLedger.userId, userId));
}

export const leavePolicy = (s: Settings) => ({ cycle: s.leaveCycle, carryForward: s.leaveCarryForward });

/** Keeps leave balances in step with the calendar: a paid leave day costs one, an extra day may earn one. */
async function syncLedger(tx: DbLike, userId: string, date: DateStr, status: DayStatus | null, settings: Settings) {
  const refs = [`taken:${date}`, `comp:${date}`];
  await tx.delete(leaveLedger).where(and(eq(leaveLedger.userId, userId), inArray(leaveLedger.ref, refs)));
  const period = monthOf(date);
  if (status === "paid_leave") {
    const bal = leaveBalance(await loadLedger(tx, userId), period, leavePolicy(settings));
    const bucket = bal.regular < 1 && bal.compOff >= 1 ? "comp_off" : "regular";
    await tx.insert(leaveLedger).values({ userId, period, bucket, delta: -1, ref: refs[0], note: "Paid leave" });
  }
  if (status === "extra_day" && settings.extraDayReward === "leave") {
    await tx.insert(leaveLedger).values({ userId, period, bucket: "comp_off", delta: 1, ref: refs[1], note: "Worked on a day off" });
  }
}

export interface DayWrite {
  userId: string;
  date: DateStr;
  status: DayStatus;
  source: AttendanceRow["source"];
  isLate?: boolean;
  editedBy?: string | null;
  note?: string | null;
  checkInAt?: Date | null;
  checkOutAt?: Date | null;
}

/** Every status change after check-in passes through here so ledger and report flags cannot drift. */
export async function writeDay(tx: DbLike, w: DayWrite, settings: Settings) {
  await assertMonthOpen(tx, w.date);
  const patch = {
    status: w.status,
    isLate: w.isLate ?? w.status === "late",
    source: w.source,
    editedBy: w.editedBy ?? null,
    note: w.note ?? null,
    updatedAt: new Date(),
    ...(w.checkInAt !== undefined ? { checkInAt: w.checkInAt } : {}),
    ...(w.checkOutAt !== undefined ? { checkOutAt: w.checkOutAt, autoCheckOut: false } : {}),
  };
  await tx.insert(attendanceDays).values({ userId: w.userId, date: w.date, ...patch }).onConflictDoUpdate({ target: [attendanceDays.userId, attendanceDays.date], set: patch });
  await syncLedger(tx, w.userId, w.date, w.status, settings);
  await refreshReportFlag(tx, w.userId, w.date, settings);
}

export async function clearDay(tx: DbLike, userId: string, date: DateStr, settings: Settings) {
  await assertMonthOpen(tx, date);
  await tx.delete(attendanceDays).where(and(eq(attendanceDays.userId, userId), eq(attendanceDays.date, date)));
  await syncLedger(tx, userId, date, null, settings);
}

/** After the cutoff, a worked day without a submitted report is flagged. Returns whether it is missing. */
export async function refreshReportFlag(tx: DbLike, userId: string, date: DateStr, settings: Settings) {
  const now = clock();
  const today = istDate(now);
  const past = date < today || (date === today && istSeconds(now) >= hmToSeconds(settings.reportCutoff));
  const where = and(eq(attendanceDays.userId, userId), eq(attendanceDays.date, date));
  const [row] = await tx.select().from(attendanceDays).where(where);
  if (!row) return false;
  const [report] = await tx.select({ s: dailyReports.status }).from(dailyReports).where(and(eq(dailyReports.userId, userId), eq(dailyReports.date, date)));
  const missing = past && worked(row.status) && report?.s !== "submitted";
  const penalty = missing && settings.reportMissingEffect === "half_day" && (row.status === "present" || row.status === "late");
  if (missing !== row.reportMissing || penalty !== row.reportPenalty) await tx.update(attendanceDays).set({ reportMissing: missing, reportPenalty: penalty }).where(where);
  return missing;
}

export { isEmployedOn };
