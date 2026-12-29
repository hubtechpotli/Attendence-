import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { teams, users } from "@/db/schema";
import { can, isAdminRole } from "@/domain/roles";
import { auth } from "./auth";

/**
 * The signed-in person, read from the database on every request. Disabling or kicking
 * someone deletes their sessions, so their very next request lands here as null.
 */
export const getViewer = cache(async () => {
  const s = await auth().api.getSession({ headers: await headers(), query: { disableRefresh: true } });
  if (!s) return null;
  const [row] = await db.select({ user: users, team: teams.name }).from(users).leftJoin(teams, eq(teams.id, users.teamId)).where(eq(users.id, s.user.id));
  if (!row || row.user.banned) return null;
  return { ...row.user, teamName: row.team, sessionId: s.session.id };
});
export type Viewer = NonNullable<Awaited<ReturnType<typeof getViewer>>>;

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/login?ended=1");
  return v;
}

export async function requireAdmin(): Promise<Viewer> {
  const v = await requireViewer();
  if (!isAdminRole(v.role)) redirect("/home");
  return v;
}

export async function requireSalary(): Promise<Viewer> {
  const v = await requireAdmin();
  if (!can.salary(v)) redirect("/admin?denied=payroll");
  return v;
}

/** Admins and team leads. */
export async function requireApprover(): Promise<Viewer> {
  const v = await requireViewer();
  if (!isAdminRole(v.role) && !(v.role === "team_lead" && v.teamId)) redirect("/home");
  return v;
}

export const homePathFor = (v: { role: string }) => (isAdminRole(v.role) ? "/admin" : "/home");
