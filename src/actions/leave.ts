"use server";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { leaveLedger, leaveRequests, users } from "@/db/schema";
import { can } from "@/domain/roles";
import { addDays, addMonths, formatDate, istDate, monthOf } from "@/domain/time";
import { id, leaveSchema, uuid } from "@/lib/validation";
import { runAction } from "@/server/action";
import { now as clock } from "@/server/clock";
import { UserError } from "@/server/errors";
import { applyLeave, hasOverlap, leaveDates, previewLeave, revertLeave } from "@/server/services/leave";
import { adminIds, notify } from "@/server/services/notify";
import { readSettings } from "@/server/services/settings";

const LABEL = { paid: "paid leave", unpaid: "unpaid leave", half_day: "half day" } as const;
const span = (r: { startDate: string; endDate: string }) => (r.startDate === r.endDate ? formatDate(r.startDate) : `${formatDate(r.startDate)} to ${formatDate(r.endDate)}`);

export async function previewMyLeave(raw: unknown) {
  return runAction(leaveSchema, raw, (v) => v.tracksAttendance, ({ input, viewer, tx }) => previewLeave(tx, { ...input, userId: viewer.id }));
}

export async function requestLeave(raw: unknown) {
  return runAction(leaveSchema, raw, (v) => v.tracksAttendance, async ({ input, viewer, tx, audit, onCommit }) => {
    const today = istDate(clock());
    if (input.startDate < addDays(today, -7)) throw new UserError("Leave can be requested up to 7 days back. Ask your admin to add older days.");
    if (input.endDate > `${addMonths(monthOf(today), 12)}-28`) throw new UserError("Pick dates within the next 12 months.");
    if (await hasOverlap(tx, viewer.id, input.startDate, input.endDate)) throw new UserError("You already have leave requested for some of those dates.");
    if (!(await leaveDates(tx, viewer.id, input.startDate, input.endDate, await readSettings(tx))).length) throw new UserError("Those dates are all week offs or holidays, so no leave is needed.");
    const [r] = await tx.insert(leaveRequests).values({ ...input, userId: viewer.id, createdBy: viewer.id }).returning();
    await audit({ action: "leave.request", entity: "leave", entityId: r.id, summary: `${viewer.name} asked for ${LABEL[r.kind]}, ${span(r)}`, after: input });
    const leads = viewer.teamId ? (await tx.select({ id: users.id, role: users.role }).from(users).where(eq(users.teamId, viewer.teamId))).filter((u) => u.role === "team_lead" && u.id !== viewer.id).map((u) => u.id) : [];
    onCommit(async () => {
      const n = { type: "request" as const, title: `${viewer.name} asked for ${LABEL[r.kind]}`, body: `${span(r)}: “${r.reason}”`, email: true, cta: "Review request" };
      await notify(await adminIds(), { ...n, href: "/admin/requests" });
      await notify(leads, { ...n, href: "/team" });
    });
  });
}

export async function cancelMyLeave(raw: unknown) {
  return runAction(z.object({ id: uuid }), raw, () => true, async ({ input, viewer, tx, audit }) => {
    const [r] = await tx.select().from(leaveRequests).where(eq(leaveRequests.id, input.id)).for("update");
    if (!r || r.userId !== viewer.id) throw new UserError("That request no longer exists.");
    if (r.status !== "pending") throw new UserError("Only requests that are still waiting can be cancelled. Ask your admin about approved leave.");
    await tx.update(leaveRequests).set({ status: "cancelled", decidedAt: new Date(), decidedBy: viewer.id }).where(eq(leaveRequests.id, r.id));
    await audit({ action: "leave.cancel", entity: "leave", entityId: r.id, summary: `${viewer.name} cancelled a leave request, ${span(r)}` });
  });
}

