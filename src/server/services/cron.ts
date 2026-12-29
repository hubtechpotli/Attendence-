import "server-only";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { attendanceDays, cooldowns, cronRuns, dailyReports, rateLimits, users, verifications } from "@/db/schema";
import { worked } from "@/domain/attendance";
import type { Settings } from "@/domain/settings";
import { addDays, addMonths, type DateStr, formatDate, formatHM, formatMonth, hmToSeconds, istDate, istSeconds, monthEnd, monthOf, monthStart } from "@/domain/time";
import { env } from "@/env";
import { writeAudit } from "../audit";
import { now as clock } from "../clock";
import { sendEmail } from "../email";
import { loadDays, refreshReportFlag } from "./days";
import { creditLeave } from "./leave";
import { notify } from "./notify";
import { itemRows } from "./reports";
import { readSettings } from "./settings";
import { tally } from "./stats";

type Job = "checkin_reminder" | "mark_absent" | "report_reminder" | "report_missing" | "admin_digest" | "leave_credit" | "monthly_summary" | "cleanup";
export const JOBS: Job[] = ["checkin_reminder", "mark_absent", "report_reminder", "report_missing", "admin_digest", "leave_credit", "monthly_summary", "cleanup"];
export const isJob = (s: string): s is Job => (JOBS as string[]).includes(s);

const handlers: Record<Job, (key: string, s: Settings) => Promise<unknown>> = {
  async checkin_reminder(date, s) {
    const { days } = await loadDays(db, { start: date, end: date });
    const ids = [...days].filter(([, d]) => d[0].status === "pending").map(([id]) => id);
    await notify(ids, { type: "reminder", title: "You have not clocked in yet", body: `check-in closes at ${formatHM(s.checkInClose)}. After that the day counts as absent.`, href: "/home", email: true, cta: "Clock in" });
    return { reminded: ids.length };
  },
  async mark_absent(date) {
    const { days } = await loadDays(db, { start: date, end: date });
    const ids = [...days].filter(([, d]) => !d[0].row && d[0].kind === "working" && d[0].status !== "none").map(([id]) => id);
    if (ids.length) await db.insert(attendanceDays).values(ids.map((userId) => ({ userId, date, status: "absent" as const, source: "system" as const, note: "No check-in" }))).onConflictDoNothing();
    if (ids.length) await writeAudit(db, null, { action: "attendance.auto_absent", entity: "attendance", entityId: date, summary: `Marked ${ids.length} people absent for ${formatDate(date)}`, after: ids });
    return { absent: ids.length };
  },
  async report_reminder(date, s) {
    const { days } = await loadDays(db, { start: date, end: date });
    const at = [...days].filter(([, d]) => worked(d[0].status)).map(([id]) => id);
    const done = at.length ? await db.select({ id: dailyReports.userId }).from(dailyReports).where(and(eq(dailyReports.date, date), eq(dailyReports.status, "submitted"), inArray(dailyReports.userId, at))) : [];
    const ids = at.filter((id) => !done.some((d) => d.id === id));
    await notify(ids, { type: "reminder", title: "Your report is still open", body: `send today's report before ${formatHM(s.reportCutoff)}. It locks after that.`, href: "/report", email: true, cta: "Write the report" });
    return { reminded: ids.length };
  },
  async report_missing(date, s) {
    const rows = await db.select({ userId: attendanceDays.userId }).from(attendanceDays).where(eq(attendanceDays.date, date));
    let missing = 0;
    for (const r of rows) if (await refreshReportFlag(db, r.userId, date, s)) missing++;
    return { missing };
  },
  async admin_digest(date) {
    const { people, days } = await loadDays(db, { start: date, end: date });
    const live = people.map((p) => ({ p, d: days.get(p.id)![0] })).filter((x) => x.d.status !== "none");
    if (!live.length || live.every((x) => x.d.status === "week_off" || x.d.status === "holiday")) return { skipped: "day off" };
    const items = await itemRows({ start: date, end: date });
    const reported = new Set((await db.select({ id: dailyReports.userId }).from(dailyReports).where(and(eq(dailyReports.date, date), eq(dailyReports.status, "submitted")))).map((r) => r.id));
    const n = (...s: string[]) => String(live.filter((x) => s.includes(x.d.status)).length);
    const byBrand = new Map<string, number>();
    for (const i of items) byBrand.set(i.brand ?? "No brand", (byBrand.get(i.brand ?? "No brand") ?? 0) + i.quantity);
    const props = {
      date: formatDate(date, { weekday: "long", day: "numeric", month: "long" }),
      counts: [["On time", n("present", "extra_day")], ["Late", n("late")], ["Half day", n("half_day")], ["Absent", n("absent", "pending")], ["On leave", n("paid_leave", "unpaid_leave")], ["Reports in", `${live.filter((x) => reported.has(x.p.id)).length} of ${live.filter((x) => worked(x.d.status)).length}`]] as [string, string][],
      missing: live.filter((x) => worked(x.d.status) && !reported.has(x.p.id)).map((x) => x.p.name),
      output: [...byBrand].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, String(v)] as [string, string]),
      url: `${env().BETTER_AUTH_URL}/admin`,
    };
    const admins = await db.select().from(users).where(and(inArray(users.role, ["admin", "super_admin"]), eq(users.banned, false), eq(users.notifyEmail, true)));
    for (const a of admins) await sendEmail({ to: a.email, template: "digest", props }).catch((e) => console.error("Digest failed", e));
    return { sent: admins.length };
  },
  async leave_credit(month, s) {
    const people = await db.select().from(users).where(and(eq(users.tracksAttendance, true), eq(users.banned, false)));
    let credited = 0;
    for (const p of people) {
      if (p.joiningDate && p.joiningDate > monthEnd(month)) continue;
      if (p.lastWorkingDate && p.lastWorkingDate < monthStart(month)) continue;
      if (await creditLeave(db, p, month, s)) credited++;
    }
    return { credited };
  },
  async monthly_summary(month) {
    const { people, days } = await loadDays(db, { start: monthStart(month), end: monthEnd(month) });
    const items = await itemRows({ start: monthStart(month), end: monthEnd(month) });
    const prefs = new Map((await db.select({ id: users.id, on: users.notifyEmail }).from(users)).map((u) => [u.id, u.on]));
    let sent = 0;
    for (const p of people) {
      if (p.banned || !prefs.get(p.id)) continue;
      const t = tally(days.get(p.id)!);
      const out = new Map<string, number>();
      for (const i of items) if (i.userId === p.id) out.set(i.activity, (out.get(i.activity) ?? 0) + i.quantity);
      await sendEmail({
        to: p.email,
        template: "monthly",
        props: {
          name: p.name.split(" ")[0], month: formatMonth(month), url: `${env().BETTER_AUTH_URL}/calendar?month=${month}`,
          rows: [["On time", String(t.present)], ["Late", String(t.late)], ["Half days", String(t.half)], ["Absent", String(t.absent)], ["Leave", String(t.leave)], ["Reports missed", String(t.missingReports)]],
          output: [...out].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [k, String(v)]),
        },
      }).then(() => sent++).catch((e) => console.error("Monthly summary failed", e));
    }
    return { sent };
  },
  async cleanup() {
    await db.delete(verifications).where(lt(verifications.expiresAt, new Date()));
    await db.delete(cooldowns).where(lt(cooldowns.at, new Date(Date.now() - 86_400_000)));
    await db.delete(rateLimits).where(lt(rateLimits.lastRequest, Date.now() - 86_400_000));
    return {};
  },
};

