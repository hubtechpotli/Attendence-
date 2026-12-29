import { and, asc, count, eq, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import { ActivityForm, BrandForm, RemoveTarget, TargetForm, TeamForm } from "@/components/admin/setup-forms";
import { ActivityList, ArchivedList, BrandList, TeamList } from "@/components/admin/setup-lists";
import { Card, CardTitle, PageHeader } from "@/components/ui/kit";
import { db } from "@/db";
import { activityTypes, brands, targets, teams, users } from "@/db/schema";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Setup" };

export default async function SetupPage() {
  await requireAdmin();
  const [t, b, a, sizes, people, goals] = await Promise.all([
    db.select().from(teams).orderBy(asc(teams.sortOrder), asc(teams.name)), db.select().from(brands).orderBy(asc(brands.sortOrder), asc(brands.name)), db.select().from(activityTypes).orderBy(asc(activityTypes.sortOrder), asc(activityTypes.name)),
    db.select({ teamId: users.teamId, n: count() }).from(users).where(eq(users.banned, false)).groupBy(users.teamId),
    db.select({ id: users.id, name: users.name, teamId: users.teamId }).from(users).where(and(eq(users.tracksAttendance, true), eq(users.banned, false))).orderBy(asc(users.name)),
    db.select().from(targets).where(isNull(targets.archivedAt)).orderBy(asc(targets.createdAt)),
  ]);
  const live = <T extends { archivedAt: Date | null }>(x: T[]) => x.filter((i) => !i.archivedAt);
  const teamsOn = live(t);
  const archived = [...t.map((x) => ({ ...x, kind: "team" as const })), ...b.map((x) => ({ ...x, kind: "brand" as const })), ...a.map((x) => ({ ...x, kind: "activity" as const }))].filter((x) => x.archivedAt).map(({ kind, id, name }) => ({ kind, id, name }));
  const none = <p className="py-2 text-muted">Nothing here yet.</p>;
  return (
    <>
      <PageHeader title="Setup" hint="Drag to change the order people see in the report form." />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <Card><CardTitle action={<BrandForm key={b.length} />}>Brands</CardTitle>{live(b).length ? <BrandList items={live(b).map(({ id, name, color, logoFileId }) => ({ id, name, color, logoFileId }))} /> : none}</Card>
          <Card><CardTitle action={<TeamForm key={t.length} />}>Teams</CardTitle>{teamsOn.length ? <TeamList items={teamsOn.map(({ id, name }) => ({ id, name, people: sizes.find((s) => s.teamId === id)?.n ?? 0 }))} /> : none}</Card>
          <Card>
            <CardTitle action={live(a).length > 0 && <TargetForm key={goals.length} people={people} activities={live(a).filter((x) => teamsOn.some((y) => y.id === x.teamId)).map((x) => ({ id: x.id, name: x.name, teamId: x.teamId, team: t.find((y) => y.id === x.teamId)!.name }))} />}>Targets</CardTitle>
            {!goals.length && <p className="py-2 text-muted">Set a target and people see their progress on Home.</p>}
            <ul className="divide-y divide-line">{goals.map((g) => <li key={g.id} className="flex min-h-14 items-center gap-3"><span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.find((x) => x.id === g.activityTypeId)?.name}</span><span className="block text-[13px] text-muted">{g.userId ? (people.find((p) => p.id === g.userId)?.name ?? "Former employee") : "Everyone in the team"}</span></span><span className="tnum font-semibold">{g.quantity} <span className="font-normal text-muted">{g.period === "daily" ? "a day" : "a month"}</span></span><RemoveTarget id={g.id} /></li>)}</ul>
          </Card>
          {archived.length > 0 && <Card><CardTitle>Archived</CardTitle><ArchivedList items={archived} /></Card>}
        </div>
        <div className="space-y-3">
          {teamsOn.map((team) => { const mine = live(a).filter((x) => x.teamId === team.id); return <Card key={team.id}><CardTitle action={<ActivityForm key={mine.length} teamId={team.id} />}>{team.name} activities</CardTitle>{mine.length ? <ActivityList items={mine.map(({ id, teamId, name, unit, brandRequired, proofRequired, dailyTarget }) => ({ id, teamId, name, unit, brandRequired, proofRequired, dailyTarget }))} /> : <p className="py-2 text-muted">Add what this team does each day. People pick from this list in their report.</p>}</Card>; })}
        </div>
      </div>
    </>
  );
}
