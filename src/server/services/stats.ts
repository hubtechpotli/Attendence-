import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, type DbLike } from "@/db";
import { dailyReports, leaveRequests, regularisationRequests, users } from "@/db/schema";
import { streak, type ViewStatus, worked } from "@/domain/attendance";
import { addDays, type DateStr, istDate } from "@/domain/time";
import { now as clock } from "../clock";
import { loadDays, type DayView } from "./days";
import { itemRows } from "./reports";

export function tally(days: DayView[]) {
  const n = (f: (d: DayView) => boolean) => days.filter(f).length;
  const is = (s: ViewStatus) => n((d) => d.status === s);
  const present = is("present"), late = is("late"), half = is("half_day"), absent = is("absent"), leave = is("paid_leave") + is("unpaid_leave"), extra = is("extra_day");
  const expected = present + late + half + absent;
  return { present, late, half, absent, leave, extra, holidays: is("holiday"), weekOffs: is("week_off"), missingReports: n((d) => !!d.row?.reportMissing), rate: expected ? Math.round(((present + late + half * 0.5) / expected) * 100) : null };
}

function groupSum<T>(rows: T[], key: (r: T) => string, qty: (r: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + qty(r));
  return m;
}

export interface LivePerson {
  id: string;
  name: string;
  image: string | null;
  team: string | null;
  status: ViewStatus;
  checkInAt: string | null;
  checkOutAt: string | null;
  outside: boolean;
  report: "submitted" | "draft" | "none";
}

/** Everything on the dashboard's live half, in one call. */
export async function liveToday(teamId?: string | null) {
  const today = istDate(clock());
  const { people, days, settings } = await loadDays(db, { start: today, end: today, teamId });
  const ids = people.map((p) => p.id);
  const reports = ids.length ? await db.select({ userId: dailyReports.userId, status: dailyReports.status }).from(dailyReports).where(and(eq(dailyReports.date, today), inArray(dailyReports.userId, ids))) : [];
  const list: LivePerson[] = people
    .map((p) => {
      const d = days.get(p.id)![0];
      return { id: p.id, name: p.name, image: p.image, team: p.team, status: d.status, checkInAt: d.row?.checkInAt?.toISOString() ?? null, checkOutAt: d.row?.checkOutAt?.toISOString() ?? null, outside: !!d.row?.outsideOffice, report: reports.find((r) => r.userId === p.id)?.status ?? ("none" as const) };
    })
    .filter((p) => p.status !== "none");
  const items = await itemRows({ start: today, end: today, teamId: teamId ?? undefined });
  const by = (key: "brand" | "team") => [...groupSum(items, (i) => i[key] ?? (key === "brand" ? "No brand" : "No team"), (i) => i.quantity)].map(([name, value]) => ({ name, value, color: key === "brand" ? (items.find((i) => i.brand === name)?.brandColor ?? null) : null })).sort((a, b) => b.value - a.value);
  const scope = teamId ? sql`${users.teamId} = ${teamId}` : sql`true`;
  const [[leave], [reg]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(leaveRequests).innerJoin(users, eq(users.id, leaveRequests.userId)).where(and(eq(leaveRequests.status, "pending"), scope)),
    db.select({ n: sql<number>`count(*)::int` }).from(regularisationRequests).innerJoin(users, eq(users.id, regularisationRequests.userId)).where(and(eq(regularisationRequests.status, "pending"), scope)),
  ]);
  const count = (...s: ViewStatus[]) => list.filter((p) => s.includes(p.status)).length;
  const atWork = list.filter((p) => worked(p.status));
  return {
    date: today,
    serverNow: clock().toISOString(),
    checkInClose: settings.checkInClose,
    reportCutoff: settings.reportCutoff,
    dayOff: list.length > 0 && list.every((p) => p.status === "week_off" || p.status === "holiday"),
    counts: { total: list.length, present: count("present", "extra_day"), late: count("late"), half: count("half_day"), absent: count("absent"), leave: count("paid_leave", "unpaid_leave"), unmarked: count("pending"), submitted: atWork.filter((p) => p.report === "submitted").length, pendingReports: atWork.filter((p) => p.report !== "submitted").length },
    people: list,
    outputByBrand: by("brand"),
    outputByTeam: by("team"),
    pending: { leave: leave.n, regularisation: reg.n },
  };
}
export type LiveToday = Awaited<ReturnType<typeof liveToday>>;

