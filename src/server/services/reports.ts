import "server-only";
import { and, asc, between, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db, type DbLike, type Tx } from "@/db";
import { activityTypes, attendanceDays, brands, dailyReports, files, reportComments, reportItems, targets, teams, users } from "@/db/schema";
import { worked } from "@/domain/attendance";
import { type ReportItemInput, reportLock, validateReport } from "@/domain/report";
import { type DateStr, formatHM, istDate, monthOf } from "@/domain/time";
import { now as clock } from "../clock";
import { UserError } from "../errors";
import { assertMonthOpen, refreshReportFlag } from "./days";
import { readSettings } from "./settings";

export interface ReportDraft {
  date: DateStr;
  notes: string;
  submit: boolean;
  items: (ReportItemInput & { note?: string })[];
}

export async function getReport(tx: DbLike, userId: string, date: DateStr) {
  const [report] = await tx.select().from(dailyReports).where(and(eq(dailyReports.userId, userId), eq(dailyReports.date, date)));
  if (!report) return null;
  const items = await tx
    .select({
      id: reportItems.id, brandId: reportItems.brandId, activityTypeId: reportItems.activityTypeId, quantity: reportItems.quantity, note: reportItems.note,
      proofUrl: reportItems.proofUrl, proofFileId: reportItems.proofFileId, brand: brands.name, brandColor: brands.color, activity: activityTypes.name, unit: activityTypes.unit,
    })
    .from(reportItems)
    .innerJoin(activityTypes, eq(activityTypes.id, reportItems.activityTypeId))
    .leftJoin(brands, eq(brands.id, reportItems.brandId))
    .where(eq(reportItems.reportId, report.id))
    .orderBy(asc(reportItems.sortOrder));
  const comments = await tx
    .select({ id: reportComments.id, body: reportComments.body, createdAt: reportComments.createdAt, author: users.name })
    .from(reportComments)
    .innerJoin(users, eq(users.id, reportComments.authorId))
    .where(eq(reportComments.reportId, report.id))
    .orderBy(asc(reportComments.createdAt));
  return { ...report, items, comments };
}
export type FullReport = NonNullable<Awaited<ReturnType<typeof getReport>>>;

/** Brands, the team's activities, and this person's targets: what the form needs. */
export async function reportOptions(tx: DbLike, user: { id: string; teamId: string | null }, includeIds: { brands: string[]; activities: string[] } = { brands: [], activities: [] }) {
  const [brandRows, activityRows, targetRows] = await Promise.all([
    tx.select().from(brands).where(or(isNull(brands.archivedAt), includeIds.brands.length ? inArray(brands.id, includeIds.brands) : undefined)).orderBy(asc(brands.sortOrder), asc(brands.name)),
    tx
      .select()
      .from(activityTypes)
      .where(
        or(
          and(isNull(activityTypes.archivedAt), user.teamId ? eq(activityTypes.teamId, user.teamId) : sql`false`),
          includeIds.activities.length ? inArray(activityTypes.id, includeIds.activities) : undefined,
        ),
      )
      .orderBy(asc(activityTypes.sortOrder), asc(activityTypes.name)),
    tx.select().from(targets).where(and(isNull(targets.archivedAt), or(isNull(targets.userId), eq(targets.userId, user.id)))),
  ]);
  const dailyTarget = (id: string) => (targetRows.find((t) => t.activityTypeId === id && t.period === "daily" && t.userId) ?? targetRows.find((t) => t.activityTypeId === id && t.period === "daily"))?.quantity ?? null;
  return {
    brands: brandRows.map((b) => ({ id: b.id, name: b.name, color: b.color })),
    activities: activityRows.map((a) => ({ id: a.id, name: a.name, unit: a.unit, brandRequired: a.brandRequired, proofRequired: a.proofRequired, target: dailyTarget(a.id) ?? a.dailyTarget })),
  };
}
export type ReportOptions = Awaited<ReturnType<typeof reportOptions>>;

