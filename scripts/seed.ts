import "dotenv/config";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "../src/db";
import * as t from "../src/db/schema";
import { classifyCheckIn, dayKind, type DayStatus, worked } from "../src/domain/attendance";
import { suggestedHolidays } from "../src/domain/holidays-india";
import { DEFAULT_SETTINGS as S } from "../src/domain/settings";
import { addDays, addMonths, dateRange, hmToSeconds, istDate, istInstant, istSeconds, monthEnd, monthOf, monthStart, secondsToHM } from "../src/domain/time";
import { applyLeave, creditLeave } from "../src/server/services/leave";
import { finaliseMonth } from "../src/server/services/payroll";

/**
 * npm run db:seed            first-time setup, safe to run again
 * npm run db:seed -- --demo  also adds 6 sample people with two months of history
 */
const TEAMS = ["Product", "Social Media", "General"];
const BRANDS = [["Matosia Infotech", "#2F6FED"], ["Khilona Junction", "#EE6F2D"], ["Fibtech", "#0F8F9C"]] as const;
// name, unit, needs brand, needs proof, daily target
const ACTIVITIES: Record<string, [string, string, boolean, boolean, number | null][]> = {
  Product: [
    ["New product added", "products", true, false, 10], ["Product updated", "products", true, false, null], ["Pricing updated", "products", true, false, null], ["Product images updated", "products", true, false, null], ["Banner created", "banners", true, false, null],
    ["Category/collection updated", "categories", true, false, null], ["Product description written", "descriptions", true, false, null], ["Stock/inventory updated", "products", true, false, null], ["Order/customer issue resolved", "issues", true, false, null],
  ],
  "Social Media": [
    ["Instagram post", "posts", true, true, 2], ["Instagram reel", "reels", true, true, 1], ["Instagram story", "stories", true, false, 4], ["Facebook post", "posts", true, false, null], ["Facebook reel", "reels", true, false, null],
    ["YouTube short", "shorts", true, true, null], ["Creative designed", "creatives", true, false, null], ["Caption/copy written", "captions", true, false, null], ["Comments and DMs replied", "replies", true, false, null], ["Ad campaign created/updated", "campaigns", true, false, null],
  ],
};

async function base() {
  if (!(await db.select().from(t.teams).limit(1)).length) {
    const teams = await db.insert(t.teams).values(TEAMS.map((name, i) => ({ name, sortOrder: i + 1 }))).returning();
    await db.insert(t.brands).values(BRANDS.map(([name, color], i) => ({ name, color, sortOrder: i + 1 })));
    await db.insert(t.activityTypes).values(teams.flatMap((team) => (ACTIVITIES[team.name] ?? []).map(([name, unit, brandRequired, proofRequired, dailyTarget], i) => ({ teamId: team.id, name, unit, brandRequired, proofRequired, dailyTarget, sortOrder: i + 1 }))));
    console.log("Added teams, brands and activity types.");
  }
  await db.insert(t.settings).values(Object.entries(S).filter(([, value]) => value !== null).map(([key, value]) => ({ key, value: value as never }))).onConflictDoNothing();

  const [owner] = await db.select().from(t.users).where(eq(t.users.role, "super_admin")).limit(1);
  if (owner) return owner;
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase(), password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to create the super admin.");
  if (password.length < 10) throw new Error("SEED_ADMIN_PASSWORD must be at least 10 characters.");
  const user = await person({ email, password, name: process.env.SEED_ADMIN_NAME?.trim() || "Owner", role: "super_admin", tracksAttendance: false, twoFactorEnabled: true });
  console.log(`Created the super admin ${email}. Change the password after the first sign-in.`);
  return user;
}

async function person({ password, ...v }: Omit<typeof t.users.$inferInsert, "id"> & { password: string }) {
  const id = randomUUID();
  const [u] = await db.insert(t.users).values({ id, emailVerified: true, ...v }).returning();
  await db.insert(t.accounts).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(password) });
  return u;
}

/* ---------- demo ---------- */