/** Share of expected people who came, per working day. */
export async function attendanceTrend(length = 30, teamId?: string | null) {
  const today = istDate(clock());
  const { days, dates } = await loadDays(db, { start: addDays(today, -(length - 1)), end: today, teamId });
  const all = [...days.values()];
  return dates.map((date, i) => {
    const s = all.map((d) => d[i].status);
    const came = s.filter((x) => x === "present" || x === "half_day").length;
    const late = s.filter((x) => x === "late").length;
    const absent = s.filter((x) => x === "absent").length;
    const expected = came + late + absent;
    return { date, onTime: came, late, absent, rate: expected ? Math.round(((came + late) / expected) * 100) : null };
  });
}

export async function streaksFor(tx: DbLike, userId: string) {
  const today = istDate(clock());
  const { days } = await loadDays(tx, { start: addDays(today, -90), end: today, userIds: [userId] });
  const list = days.get(userId) ?? [];
  const submitted = new Set((await tx.select({ d: dailyReports.date }).from(dailyReports).where(and(eq(dailyReports.userId, userId), eq(dailyReports.status, "submitted")))).map((r) => r.d));
  const st = list.map((d) => d.status);
  return {
    onTime: streak(st, (s) => s === "present" || s === "extra_day"),
    // Today only counts once it is sent; until then it does not break the streak.
    reports: streak(st.map((s, i) => (list[i].date === today && !submitted.has(today) ? "pending" : s)), (_s, i) => submitted.has(list[i].date)),
  };
}

export async function analytics(f: { start: DateStr; end: DateStr; teamId?: string }) {
  const [{ people, days }, items] = await Promise.all([loadDays(db, f), itemRows(f)]);
  const perPerson = people
    .map((p) => {
      const mine = items.filter((i) => i.userId === p.id);
      const t = tally(days.get(p.id)!);
      return { id: p.id, name: p.name, image: p.image, team: p.team, output: mine.reduce((n, i) => n + i.quantity, 0), ...t };
    })
    .sort((a, b) => b.output - a.output);
  const totals = (k: (i: (typeof items)[number]) => string) => [...groupSum(items, k, (i) => i.quantity)].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  const byDay = groupSum(items, (i) => i.date, (i) => i.quantity);
  return { perPerson, byBrand: totals((i) => i.brand ?? "No brand"), byActivity: totals((i) => i.activity), byDay, items };
}

export async function teamOptions() {
  const { teams, brands, activityTypes } = await import("@/db/schema");
  const [t, b, a, u] = await Promise.all([
    db.select({ id: teams.id, name: teams.name, archivedAt: teams.archivedAt }).from(teams).orderBy(asc(teams.sortOrder), asc(teams.name)),
    db.select({ id: brands.id, name: brands.name, color: brands.color, archivedAt: brands.archivedAt }).from(brands).orderBy(asc(brands.sortOrder), asc(brands.name)),
    db.select({ id: activityTypes.id, name: activityTypes.name, teamId: activityTypes.teamId, archivedAt: activityTypes.archivedAt }).from(activityTypes).orderBy(asc(activityTypes.sortOrder)),
    db.select({ id: users.id, name: users.name, teamId: users.teamId }).from(users).where(eq(users.tracksAttendance, true)).orderBy(asc(users.name)),
  ]);
  return { teams: t, brands: b, activities: a, people: u };
}
