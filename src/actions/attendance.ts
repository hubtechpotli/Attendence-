"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { attendanceDays, regularisationRequests, users } from "@/db/schema";
import { checkInWindow, resolveDay } from "@/domain/attendance";
import { can } from "@/domain/roles";
import { formatDate, formatHM, hmToSeconds, istDate, istInstant, istSeconds } from "@/domain/time";
import { checkInExtrasSchema, dateStr, id, reasonSchema, setDaySchema, uuid } from "@/lib/validation";
import { runAction } from "@/server/action";
import { now as clock } from "@/server/clock";
import { UserError } from "@/server/errors";
import { addCheckInExtras, checkIn, checkOut } from "@/server/services/attendance";
import { clearDay, loadDays, writeDay } from "@/server/services/days";
import { adminIds, notify } from "@/server/services/notify";
import { readSettings } from "@/server/services/settings";

export async function clockIn() {
  return runAction(z.undefined(), undefined, (v) => v.tracksAttendance, async ({ viewer, tx, ip, userAgent, audit }) => {
    const { row, repeated } = await checkIn(tx, viewer.id, { ip, userAgent });
    if (!repeated) await audit({ action: "attendance.check_in", entity: "attendance", entityId: row.id, summary: `${viewer.name} clocked in (${row.status})`, after: { status: row.status } });
    return { status: row.status, checkInAt: row.checkInAt!.toISOString() };
  });
}

export async function attachToCheckIn(raw: unknown) {
  return runAction(checkInExtrasSchema, raw, (v) => v.tracksAttendance, async ({ input, viewer, tx, audit }) => {
    const row = await addCheckInExtras(tx, viewer.id, input);
    if (row) await audit({ action: "attendance.check_in_details", entity: "attendance", entityId: row.id, summary: `${viewer.name} added ${[input.geo && "location", input.selfieFileId && "a selfie"].filter(Boolean).join(" and ")} to the check-in`, after: { outsideOffice: row.outsideOffice } });
    return null;
  });
}

export async function clockOut() {
  return runAction(z.undefined(), undefined, (v) => v.tracksAttendance, async ({ viewer, tx, audit }) => {
    const row = await checkOut(tx, viewer.id);
    await audit({ action: "attendance.check_out", entity: "attendance", entityId: row.id, summary: `${viewer.name} clocked out` });
    return { checkOutAt: row.checkOutAt!.toISOString() };
  });
}

/** Missed check-in: same day only, after check-in closes and before the report cutoff. */
export async function requestRegularisation(raw: unknown) {
  return runAction(reasonSchema, raw, (v) => v.tracksAttendance, async ({ input, viewer, tx, audit, onCommit }) => {
    const now = clock();
    const date = istDate(now);
    const { settings: s, days } = await loadDays(tx, { start: date, end: date, userIds: [viewer.id] });
    const day = days.get(viewer.id)?.[0];
    if (!day || day.kind !== "working" || !["pending", "absent"].includes(resolveDay({ date, now, kind: day.kind, record: day.row?.status ?? null, employment: viewer }))) throw new UserError("There is nothing to correct for today.");
    if (checkInWindow(now, s) !== "closed") throw new UserError("Check-in is still open, so you can clock in now.");
    if (istSeconds(now) >= hmToSeconds(s.reportCutoff)) throw new UserError(`Requests closed at ${formatHM(s.reportCutoff)}. Speak to your admin.`);
    const [row] = await tx.insert(regularisationRequests).values({ userId: viewer.id, date, reason: input.reason }).onConflictDoNothing().returning();
    if (!row) throw new UserError("You already sent a request for today.");
    await audit({ action: "regularisation.request", entity: "regularisation", entityId: row.id, summary: `${viewer.name} asked to add attendance for ${formatDate(date)}`, after: { reason: input.reason } });
    onCommit(async () => notify(await adminIds(), { type: "request", title: `${viewer.name} missed check-in`, body: `they asked to be marked present today: “${input.reason}”`, href: "/admin/requests" }));
  });
}