/** `byAdmin` skips the clock and the submit rules, never the payroll lock. */
export async function saveReport(tx: Tx, userId: string, draft: ReportDraft, byAdmin: { id: string } | null) {
  const now = clock();
  const s = await readSettings(tx);
  const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  if (!user) throw new UserError("That person no longer exists.");
  const [day] = await tx.select().from(attendanceDays).where(and(eq(attendanceDays.userId, userId), eq(attendanceDays.date, draft.date)));

  if (byAdmin) await assertMonthOpen(tx, draft.date);
  else {
    const lock = reportLock({ date: draft.date, now, hasWorked: !!day && worked(day.status), settings: s });
    if (lock === "not_today") throw new UserError("You can only write today's report.");
    if (lock === "after_cutoff") throw new UserError(`Reports closed at ${formatHM(s.reportCutoff)}. Ask your admin to change it.`);
    if (lock === "not_checked_in") throw new UserError("Clock in before writing your report.");
  }

  const before = await getReport(tx, userId, draft.date);
  const activityIds = [...new Set(draft.items.map((i) => i.activityTypeId))];
  const rules = activityIds.length ? await tx.select().from(activityTypes).where(inArray(activityTypes.id, activityIds)) : [];
  const known = new Set(before?.items.map((i) => i.activityTypeId));
  for (const r of rules) if (!byAdmin && (r.archivedAt || r.teamId !== user.teamId) && !known.has(r.id)) throw new UserError(`“${r.name}” is not available to your team any more.`);
  if (rules.length !== activityIds.length) throw new UserError("One of the activities no longer exists.");
  const brandIds = [...new Set(draft.items.flatMap((i) => (i.brandId ? [i.brandId] : [])))];
  if (brandIds.length && (await tx.select({ id: brands.id }).from(brands).where(inArray(brands.id, brandIds))).length !== brandIds.length) throw new UserError("One of the brands no longer exists.");
  const fileIds = draft.items.flatMap((i) => (i.proofFileId ? [i.proofFileId] : []));
  if (fileIds.length) {
    const owned = await tx.select({ id: files.id, owner: files.ownerId }).from(files).where(inArray(files.id, fileIds));
    const kept = new Set(before?.items.map((i) => i.proofFileId));
    if (fileIds.some((id) => !kept.has(id) && !owned.some((f) => f.id === id && (f.owner === userId || f.owner === byAdmin?.id)))) throw new UserError("One of the screenshots could not be found. Add it again.");
  }

  // A submitted report stays submitted; editing it must still leave it valid.
  const submitted = draft.submit || before?.status === "submitted";
  if (submitted) {
    const problem = validateReport(draft.items, new Map(rules.map((r) => [r.id, byAdmin ? { ...r, proofRequired: false } : r])), draft.notes);
    if (problem) throw new UserError(problem);
  }
  const values = {
    notes: draft.notes.trim(),
    status: submitted ? ("submitted" as const) : ("draft" as const),
    submittedAt: submitted ? (before?.submittedAt ?? now) : null,
    editedBy: byAdmin?.id ?? null,
    updatedAt: new Date(),
  };
  const [report] = await tx.insert(dailyReports).values({ userId, date: draft.date, ...values }).onConflictDoUpdate({ target: [dailyReports.userId, dailyReports.date], set: values }).returning();
  await tx.delete(reportItems).where(eq(reportItems.reportId, report.id));
  const rows = draft.items.filter((i) => !submitted || i.quantity > 0);
  if (rows.length) {
    await tx.insert(reportItems).values(
      rows.map((i, n) => ({ reportId: report.id, brandId: i.brandId, activityTypeId: i.activityTypeId, quantity: i.quantity, note: i.note?.trim() ?? "", proofUrl: i.proofUrl?.trim() || null, proofFileId: i.proofFileId ?? null, sortOrder: n })),
    );
  }
  if (!byAdmin && submitted && s.clockOutEnabled && day?.checkInAt && (!day.checkOutAt || day.autoCheckOut)) {
    await tx.update(attendanceDays).set({ checkOutAt: now, autoCheckOut: true }).where(eq(attendanceDays.id, day.id));
  }
  await refreshReportFlag(tx, userId, draft.date, s);
  return { report, before, first: submitted && before?.status !== "submitted" };
}

/** The latest earlier report, for "Copy yesterday's items". */
export async function previousItems(tx: DbLike, userId: string, date: DateStr) {
  const [prev] = await tx.select({ date: dailyReports.date }).from(dailyReports).where(and(eq(dailyReports.userId, userId), lt(dailyReports.date, date))).orderBy(desc(dailyReports.date)).limit(1);
  if (!prev) return [];
  const r = await getReport(tx, userId, prev.date);
  return (r?.items ?? []).map((i) => ({ brandId: i.brandId, activityTypeId: i.activityTypeId }));
}

export interface ReportFilter {
  start: DateStr;
  end: DateStr;
  userId?: string;
  teamId?: string;
  brandId?: string;
  activityId?: string;
}

