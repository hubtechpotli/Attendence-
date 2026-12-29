"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { salaryStructures, sessions, teams, twoFactors, users } from "@/db/schema";
import { rupeesToPaise, formatPaise } from "@/domain/money";
import { can, isAdminRole } from "@/domain/roles";
import { formatDate, isValidDate, istDate } from "@/domain/time";
import { dateStr, employeeSchema, id } from "@/lib/validation";
import type { Tx } from "@/db";
import { runAction } from "@/server/action";
import { now as clock } from "@/server/clock";
import { UserError } from "@/server/errors";
import type { Viewer } from "@/server/viewer";
import { createEmployee, createInvite, revokeAllSessions, sendInvite } from "@/server/services/employees";

async function target(tx: Tx, viewer: Viewer, userId: string) {
  const [u] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  if (!u) throw new UserError("That person no longer exists.");
  if (!can.manageUser(viewer, u)) throw new UserError("Only the super admin can manage admin accounts.");
  return u;
}

export async function addEmployee(raw: unknown) {
  return runAction(employeeSchema, raw, can.admin, async ({ input, viewer, tx, audit, onCommit }) => {
    if (isAdminRole(input.role) && !can.super(viewer)) throw new UserError("Only the super admin can add admins.");
    if (input.monthlySalary && !can.salary(viewer)) throw new UserError("You do not have access to salaries. Leave that field empty.");
    const user = await createEmployee(tx, { ...input, monthlyPaise: input.monthlySalary ? rupeesToPaise(input.monthlySalary) : null }, viewer.id);
    if (input.canManageSalary && can.super(viewer)) await tx.update(users).set({ canManageSalary: true }).where(eq(users.id, user.id));
    const url = await createInvite(tx, user.id);
    await audit({ action: "employee.add", entity: "user", entityId: user.id, summary: `Added ${user.name} (${user.email}) as ${input.role.replace("_", " ")}`, after: { ...input, monthlySalary: undefined } });
    onCommit(() => sendInvite(user, url));
    return { id: user.id };
  });
}

export async function importEmployees(raw: unknown) {
  const row = z.object({ name: z.string(), email: z.string(), team: z.string().default(""), designation: z.string().default(""), phone: z.string().default(""), joining_date: z.string().default(""), salary: z.string().default("") });
  return runAction(z.object({ rows: z.array(row).min(1, "The file has no rows").max(200, "Import at most 200 people at a time") }), raw, can.admin, async ({ input, viewer, tx, audit, onCommit }) => {
    const teamRows = await tx.select().from(teams);
    for (const [i, r] of input.rows.entries()) {
      const at = `Row ${i + 2}`;
      const team = r.team.trim() ? teamRows.find((t) => t.name.toLowerCase() === r.team.trim().toLowerCase()) : null;
      if (r.team.trim() && !team) throw new UserError(`${at}: there is no team called “${r.team}”.`);
      const joiningDate = r.joining_date.trim() || istDate(clock());
      if (!isValidDate(joiningDate)) throw new UserError(`${at}: write the joining date as YYYY-MM-DD.`);
      const salary = r.salary.trim() ? Number(r.salary.replace(/[₹,\s]/g, "")) : null;
      if (salary !== null && !can.salary(viewer)) throw new UserError("You do not have access to salaries. Remove the salary column.");
      const parsed = employeeSchema.safeParse({ name: r.name, email: r.email, role: "employee", teamId: team?.id ?? null, designation: r.designation, phone: r.phone, employeeCode: null, joiningDate, leaveAllowance: null, monthlySalary: salary });
      if (!parsed.success) throw new UserError(`${at}: ${parsed.error.issues[0].message}.`);
      const user = await createEmployee(tx, { ...parsed.data, monthlyPaise: salary ? rupeesToPaise(salary) : null }, viewer.id);
      const url = await createInvite(tx, user.id);
      onCommit(() => sendInvite(user, url));
    }
    await audit({ action: "employee.import", entity: "user", summary: `Imported ${input.rows.length} people`, after: input.rows.map((r) => r.email) });
    return { count: input.rows.length };
  });
}