export async function decideRegularisation(raw: unknown) {
  const schema = z.object({ ids: z.array(uuid).min(1).max(100), decision: z.enum(["present", "half_day", "reject"]), note: z.string().trim().max(300).default("") });
  return runAction(schema, raw, (v) => can.admin(v) || v.role === "team_lead", async ({ input, viewer, tx, audit, onCommit }) => {
    const s = await readSettings(tx);
    for (const requestId of input.ids) {
      const [r] = await tx.select().from(regularisationRequests).where(eq(regularisationRequests.id, requestId)).for("update");
      if (!r) throw new UserError("That request no longer exists.");
      const [person] = await tx.select().from(users).where(eq(users.id, r.userId));
      if (!can.approve(viewer, person)) throw new UserError("You can only decide requests from your own team.");
      if (r.status !== "pending") throw new UserError("Someone already decided that request.");
      const approved = input.decision !== "reject";
      await tx.update(regularisationRequests).set({ status: approved ? "approved" : "rejected", grantedStatus: input.decision === "reject" ? null : input.decision, decidedBy: viewer.id, decidedAt: new Date(), decisionNote: input.note || null }).where(eq(regularisationRequests.id, r.id));
      if (input.decision !== "reject") await writeDay(tx, { userId: r.userId, date: r.date, status: input.decision, source: "regularisation", editedBy: viewer.id, note: r.reason }, s);
      await audit({ action: `regularisation.${approved ? "approve" : "reject"}`, entity: "regularisation", entityId: r.id, summary: `${approved ? "Approved" : "Rejected"} ${person.name}'s request for ${formatDate(r.date)}`, before: { status: "pending" }, after: { decision: input.decision, note: input.note } });
      onCommit(() =>
        notify([r.userId], {
          type: approved ? "approval" : "rejection",
          title: approved ? "Your attendance was added" : "Your attendance request was declined",
          body: approved ? `${formatDate(r.date)} is now marked ${input.decision === "present" ? "present" : "half day"}. Remember to send that day's report.` : input.note || "Speak to your admin if you think this is a mistake.",
          href: approved ? "/report" : "/calendar",
          email: true,
        }),
      );
    }
  });
}

export async function setDay(raw: unknown) {
  return runAction(setDaySchema, raw, can.admin, async ({ input, viewer, tx, audit, onCommit }) => {
    const s = await readSettings(tx);
    const [person] = await tx.select().from(users).where(eq(users.id, input.userId));
    if (!person) throw new UserError("That person no longer exists.");
    if (input.date > istDate(clock()) && !["paid_leave", "unpaid_leave", "half_day"].includes(input.status)) throw new UserError("Future days can only be set to leave.");
    const where = and(eq(attendanceDays.userId, input.userId), eq(attendanceDays.date, input.date));
    const [before] = await tx.select().from(attendanceDays).where(where);
    const inAt = input.checkIn ? istInstant(input.date, input.checkIn) : null;
    const outAt = input.checkOut ? istInstant(input.date, input.checkOut) : null;
    if (inAt && outAt && outAt <= inAt) throw new UserError("Clock-out must be after clock-in.");
    await writeDay(tx, { userId: input.userId, date: input.date, status: input.status, source: "admin", editedBy: viewer.id, note: input.note, checkInAt: inAt, checkOutAt: outAt }, s);
    await audit({
      action: "attendance.edit", entity: "attendance", entityId: `${input.userId}:${input.date}`,
      summary: `Changed ${person.name}, ${formatDate(input.date)}: ${before?.status ?? "no record"} → ${input.status}. ${input.note}`,
      before: before ? { status: before.status, checkInAt: before.checkInAt, checkOutAt: before.checkOutAt, note: before.note } : null,
      after: { status: input.status, checkInAt: inAt, checkOutAt: outAt, note: input.note },
    });
    if (before?.status !== input.status) onCommit(() => notify([input.userId], { type: "attendance", title: `${formatDate(input.date)} was updated`, body: `it is now marked ${input.status.replaceAll("_", " ")}. ${input.note}`, href: `/calendar?month=${input.date.slice(0, 7)}` }));
  });
}

/** Removes the stored record so the day falls back to the calendar's own answer. */
export async function resetDay(raw: unknown) {
  return runAction(z.object({ userId: id, date: dateStr, note: z.string().trim().min(3, "Add a note that explains the change").max(300) }), raw, can.admin, async ({ input, tx, audit }) => {
    const [before] = await tx.select().from(attendanceDays).where(and(eq(attendanceDays.userId, input.userId), eq(attendanceDays.date, input.date)));
    if (!before) return;
    const [person] = await tx.select({ name: users.name }).from(users).where(eq(users.id, input.userId));
    await clearDay(tx, input.userId, input.date, await readSettings(tx));
    await audit({ action: "attendance.clear", entity: "attendance", entityId: `${input.userId}:${input.date}`, summary: `Cleared ${person.name}, ${formatDate(input.date)} (was ${before.status}). ${input.note}`, before: { status: before.status, checkInAt: before.checkInAt } });
  });
}
