import "server-only";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { leaveRequests, regularisationRequests, teams, users } from "@/db/schema";
import { can } from "@/domain/roles";
import { formatDate } from "@/domain/time";
import { previewLeave } from "./services/leave";
import type { Viewer } from "./viewer";

export interface RequestRow { id: string; type: "leave" | "attendance"; userId: string; name: string; image: string | null; team: string | null; title: string; detail: string; reason: string; status: string; note: string | null; at: Date }

/** Requests the viewer may decide. Leads see their own team, never themselves. */
export async function requestRows(v: Viewer, done: boolean): Promise<RequestRow[]> {
  const scope = can.admin(v) ? undefined : and(eq(users.teamId, v.teamId ?? "00000000-0000-0000-0000-000000000000"), ne(users.id, v.id));
  const who = { name: users.name, image: users.image, team: teams.name };
  const [leave, reg] = await Promise.all([
    db.select({ r: leaveRequests, ...who }).from(leaveRequests).innerJoin(users, eq(users.id, leaveRequests.userId)).leftJoin(teams, eq(teams.id, users.teamId)).where(and(scope, done ? inArray(leaveRequests.status, ["approved", "rejected", "cancelled"]) : eq(leaveRequests.status, "pending"))).orderBy(desc(leaveRequests.createdAt)).limit(100),
    db.select({ r: regularisationRequests, ...who }).from(regularisationRequests).innerJoin(users, eq(users.id, regularisationRequests.userId)).leftJoin(teams, eq(teams.id, users.teamId)).where(and(scope, done ? inArray(regularisationRequests.status, ["approved", "rejected"]) : eq(regularisationRequests.status, "pending"))).orderBy(desc(regularisationRequests.createdAt)).limit(100),
  ]);
  const short = (d: string) => formatDate(d, { weekday: "short", day: "numeric", month: "short" });
  const kind = { paid: "Paid leave", unpaid: "Unpaid leave", half_day: "Half day" };
  const rows: RequestRow[] = [];
  for (const { r, ...p } of leave) {
    const split = done ? null : await previewLeave(db, r);
    const paid = split?.paid ?? r.paidDays ?? 0, unpaid = split?.unpaid ?? r.unpaidDays ?? 0;
    const days = paid + unpaid;
    rows.push({ id: r.id, type: "leave", userId: r.userId, ...p, title: `${kind[r.kind]}, ${short(r.startDate)}${r.endDate !== r.startDate ? ` to ${short(r.endDate)}` : ""}`, detail: r.kind === "half_day" ? "Half a day of pay is deducted" : days ? `${days} working ${days === 1 ? "day" : "days"}: ${paid} paid, ${unpaid} unpaid` : "No working days in this range", reason: r.reason, status: r.status, note: r.decisionNote, at: r.createdAt });
  }
  for (const { r, ...p } of reg) rows.push({ id: r.id, type: "attendance", userId: r.userId, ...p, title: `Missed check-in, ${short(r.date)}`, detail: r.grantedStatus ? (r.grantedStatus === "present" ? "Marked present" : "Marked half day") : "Asked after check-in closed", reason: r.reason, status: r.status, note: r.decisionNote, at: r.createdAt });
  return rows.sort((a, b) => b.at.getTime() - a.at.getTime());
}
