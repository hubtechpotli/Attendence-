"use server";
import { eq, inArray, max, sql } from "drizzle-orm";
import { z } from "zod";
import { activityTypes, announcements, brands, settings as settingsTable, settingsHistory, targets, teams, users } from "@/db/schema";
import { can } from "@/domain/roles";
import { settingsSchema, validateTimings } from "@/domain/settings";
import { id, uuid } from "@/lib/validation";
import { runAction } from "@/server/action";
import { UserError } from "@/server/errors";
import { notify } from "@/server/services/notify";
import { readSettings } from "@/server/services/settings";

const name = z.string().trim().min(2, "Enter a name").max(80);
const TABLES = { team: teams, brand: brands, activity: activityTypes } as const;

export async function saveTeam(raw: unknown) {
  return runAction(z.object({ id: uuid.optional(), name }), raw, can.admin, async ({ input, tx, audit }) => {
    if (input.id) await tx.update(teams).set({ name: input.name }).where(eq(teams.id, input.id));
    else {
      const [{ m }] = await tx.select({ m: max(teams.sortOrder) }).from(teams);
      await tx.insert(teams).values({ name: input.name, sortOrder: (m ?? 0) + 1 });
    }
    await audit({ action: input.id ? "team.update" : "team.add", entity: "team", entityId: input.id, summary: `${input.id ? "Renamed a team to" : "Added team"} ${input.name}`, after: input });
  });
}

