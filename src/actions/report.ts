"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { dailyReports, reportComments, users } from "@/db/schema";
import { can } from "@/domain/roles";
import { formatDate } from "@/domain/time";
import { id, reportSchema, uuid } from "@/lib/validation";
import { runAction } from "@/server/action";
import { UserError } from "@/server/errors";
import { notify } from "@/server/services/notify";
import { saveReport } from "@/server/services/reports";

const slim = (r: Awaited<ReturnType<typeof saveReport>>["before"]) => r && { status: r.status, notes: r.notes, items: r.items.map((i) => ({ activity: i.activity, brand: i.brand, quantity: i.quantity })) };

export async function saveMyReport(raw: unknown) {
  return runAction(reportSchema, raw, (v) => v.tracksAttendance, async ({ input, viewer, tx, audit }) => {
    const { report, first } = await saveReport(tx, viewer.id, input, null);
    if (input.submit) await audit({ action: first ? "report.submit" : "report.update", entity: "report", entityId: report.id, summary: `${viewer.name} ${first ? "submitted" : "updated"} the report for ${formatDate(input.date)}`, after: { items: input.items.length } });
    return { status: report.status, savedAt: report.updatedAt.toISOString() };
  });
}

export async function saveReportFor(raw: unknown) {
  return runAction(reportSchema.and(z.object({ userId: id })), raw, can.admin, async ({ input, viewer, tx, audit, onCommit }) => {
    const { report, before } = await saveReport(tx, input.userId, { ...input, submit: true }, viewer);
    const [person] = await tx.select({ name: users.name }).from(users).where(eq(users.id, input.userId));
    await audit({ action: "report.admin_edit", entity: "report", entityId: report.id, summary: `Edited ${person.name}'s report for ${formatDate(input.date)}`, before: slim(before), after: { notes: input.notes, items: input.items } });
    onCommit(() => notify([input.userId], { type: "comment", title: "An admin edited your report", body: `your report for ${formatDate(input.date)} was changed.`, href: `/calendar?month=${input.date.slice(0, 7)}&day=${input.date}` }));
  });
}

export async function commentOnReport(raw: unknown) {
  return runAction(z.object({ reportId: uuid, body: z.string().trim().min(1, "Write a comment first").max(1000) }), raw, () => true, async ({ input, viewer, tx, audit, onCommit }) => {
    const [r] = await tx.select({ userId: dailyReports.userId, date: dailyReports.date, teamId: users.teamId }).from(dailyReports).innerJoin(users, eq(users.id, dailyReports.userId)).where(eq(dailyReports.id, input.reportId));
    if (!r) throw new UserError("That report no longer exists.");
    if (!can.view(viewer, { id: r.userId, teamId: r.teamId })) throw new UserError("You cannot comment on that report.");
    await tx.insert(reportComments).values({ reportId: input.reportId, authorId: viewer.id, body: input.body });
    await audit({ action: "report.comment", entity: "report", entityId: input.reportId, summary: `${viewer.name} commented on the report for ${formatDate(r.date)}` });
    if (r.userId !== viewer.id) onCommit(() => notify([r.userId], { type: "comment", title: `${viewer.name} commented on your report`, body: `“${input.body.slice(0, 140)}”`, href: `/calendar?month=${r.date.slice(0, 7)}&day=${r.date}` }));
  });
}
