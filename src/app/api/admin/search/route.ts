import { and, asc, eq, ilike, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { activityTypes, brands, teams, users } from "@/db/schema";
import { can } from "@/domain/roles";
import { getViewer } from "@/server/viewer";

export async function GET(req: Request) {
  const v = await getViewer();
  if (!v) return Response.json([], { status: 401 });
  if (!can.admin(v)) return Response.json([], { status: 403 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const [people, t, b, a] = await Promise.all([
    db.select({ id: users.id, name: users.name, email: users.email, image: users.image, team: teams.name }).from(users).leftJoin(teams, eq(teams.id, users.teamId)).where(q ? or(ilike(users.name, like), ilike(users.email, like), ilike(users.employeeCode, like), ilike(users.phone, like)) : undefined).orderBy(asc(users.banned), asc(users.name)).limit(q ? 8 : 5),
    q ? db.select().from(teams).where(and(ilike(teams.name, like), isNull(teams.archivedAt))).limit(4) : [],
    q ? db.select().from(brands).where(and(ilike(brands.name, like), isNull(brands.archivedAt))).limit(4) : [],
    q ? db.select().from(activityTypes).where(and(ilike(activityTypes.name, like), isNull(activityTypes.archivedAt))).limit(4) : [],
  ]);
  return Response.json([
    ...people.map((p) => ({ id: p.id, group: "People", name: p.name, sub: p.team ? `${p.team}, ${p.email}` : p.email, href: `/admin/employees/${p.id}`, image: p.image })),
    ...t.map((x) => ({ id: x.id, group: "Teams", name: x.name, sub: "See attendance", href: `/admin/attendance?team=${x.id}` })),
    ...b.map((x) => ({ id: x.id, group: "Brands", name: x.name, sub: "See work done", href: `/admin/reports?brand=${x.id}` })),
    ...a.map((x) => ({ id: x.id, group: "Activities", name: x.name, sub: "See work done", href: `/admin/reports?activity=${x.id}` })),
  ]);
}