export async function saveBrand(raw: unknown) {
  return runAction(z.object({ id: uuid.optional(), name, color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour"), logoFileId: uuid.nullable().optional() }), raw, can.admin, async ({ input: { id: brandId, ...v }, tx, audit }) => {
    if (brandId) await tx.update(brands).set(v).where(eq(brands.id, brandId));
    else {
      const [{ m }] = await tx.select({ m: max(brands.sortOrder) }).from(brands);
      await tx.insert(brands).values({ ...v, sortOrder: (m ?? 0) + 1 });
    }
    await audit({ action: brandId ? "brand.update" : "brand.add", entity: "brand", entityId: brandId, summary: `${brandId ? "Updated" : "Added"} brand ${v.name}`, after: v });
  });
}

export async function saveActivity(raw: unknown) {
  const schema = z.object({ id: uuid.optional(), teamId: uuid, name, unit: z.string().trim().min(1, "Enter a unit, such as posts").max(30), brandRequired: z.boolean(), proofRequired: z.boolean(), dailyTarget: z.number().int().min(1).max(9999).nullable() });
  return runAction(schema, raw, can.admin, async ({ input: { id: activityId, ...v }, tx, audit }) => {
    if (activityId) await tx.update(activityTypes).set(v).where(eq(activityTypes.id, activityId));
    else {
      const [{ m }] = await tx.select({ m: max(activityTypes.sortOrder) }).from(activityTypes).where(eq(activityTypes.teamId, v.teamId));
      await tx.insert(activityTypes).values({ ...v, sortOrder: (m ?? 0) + 1 });
    }
    await audit({ action: activityId ? "activity.update" : "activity.add", entity: "activity", entityId: activityId, summary: `${activityId ? "Updated" : "Added"} activity ${v.name}`, after: v });
  });
}

/** Archive hides a row from new reports. Old reports keep pointing at it. */
export async function setArchived(raw: unknown) {
  return runAction(z.object({ kind: z.enum(["team", "brand", "activity"]), id: uuid, archived: z.boolean() }), raw, can.admin, async ({ input, tx, audit }) => {
    const table = TABLES[input.kind];
    if (input.kind === "team" && input.archived) {
      const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(users).where(sql`${users.teamId} = ${input.id} and not ${users.banned}`);
      if (n > 0) throw new UserError(`${n} active ${n === 1 ? "person is" : "people are"} in this team. Move them first.`);
    }
    const [row] = await tx.update(table).set({ archivedAt: input.archived ? new Date() : null }).where(eq(table.id, input.id)).returning();
    await audit({ action: `${input.kind}.${input.archived ? "archive" : "restore"}`, entity: input.kind, entityId: input.id, summary: `${input.archived ? "Archived" : "Restored"} ${input.kind} ${row?.name ?? ""}` });
  });
}

export async function reorder(raw: unknown) {
  return runAction(z.object({ kind: z.enum(["team", "brand", "activity"]), ids: z.array(uuid).min(1).max(200) }), raw, can.admin, async ({ input, tx, audit }) => {
    const table = TABLES[input.kind];
    for (const [i, rowId] of input.ids.entries()) await tx.update(table).set({ sortOrder: i + 1 }).where(eq(table.id, rowId));
    await audit({ action: `${input.kind}.reorder`, entity: input.kind, summary: `Changed the order of ${input.kind === "activity" ? "activities" : `${input.kind}s`}` });
  });
}

export async function saveTarget(raw: unknown) {
  return runAction(z.object({ activityTypeId: uuid, userId: id.nullable(), period: z.enum(["daily", "monthly"]), quantity: z.number().int().min(1, "Enter a target above zero").max(99_999) }), raw, can.admin, async ({ input, tx, audit }) => {
    await tx.update(targets).set({ archivedAt: new Date() }).where(sql`${targets.activityTypeId} = ${input.activityTypeId} and ${targets.period} = ${input.period} and ${targets.userId} is not distinct from ${input.userId} and ${targets.archivedAt} is null`);
    await tx.insert(targets).values(input);
    await audit({ action: "target.set", entity: "target", summary: `Set a ${input.period} target of ${input.quantity}`, after: input });
  });
}

export async function removeTarget(raw: unknown) {
  return runAction(z.object({ id: uuid }), raw, can.admin, async ({ input, tx, audit }) => {
    await tx.update(targets).set({ archivedAt: new Date() }).where(eq(targets.id, input.id));
    await audit({ action: "target.remove", entity: "target", entityId: input.id, summary: "Removed a target" });
  });
}

export async function saveSettings(raw: unknown) {
  return runAction(settingsSchema.partial(), raw, can.admin, async ({ input, viewer, tx, audit }) => {
    const before = await readSettings(tx);
    // Only keys that were actually sent: partial() must not reset the others to defaults.
    const sent = Object.fromEntries(Object.entries(input).filter(([k]) => raw !== null && typeof raw === "object" && k in raw)) as Partial<typeof before>;
    const next = { ...before, ...sent };
    const problem = validateTimings(next);
    if (problem) throw new UserError(problem);
    const changed = (Object.keys(sent) as (keyof typeof before)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(next[k]));
    const payrollKeys = ["perDayBasis", "latePenaltyEnabled", "latePenaltyEvery", "latePenaltyDays", "extraDayRate"];
    if (changed.some((k) => payrollKeys.includes(k)) && !can.salary(viewer)) throw new UserError("Only the super admin can change payroll rules.");
    for (const key of changed) {
      await tx.insert(settingsTable).values({ key, value: sql`${JSON.stringify(next[key])}::jsonb`, updatedBy: viewer.id }).onConflictDoUpdate({ target: settingsTable.key, set: { value: sql`${JSON.stringify(next[key])}::jsonb`, updatedBy: viewer.id, updatedAt: new Date() } });
      await tx.insert(settingsHistory).values({ key, oldValue: before[key] as never, newValue: next[key] as never, changedBy: viewer.id });
    }
    if (changed.length) await audit({ action: "settings.update", entity: "settings", summary: `Changed ${changed.join(", ")}`, before: Object.fromEntries(changed.map((k) => [k, before[k]])), after: Object.fromEntries(changed.map((k) => [k, next[k]])) });
    return { changed: changed.length };
  });
}

export async function postAnnouncement(raw: unknown) {
  return runAction(z.object({ title: z.string().trim().min(3, "Add a title").max(120), body: z.string().trim().min(3, "Write the message").max(3000), teamId: uuid.nullable(), email: z.boolean() }), raw, can.admin, async ({ input, viewer, tx, audit, onCommit }) => {
    const [a] = await tx.insert(announcements).values({ title: input.title, body: input.body, teamId: input.teamId, authorId: viewer.id }).returning();
    const people = await tx.select({ id: users.id }).from(users).where(input.teamId ? eq(users.teamId, input.teamId) : inArray(users.role, ["employee", "team_lead", "admin", "super_admin"]));
    await audit({ action: "announcement.post", entity: "announcement", entityId: a.id, summary: `Posted “${input.title}”`, after: input });
    onCommit(() => notify(people.map((p) => p.id).filter((p) => p !== viewer.id), { type: "announcement", title: input.title, body: input.body, href: "/inbox", email: input.email }));
  });
}
