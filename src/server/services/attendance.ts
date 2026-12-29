import "server-only";
import { and, eq } from "drizzle-orm";
import type { Tx } from "@/db";
import { attendanceDays, files, holidays, leaveLedger, users } from "@/db/schema";
import { checkInWindow, classifyCheckIn, dayKind, isEmployedOn, isOutsideOffice } from "@/domain/attendance";
import { formatHM, istDate } from "@/domain/time";
import { now as clock } from "../clock";
import { UserError } from "../errors";
import { readSettings } from "./settings";


export interface CheckInMeta {
  ip: string;
  userAgent: string;
}

/** Safe to call twice: the second tap returns the first check-in. */
export async function checkIn(tx: Tx, userId: string, meta: CheckInMeta) {
  const now = clock();
  const date = istDate(now);
  const s = await readSettings(tx);
  // Lock the person so a double tap is handled one after the other.
  const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  if (!user?.tracksAttendance) throw new UserError("Your account does not mark attendance.");
  if (!isEmployedOn(date, user)) throw new UserError("Your joining date has not arrived yet, or your last working day has passed.");

  const where = and(eq(attendanceDays.userId, userId), eq(attendanceDays.date, date));
  const [existing] = await tx.select().from(attendanceDays).where(where);
  if (existing?.checkInAt) return { row: existing, repeated: true };

  const win = checkInWindow(now, s);
  if (win === "before") throw new UserError(`Check-in opens at ${formatHM(s.checkInOpen)}.`);
  if (win === "closed") throw new UserError(`Check-in closed at ${formatHM(s.checkInClose)}. You can still ask your admin to add today.`);
  if (existing && (existing.status === "paid_leave" || existing.status === "unpaid_leave")) throw new UserError("You are on approved leave today. Ask your admin to cancel it if you are working.");

  const hols = await tx.select().from(holidays).where(eq(holidays.date, date));
  const kind = dayKind(date, s, hols, user.teamId);
  if (kind !== "working" && !s.allowExtraDay) throw new UserError("Today is a day off. There is nothing to mark.");

  const c = classifyCheckIn(now, kind, s);
  const values = {
    // An approved half-day leave stays a half day however early they arrive.
    status: existing?.status === "half_day" ? ("half_day" as const) : c.status,
    isLate: c.isLate,
    checkInAt: now,
    ip: meta.ip,
    userAgent: meta.userAgent.slice(0, 400),
    source: existing?.source ?? ("self" as const),
    updatedAt: new Date(),
  };
  const [row] = await tx.insert(attendanceDays).values({ userId, date, ...values }).onConflictDoUpdate({ target: [attendanceDays.userId, attendanceDays.date], set: values }).returning();
  if (row.status === "extra_day" && s.extraDayReward === "leave") {
    await tx.insert(leaveLedger).values({ userId, period: date.slice(0, 7), bucket: "comp_off", delta: 1, ref: `comp:${date}`, note: "Worked on a day off" }).onConflictDoNothing();
  }
  return { row, repeated: false };
}

export interface CheckInExtras {
  geo: { lat: number; lng: number; accuracy: number } | null;
  selfieFileId: string | null;
}

/** Location and selfie arrive after the check-in, so a slow GPS never costs anyone time. Each can be added once, soon after. */
export async function addCheckInExtras(tx: Tx, userId: string, x: CheckInExtras) {
  const now = clock();
  const s = await readSettings(tx);
  const where = and(eq(attendanceDays.userId, userId), eq(attendanceDays.date, istDate(now)));
  const [row] = await tx.select().from(attendanceDays).where(where).for("update");
  if (!row?.checkInAt || now.getTime() - row.checkInAt.getTime() > 15 * 60_000) return null;
  const geo = s.locationCapture && row.lat === null ? x.geo : null;
  let selfieFileId: string | null = null;
  if (s.selfieAtCheckIn && !row.selfieFileId && x.selfieFileId) {
    const [file] = await tx.select({ id: files.id }).from(files).where(and(eq(files.id, x.selfieFileId), eq(files.ownerId, userId), eq(files.kind, "selfie")));
    selfieFileId = file?.id ?? null;
  }
  if (!geo && !selfieFileId) return null;
  const [updated] = await tx.update(attendanceDays).set({ ...(geo && { ...geo, outsideOffice: isOutsideOffice(geo, s) }), ...(selfieFileId && { selfieFileId }), updatedAt: new Date() }).where(where).returning();
  return updated;
}

export async function checkOut(tx: Tx, userId: string) {
  const now = clock();
  const date = istDate(now);
  const s = await readSettings(tx);
  if (!s.clockOutEnabled) throw new UserError("Clock out is switched off.");
  const where = and(eq(attendanceDays.userId, userId), eq(attendanceDays.date, date));
  const [row] = await tx.select().from(attendanceDays).where(where).for("update");
  if (!row?.checkInAt) throw new UserError("Clock in first.");
  if (row.checkOutAt && !row.autoCheckOut) return row;
  const [updated] = await tx.update(attendanceDays).set({ checkOutAt: now, autoCheckOut: false, updatedAt: new Date() }).where(where).returning();
  return updated;
}
