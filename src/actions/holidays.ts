"use server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { attendanceDays, holidays, users } from "@/db/schema";
import { classifyCheckIn, dayKind } from "@/domain/attendance";
import { can } from "@/domain/roles";
import { dateRange, formatDate } from "@/domain/time";
import { dateStr, uuid } from "@/lib/validation";
import type { Tx } from "@/db";
import { runAction } from "@/server/action";
import { UserError } from "@/server/errors";
import { assertMonthOpen, clearDay, writeDay } from "@/server/services/days";
import { readSettings } from "@/server/services/settings";

async function addOne(tx: Tx, date: string, name: string, teamId: string | null, by: string) {
  await assertMonthOpen(tx, date);
  await tx.insert(holidays).values({ date, name, teamId, createdBy: by }).onConflictDoUpdate({ target: [holidays.date, holidays.teamId], set: { name } });
  // Automatic absences and leave on that date no longer make sense. Days people worked are kept.
  const s = await readSettings(tx);
  const rows = await tx
    .select({ d: attendanceDays })
    .from(attendanceDays)
    .innerJoin(users, eq(users.id, attendanceDays.userId))
    .where(and(eq(attendanceDays.date, date), isNull(attendanceDays.checkInAt), inArray(attendanceDays.source, ["system", "leave"]), teamId ? eq(users.teamId, teamId) : undefined));
  for (const { d } of rows) await clearDay(tx, d.userId, date, s);
}

const teamsField = z.array(uuid).default([]);

export async function addHoliday(raw: unknown) {
  const schema = z.object({ name: z.string().trim().min(2, "Name the holiday").max(80), startDate: dateStr, endDate: dateStr, teamIds: teamsField }).refine((v) => v.endDate >= v.startDate, "The last day must be on or after the first day");
  return runAction(schema, raw, can.admin, async ({ input, viewer, tx, audit }) => {
    const dates = dateRange(input.startDate, input.endDate);
    if (dates.length > 31) throw new UserError("Mark at most 31 days at a time.");
    for (const date of dates) for (const team of input.teamIds.length ? input.teamIds : [null]) await addOne(tx, date, input.name, team, viewer.id);
    await audit({ action: "holiday.add", entity: "holiday", entityId: input.startDate, summary: `Marked ${input.name}: ${formatDate(input.startDate)}${dates.length > 1 ? ` to ${formatDate(input.endDate)}` : ""}`, after: input });
  });
}

export async function importHolidays(raw: unknown) {
  return runAction(z.object({ items: z.array(z.object({ date: dateStr, name: z.string().trim().min(2).max(80) })).min(1, "Pick at least one holiday").max(60) }), raw, can.admin, async ({ input, viewer, tx, audit }) => {
    for (const h of input.items) await addOne(tx, h.date, h.name, null, viewer.id);
    await audit({ action: "holiday.import", entity: "holiday", summary: `Imported ${input.items.length} holidays`, after: input.items });
  });
}

export async function removeHoliday(raw: unknown) {
  return runAction(z.object({ id: uuid }), raw, can.admin, async ({ input, tx, audit }) => {
    const [h] = await tx.select().from(holidays).where(eq(holidays.id, input.id));
    if (!h) return;
    await assertMonthOpen(tx, h.date);
    await tx.delete(holidays).where(eq(holidays.id, h.id));
    // People who came in were earning an extra day. If it is now a working day, judge their check-in normally.
    const s = await readSettings(tx);
    const left = await tx.select().from(holidays).where(eq(holidays.date, h.date));
    const rows = await tx.select({ d: attendanceDays, teamId: users.teamId }).from(attendanceDays).innerJoin(users, eq(users.id, attendanceDays.userId)).where(and(eq(attendanceDays.date, h.date), eq(attendanceDays.status, "extra_day")));
    for (const { d, teamId } of rows) if (d.checkInAt && dayKind(h.date, s, left, teamId) === "working") await writeDay(tx, { userId: d.userId, date: h.date, ...classifyCheckIn(d.checkInAt, "working", s), source: d.source, note: d.note }, s);
    await audit({ action: "holiday.remove", entity: "holiday", entityId: h.id, summary: `Removed ${h.name}, ${formatDate(h.date)}`, before: h });
  });
}