let state = 20260101;
const rand = () => {
  state = (state + 0x6d2b79f5) | 0;
  let x = Math.imul(state ^ (state >>> 15), 1 | state);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
async function chunks<T>(rows: T[], insert: (part: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += 400) await insert(rows.slice(i, i + 400));
}

async function demo(ownerId: string) {
  const people = [
    { name: "Rohan Mehta", team: "Product", role: "team_lead", title: "Catalogue lead", salary: 38000, late: 0.08, off: 0.02 },
    { name: "Priya Nair", team: "Product", role: "employee", title: "Product executive", salary: 26000, late: 0.05, off: 0.02 },
    { name: "Imran Sheikh", team: "Product", role: "employee", title: "Product executive", salary: 24000, late: 0.28, off: 0.06 },
    { name: "Ananya Das", team: "Social Media", role: "team_lead", title: "Social media lead", salary: 36000, late: 0.06, off: 0.02 },
    { name: "Kabir Singh", team: "Social Media", role: "employee", title: "Video editor", salary: 28000, late: 0.18, off: 0.04 },
    { name: "Neha Kulkarni", team: "Social Media", role: "employee", title: "Content writer", salary: 22000, late: 0.1, off: 0.03 },
  ] as const;
  const emails = people.map((p) => `${p.name.split(" ")[0].toLowerCase()}@demo.dayroll.test`);
  if ((await db.select().from(t.users).where(inArray(t.users.email, emails))).length) return console.log("Demo people are already here.");
  const password = process.env.SEED_DEMO_PASSWORD || randomBytes(9).toString("base64url");

  // Tests pin the day; otherwise history runs up to right now.
  const now = process.env.SEED_NOW ? new Date(process.env.SEED_NOW) : new Date();
  const today = istDate(now), month = monthOf(today);
  const first = addMonths(month, -2), last = addMonths(month, -1), start = monthStart(first);
  const teams = await db.select().from(t.teams), brands = await db.select().from(t.brands), activities = await db.select().from(t.activityTypes);

  const suggested = [first, last, month].flatMap((m) => suggestedHolidays(Number(m.slice(0, 4))).filter((h) => monthOf(h.date) === m).map((h) => ({ date: h.date, name: h.name, createdBy: ownerId })));
  if (suggested.length) await db.insert(t.holidays).values(suggested).onConflictDoNothing();
  const hols = await db.select().from(t.holidays);

  const users: (typeof t.users.$inferSelect & { late: number; off: number })[] = [];
  for (const [i, p] of people.entries()) {
    const joiningDate = p.name === "Neha Kulkarni" ? addDays(start, 11) : addDays(start, -between(90, 700));
    const u = await person({ email: emails[i], password, name: p.name, role: p.role, teamId: teams.find((x) => x.name === p.team)!.id, designation: p.title, employeeCode: `HZ-${String(i + 1).padStart(3, "0")}`, phone: `90000 0000${i + 1}`, joiningDate });
    await db.insert(t.salaryStructures).values({ userId: u.id, monthlyPaise: p.salary * 100, effectiveFrom: joiningDate, createdBy: ownerId });
    if (p.name === "Rohan Mehta") await db.insert(t.salaryStructures).values({ userId: u.id, monthlyPaise: 42000_00, effectiveFrom: monthStart(last), createdBy: ownerId });
    for (const m of [first, last, month]) if (m >= monthOf(joiningDate)) await creditLeave(db, u, m, S);
    users.push({ ...u, late: p.late, off: p.off });
  }

  // Leave first, so generated days flow around it.
  const working = (m: string, n: number) => dateRange(monthStart(m), monthEnd(m)).filter((d) => dayKind(d, S, hols, null) === "working")[n];
  const leaves = [
    { u: 1, kind: "paid", from: working(first, 9), to: working(first, 9), reason: "Sister's engagement" },
    { u: 4, kind: "paid", from: working(last, 5), to: working(last, 7), reason: "Travelling home for a family function" },
    { u: 2, kind: "unpaid", from: working(first, 15), to: working(first, 16), reason: "Moving house" },
    { u: 5, kind: "half_day", from: working(last, 13), to: working(last, 13), reason: "Dentist in the afternoon" },
  ] as const;
  for (const l of leaves) {
    await db.transaction(async (tx) => {
      const at = istInstant(addDays(l.from, -4), "15:20");
      const [r] = await tx.insert(t.leaveRequests).values({ userId: users[l.u].id, kind: l.kind, startDate: l.from, endDate: l.to, reason: l.reason, status: "approved", createdBy: users[l.u].id, decidedBy: ownerId, decidedAt: at, createdAt: at }).returning();
      await tx.update(t.leaveRequests).set(await applyLeave(tx, r, ownerId)).where(eq(t.leaveRequests.id, r.id));
    });
  }
  const taken = await db.select({ userId: t.attendanceDays.userId, date: t.attendanceDays.date }).from(t.attendanceDays);

  const days: (typeof t.attendanceDays.$inferInsert)[] = [], reports: (typeof t.dailyReports.$inferInsert)[] = [], items: (typeof t.reportItems.$inferInsert)[] = [];
  const notes = ["Waiting for new product photos from the supplier.", "Client asked for the festive creatives a day early.", "Shopify was slow after lunch.", "All planned items done.", "Need approval on the new price list."];
  for (const date of dateRange(start, today)) {
    for (const u of users) {
      if (date < u.joiningDate! || taken.some((x) => x.userId === u.id && x.date === date)) continue;
      const kind = dayKind(date, S, hols, u.teamId);
      if (kind !== "working" && rand() > 0.012) continue;
      const row = { id: randomUUID(), userId: u.id, date };
      if (kind === "working" && rand() < u.off && date < today) {
        days.push({ ...row, status: "absent", source: "system", note: "No check-in" });
        continue;
      }
      const secs = rand() < u.late ? hmToSeconds("10:17") + between(0, 60 * 70) : hmToSeconds("09:25") + between(0, 60 * 48);
      const inAt = new Date(istInstant(date, secondsToHM(secs)).getTime() + between(0, 59) * 1000);
      if (inAt > now) continue;
      const c = classifyCheckIn(inAt, kind, S);
      const outAt = new Date(istInstant(date, "18:35").getTime() + between(0, 55 * 60) * 1000);
      const done = outAt <= now;
      const sends = done && rand() > (u.late > 0.2 ? 0.1 : 0.03);
      const status: DayStatus = c.status;
      days.push({ ...row, ...c, status, source: "self", checkInAt: inAt, checkOutAt: done ? outAt : null, autoCheckOut: done && sends, ip: "203.0.113.24", userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile", outsideOffice: rand() < 0.05, reportMissing: worked(status) && !sends && (date < today || istSeconds(now) >= hmToSeconds(S.reportCutoff)) });
      if (!sends) continue;
      const reportId = randomUUID();
      reports.push({ id: reportId, userId: u.id, date, status: "submitted", submittedAt: outAt, notes: rand() < 0.22 ? pick(notes) : "", createdAt: outAt, updatedAt: outAt });
      const mine = activities.filter((a) => a.teamId === u.teamId);
      const used = new Set<string>();
      for (let n = between(3, 6); n > 0; n--) {
        const a = pick(mine), b = pick(brands);
        if (used.has(a.id + b.id)) continue;
        used.add(a.id + b.id);
        const top = /replied/i.test(a.name) ? 40 : /reel|short|campaign|banner/i.test(a.name) ? 2 : /story|post|creative|caption/i.test(a.name) ? 5 : 18;
        items.push({ reportId, brandId: b.id, activityTypeId: a.id, quantity: between(1, top), proofUrl: a.proofRequired ? `https://example.com/${a.name.toLowerCase().replaceAll(" ", "-")}/${randomBytes(4).toString("hex")}` : null, sortOrder: n });
      }
    }
  }
  await chunks(days, (x) => db.insert(t.attendanceDays).values(x));
  await chunks(reports, (x) => db.insert(t.dailyReports).values(x));
  await chunks(items, (x) => db.insert(t.reportItems).values(x));

  const act = (name: string) => activities.find((a) => a.name === name)!.id;
  await db.insert(t.targets).values([
    { activityTypeId: act("New product added"), period: "monthly", quantity: 160 }, { activityTypeId: act("New product added"), period: "daily", quantity: 10 },
    { activityTypeId: act("Instagram post"), period: "monthly", quantity: 45 }, { activityTypeId: act("Instagram reel"), period: "daily", quantity: 1 },
  ]);
  await db.insert(t.payrollAdjustments).values([
    { month: first, userId: users[3].id, kind: "incentive", amountPaise: 3000_00, note: "Festive campaign", createdBy: ownerId }, { month: first, userId: users[2].id, kind: "advance", amountPaise: 5000_00, note: "Salary advance", createdBy: ownerId },
    { month: last, userId: users[4].id, kind: "bonus", amountPaise: 2000_00, note: "Best reel of the month", createdBy: ownerId },
  ]);
  await db.insert(t.announcements).values({ title: "New product photos folder", body: "Final photos now live in the shared drive under each brand's name. Please stop using the old folder.", authorId: ownerId, createdAt: istInstant(addDays(today, -2), "11:30") });
  await db.insert(t.notifications).values(users.map((u) => ({ userId: u.id, type: "announcement", title: "New product photos folder", body: "Final photos now live in the shared drive under each brand's name. Please stop using the old folder.", href: "/inbox", createdAt: istInstant(addDays(today, -2), "11:30") })));
  const lastReport = reports.filter((r) => r.userId === users[1].id).at(-1);
  if (lastReport) await db.insert(t.reportComments).values({ reportId: lastReport.id!, authorId: ownerId, body: "Nice work on the descriptions. Please add size charts for the toys next." });
  await db.insert(t.leaveRequests).values([
    { userId: users[1].id, kind: "paid", startDate: addDays(today, 6), endDate: addDays(today, 7), reason: "Family trip", createdBy: users[1].id },
    { userId: users[4].id, kind: "half_day", startDate: addDays(today, 3), endDate: addDays(today, 3), reason: "Bank work in the morning", createdBy: users[4].id },
  ]);
  // The older month is closed and paid; the newer one is left as a draft to try finalising.
  await db.transaction(async (tx) => {
    const r = await finaliseMonth(tx, first, ownerId);
    await tx.update(t.payslips).set({ paidOn: addDays(monthEnd(first), 4), paymentMode: "Bank transfer" }).where(inArray(t.payslips.id, r.payslipIds));
  });
  console.log(`Added 6 demo people, ${days.length} attendance days and ${reports.length} reports, ${first} to ${today}.`);
  console.log(process.env.SEED_DEMO_PASSWORD ? `Sign in as ${emails[1]} with SEED_DEMO_PASSWORD.` : `Sign in as ${emails[1]}, password ${password}`);
}

async function main() {
  const owner = await base();
  if (process.argv.includes("--demo")) await demo(owner.id);
  console.log("Seed finished.");
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