export async function updateEmployee(raw: unknown) {
  return runAction(employeeSchema.omit({ monthlySalary: true }).extend({ id }), raw, can.admin, async ({ input, viewer, tx, audit }) => {
    const before = await target(tx, viewer, input.id);
    const roleChanged = before.role !== input.role;
    if (roleChanged && (isAdminRole(input.role) || isAdminRole(before.role)) && !can.super(viewer)) throw new UserError("Only the super admin can change admin roles.");
    if (roleChanged && before.id === viewer.id) throw new UserError("You cannot change your own role.");
    if (input.email !== before.email) {
      const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.email, input.email));
      if (taken) throw new UserError(`${input.email} already belongs to someone else.`);
    }
    if (input.lastWorkingDate && input.lastWorkingDate < input.joiningDate) throw new UserError("The last working day must be after the joining date.");
    const { id: userId, canManageSalary, ...v } = input;
    await tx
      .update(users)
      .set({
        ...v,
        canManageSalary: can.super(viewer) ? canManageSalary && input.role === "admin" : before.canManageSalary,
        ...(roleChanged ? { twoFactorEnabled: isAdminRole(input.role), tracksAttendance: !isAdminRole(input.role) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));
    if (roleChanged) {
      // A new level of access starts with a fresh sign-in, and for admins that means two steps.
      if (!isAdminRole(input.role)) await tx.delete(twoFactors).where(eq(twoFactors.userId, userId));
      await revokeAllSessions(tx, userId);
    }
    const pick = (o: Record<string, unknown>) => Object.fromEntries(Object.keys(v).map((k) => [k, o[k]]));
    await audit({ action: "employee.update", entity: "user", entityId: userId, summary: `Updated ${input.name}${roleChanged ? `, now ${input.role.replace("_", " ")}` : ""}`, before: pick(before), after: v });
  });
}

export async function setSalary(raw: unknown) {
  return runAction(z.object({ userId: id, amount: z.number().positive("Enter the monthly salary").max(1e8), effectiveFrom: dateStr }), raw, can.salary, async ({ input, viewer, tx, audit }) => {
    const u = await target(tx, viewer, input.userId);
    const monthlyPaise = rupeesToPaise(input.amount);
    await tx.insert(salaryStructures).values({ userId: u.id, monthlyPaise, effectiveFrom: input.effectiveFrom, createdBy: viewer.id }).onConflictDoUpdate({ target: [salaryStructures.userId, salaryStructures.effectiveFrom], set: { monthlyPaise, createdBy: viewer.id } });
    await audit({ action: "salary.set", entity: "salary", entityId: u.id, summary: `Set ${u.name}'s salary to ${formatPaise(monthlyPaise)} from ${formatDate(input.effectiveFrom)}`, after: input });
  });
}

export async function setAccountEnabled(raw: unknown) {
  return runAction(z.object({ userId: id, enabled: z.boolean(), lastWorkingDate: dateStr.nullable().default(null) }), raw, can.admin, async ({ input, viewer, tx, audit }) => {
    const u = await target(tx, viewer, input.userId);
    if (u.id === viewer.id) throw new UserError("You cannot disable your own account.");
    if (input.enabled) await tx.update(users).set({ banned: false, banReason: null, lastWorkingDate: null }).where(eq(users.id, u.id));
    else {
      await tx.update(users).set({ banned: true, banReason: `Disabled by ${viewer.name}`, lastWorkingDate: input.lastWorkingDate ?? u.lastWorkingDate ?? istDate(clock()) }).where(eq(users.id, u.id));
      await revokeAllSessions(tx, u.id);
    }
    await audit({ action: input.enabled ? "employee.enable" : "employee.disable", entity: "user", entityId: u.id, summary: `${input.enabled ? "Re-enabled" : "Disabled"} ${u.name}`, before: { banned: u.banned }, after: { banned: !input.enabled, lastWorkingDate: input.lastWorkingDate } });
  });
}

export async function kickUser(raw: unknown) {
  return runAction(z.object({ userId: id }), raw, can.admin, async ({ input, viewer, tx, audit }) => {
    const u = await target(tx, viewer, input.userId);
    const n = await revokeAllSessions(tx, u.id);
    await audit({ action: "employee.kick", entity: "user", entityId: u.id, summary: `Signed ${u.name} out of ${n} ${n === 1 ? "device" : "devices"}` });
    return { count: n };
  });
}

export async function endUserSession(raw: unknown) {
  return runAction(z.object({ userId: id, sessionId: id }), raw, can.admin, async ({ input, viewer, tx, audit }) => {
    const u = await target(tx, viewer, input.userId);
    await tx.delete(sessions).where(and(eq(sessions.id, input.sessionId), eq(sessions.userId, u.id)));
    await audit({ action: "employee.end_session", entity: "user", entityId: u.id, summary: `Signed ${u.name} out of one device` });
  });
}

/** Sends a set-password link. With `force`, also signs them out everywhere now. */
export async function sendPasswordLink(raw: unknown) {
  return runAction(z.object({ userId: id, force: z.boolean() }), raw, can.admin, async ({ input, viewer, tx, audit, onCommit }) => {
    const u = await target(tx, viewer, input.userId);
    if (u.banned) throw new UserError("Enable the account first.");
    const url = await createInvite(tx, u.id);
    if (input.force) await revokeAllSessions(tx, u.id);
    await audit({ action: input.force ? "employee.force_reset" : "employee.invite", entity: "user", entityId: u.id, summary: input.force ? `Forced a password reset for ${u.name}` : `Sent ${u.name} a new invite` });
    onCommit(() => sendInvite(u, url));
  });
}