/** Claims (job, key) first, so a repeat or a second server does nothing. A failed or stuck run may be retried. */
export async function runJob(job: Job, key: string) {
  const claimed = await db
    .insert(cronRuns)
    .values({ job, runKey: key, status: "running" })
    .onConflictDoUpdate({
      target: [cronRuns.job, cronRuns.runKey],
      set: { status: "running", startedAt: new Date(), finishedAt: null },
      setWhere: sql`${cronRuns.status} = 'failed' or (${cronRuns.status} = 'running' and ${cronRuns.startedAt} < now() - interval '15 minutes')`,
    })
    .returning();
  if (!claimed.length) return { job, key, status: "already done" as const };
  const where = and(eq(cronRuns.job, job), eq(cronRuns.runKey, key));
  try {
    const result = await handlers[job](key, await readSettings(db));
    await db.update(cronRuns).set({ status: "done", result, finishedAt: new Date() }).where(where);
    return { job, key, status: "done" as const, result };
  } catch (e) {
    console.error(`Cron job ${job} (${key}) failed`, e);
    await db.update(cronRuns).set({ status: "failed", result: { error: String(e) }, finishedAt: new Date() }).where(where);
    return { job, key, status: "failed" as const };
  }
}

/** Which jobs are due right now. Times come from Settings, so changing a cutoff moves its jobs too. */
export function dueJobs(now: Date, s: Settings): { job: Job; key: string }[] {
  const today = istDate(now);
  const t = istSeconds(now);
  const month = monthOf(today);
  const due: { job: Job; key: string }[] = [];
  const yesterday: DateStr = addDays(today, -1);
  // Catch up on yesterday first in case the scheduler was down.
  due.push({ job: "mark_absent", key: yesterday }, { job: "report_missing", key: yesterday });
  const close = hmToSeconds(s.checkInClose);
  const cutoff = hmToSeconds(s.reportCutoff);
  if (t >= close - s.reminderCheckInMins * 60 && t < close) due.push({ job: "checkin_reminder", key: today });
  if (t >= close) due.push({ job: "mark_absent", key: today });
  if (t >= cutoff - s.reminderReportMins * 60 && t < cutoff) due.push({ job: "report_reminder", key: today });
  if (t >= cutoff) due.push({ job: "report_missing", key: today });
  if (t >= hmToSeconds(s.digestTime)) due.push({ job: "admin_digest", key: today });
  due.push({ job: "leave_credit", key: month }, { job: "cleanup", key: today });
  if (Number(today.slice(8)) <= 3 && t >= hmToSeconds("09:00")) due.push({ job: "monthly_summary", key: addMonths(month, -1) });
  return due;
}

export async function tick() {
  const results = [];
  for (const d of dueJobs(clock(), await readSettings(db))) results.push(await runJob(d.job, d.key));
  return results;
}