function conditions(f: ReportFilter) {
  return and(
    between(dailyReports.date, f.start, f.end),
    eq(dailyReports.status, "submitted"),
    f.userId ? eq(dailyReports.userId, f.userId) : undefined,
    f.teamId ? eq(users.teamId, f.teamId) : undefined,
    f.brandId ? eq(reportItems.brandId, f.brandId) : undefined,
    f.activityId ? eq(reportItems.activityTypeId, f.activityId) : undefined,
  );
}

/** One row per item. Everything that counts output reads from here. */
export function itemRows(f: ReportFilter, tx: DbLike = db) {
  return tx
    .select({
      reportId: dailyReports.id, date: dailyReports.date, userId: users.id, person: users.name, teamId: users.teamId, team: teams.name,
      brandId: reportItems.brandId, brand: brands.name, brandColor: brands.color, activityId: activityTypes.id, activity: activityTypes.name, unit: activityTypes.unit,
      quantity: reportItems.quantity, note: reportItems.note, proofUrl: reportItems.proofUrl, proofFileId: reportItems.proofFileId,
    })
    .from(reportItems)
    .innerJoin(dailyReports, eq(dailyReports.id, reportItems.reportId))
    .innerJoin(users, eq(users.id, dailyReports.userId))
    .leftJoin(teams, eq(teams.id, users.teamId))
    .innerJoin(activityTypes, eq(activityTypes.id, reportItems.activityTypeId))
    .leftJoin(brands, eq(brands.id, reportItems.brandId))
    .where(conditions(f))
    .orderBy(desc(dailyReports.date), asc(users.name), asc(reportItems.sortOrder));
}
export type ItemRow = Awaited<ReturnType<typeof itemRows>>[number];

/** Submitted reports for the feed, newest first, including ones that only have notes. */
export async function reportFeed(f: ReportFilter, page = 1, size = 20) {
  const heads = await db
    .selectDistinct({ id: dailyReports.id, date: dailyReports.date, submittedAt: dailyReports.submittedAt, notes: dailyReports.notes, userId: users.id, person: users.name, image: users.image, team: teams.name })
    .from(dailyReports)
    .innerJoin(users, eq(users.id, dailyReports.userId))
    .leftJoin(teams, eq(teams.id, users.teamId))
    .leftJoin(reportItems, eq(reportItems.reportId, dailyReports.id))
    .where(conditions(f))
    .orderBy(desc(dailyReports.date), desc(dailyReports.submittedAt))
    .limit(size + 1)
    .offset((page - 1) * size);
  const slice = heads.slice(0, size);
  const items = slice.length ? (await itemRows({ start: f.start, end: f.end })).filter((i) => slice.some((h) => h.id === i.reportId)) : [];
  const comments = slice.length ? await db.select({ id: reportComments.id, reportId: reportComments.reportId, body: reportComments.body, createdAt: reportComments.createdAt, author: users.name }).from(reportComments).innerJoin(users, eq(users.id, reportComments.authorId)).where(inArray(reportComments.reportId, slice.map((h) => h.id))).orderBy(asc(reportComments.createdAt)) : [];
  return { hasMore: heads.length > size, reports: slice.map((h) => ({ ...h, items: items.filter((i) => i.reportId === h.id), comments: comments.filter((c) => c.reportId === h.id) })) };
}

/** Progress for the employee home: today and this month against targets. */
export async function targetProgress(tx: DbLike, user: { id: string; teamId: string | null }) {
  const today = istDate(clock());
  const rows = await tx
    .select({ id: targets.id, activityId: targets.activityTypeId, userId: targets.userId, period: targets.period, quantity: targets.quantity, name: activityTypes.name, unit: activityTypes.unit })
    .from(targets)
    .innerJoin(activityTypes, eq(activityTypes.id, targets.activityTypeId))
    .where(and(isNull(targets.archivedAt), isNull(activityTypes.archivedAt), user.teamId ? eq(activityTypes.teamId, user.teamId) : sql`false`, or(isNull(targets.userId), eq(targets.userId, user.id))));
  const mine = rows.filter((r) => r.userId || !rows.some((o) => o.userId && o.activityId === r.activityId && o.period === r.period));
  if (!mine.length) return [];
  const items = await itemRows({ start: `${monthOf(today)}-01`, end: today, userId: user.id }, tx);
  return mine.map((t) => ({
    ...t,
    done: items.filter((i) => i.activityId === t.activityId && (t.period === "monthly" || i.date === today)).reduce((n, i) => n + i.quantity, 0),
  }));
}