export async function decideLeave(raw: unknown) {
  const schema = z.object({ ids: z.array(uuid).min(1).max(100), approve: z.boolean(), note: z.string().trim().max(300).default("") });
  return runAction(schema, raw, (v) => can.admin(v) || v.role === "team_lead", async ({ input, viewer, tx, audit, onCommit }) => {
    for (const requestId of input.ids) {
      const [r] = await tx.select().from(leaveRequests).where(eq(leaveRequests.id, requestId)).for("update");
      if (!r) throw new UserError("That request no longer exists.");
      const [person] = await tx.select().from(users).where(eq(users.id, r.userId));
      if (!can.approve(viewer, person)) throw new UserError("You can only decide requests from your own team.");
      if (r.status !== "pending") throw new UserError(`${person.name}'s request was already decided.`);
      const days = input.approve ? await applyLeave(tx, r, viewer.id) : { paidDays: null, unpaidDays: null };
      await tx.update(leaveRequests).set({ status: input.approve ? "approved" : "rejected", ...days, decidedBy: viewer.id, decidedAt: new Date(), decisionNote: input.note || null }).where(eq(leaveRequests.id, r.id));
      await audit({ action: input.approve ? "leave.approve" : "leave.reject", entity: "leave", entityId: r.id, summary: `${input.approve ? "Approved" : "Rejected"} ${person.name}'s ${LABEL[r.kind]}, ${span(r)}`, before: { status: "pending" }, after: { ...days, note: input.note } });
      const unpaidNote = input.approve && r.kind === "paid" && days.unpaidDays ? ` ${days.unpaidDays} of those days are unpaid because your balance ran out.` : "";
      onCommit(() => notify([r.userId], { type: input.approve ? "approval" : "rejection", title: `Leave ${input.approve ? "approved" : "declined"}`, body: `your ${LABEL[r.kind]} for ${span(r)} was ${input.approve ? "approved" : "declined"}.${unpaidNote}${input.note ? ` “${input.note}”` : ""}`, href: "/profile/leave", email: true }));
    }
  });
}

export async function addLeaveFor(raw: unknown) {
  return runAction(leaveSchema.and(z.object({ userId: id })), raw, can.admin, async ({ input, viewer, tx, audit, onCommit }) => {
    if (await hasOverlap(tx, input.userId, input.startDate, input.endDate)) throw new UserError("They already have leave on some of those dates.");
    const [person] = await tx.select().from(users).where(eq(users.id, input.userId));
    if (!person) throw new UserError("That person no longer exists.");
    const [r] = await tx.insert(leaveRequests).values({ ...input, status: "approved", createdBy: viewer.id, decidedBy: viewer.id, decidedAt: new Date() }).returning();
    const days = await applyLeave(tx, r, viewer.id);
    await tx.update(leaveRequests).set(days).where(eq(leaveRequests.id, r.id));
    await audit({ action: "leave.add", entity: "leave", entityId: r.id, summary: `Added ${LABEL[r.kind]} for ${person.name}, ${span(r)}`, after: { ...input, ...days } });
    onCommit(() => notify([input.userId], { type: "approval", title: "Leave added for you", body: `${LABEL[r.kind]}, ${span(r)}.`, href: "/profile/leave" }));
  });
}

export async function revokeLeave(raw: unknown) {
  return runAction(z.object({ id: uuid }), raw, can.admin, async ({ input, viewer, tx, audit, onCommit }) => {
    const [r] = await tx.select().from(leaveRequests).where(eq(leaveRequests.id, input.id)).for("update");
    if (!r || r.status !== "approved") throw new UserError("Only approved leave can be cancelled.");
    await revertLeave(tx, r);
    await tx.update(leaveRequests).set({ status: "cancelled", decidedBy: viewer.id, decidedAt: new Date() }).where(eq(leaveRequests.id, r.id));
    const [person] = await tx.select({ name: users.name }).from(users).where(eq(users.id, r.userId));
    await audit({ action: "leave.revoke", entity: "leave", entityId: r.id, summary: `Cancelled ${person.name}'s approved ${LABEL[r.kind]}, ${span(r)}`, before: { status: "approved" }, after: { status: "cancelled" } });
    onCommit(() => notify([r.userId], { type: "rejection", title: "Approved leave cancelled", body: `your ${LABEL[r.kind]} for ${span(r)} was cancelled by ${viewer.name}.`, href: "/profile/leave", email: true }));
  });
}

export async function adjustLeaveBalance(raw: unknown) {
  return runAction(z.object({ userId: id, delta: z.number().min(-60).max(60).refine((n) => n !== 0, "Enter days to add or remove"), note: z.string().trim().min(3, "Add a note").max(200) }), raw, can.admin, async ({ input, tx, audit }) => {
    const [person] = await tx.select({ name: users.name }).from(users).where(eq(users.id, input.userId));
    if (!person) throw new UserError("That person no longer exists.");
    await tx.insert(leaveLedger).values({ userId: input.userId, period: monthOf(istDate(clock())), bucket: "regular", delta: input.delta, ref: `adjust:${randomUUID()}`, note: input.note });
    await audit({ action: "leave.adjust", entity: "user", entityId: input.userId, summary: `${input.delta > 0 ? "Added" : "Removed"} ${Math.abs(input.delta)} leave days for ${person.name}. ${input.note}`, after: input });
  });
}
