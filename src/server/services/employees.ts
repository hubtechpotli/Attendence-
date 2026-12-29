import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { salaryStructures, sessions, users, verifications } from "@/db/schema";
import { isAdminRole, type Role } from "@/domain/roles";
import { istDate, monthOf } from "@/domain/time";
import { env } from "@/env";
import { now as clock } from "../clock";
import { sendEmail } from "../email";
import { UserError } from "../errors";
import { creditLeave } from "./leave";
import { readSettings } from "./settings";

export interface NewEmployee {
  name: string;
  email: string;
  role: Role;
  teamId: string | null;
  designation: string | null;
  phone: string | null;
  employeeCode: string | null;
  joiningDate: string;
  leaveAllowance: number | null;
  monthlyPaise: number | null;
}

export async function createEmployee(tx: Tx, input: NewEmployee, actorId: string) {
  const email = input.email.trim().toLowerCase();
  const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (taken) throw new UserError(`${email} already has an account.`);
  const id = randomUUID();
  const [user] = await tx
    .insert(users)
    .values({
      id, email, name: input.name.trim(), role: input.role, teamId: input.teamId, designation: input.designation, phone: input.phone, employeeCode: input.employeeCode,
      joiningDate: input.joiningDate, leaveAllowance: input.leaveAllowance, tracksAttendance: !isAdminRole(input.role), twoFactorEnabled: isAdminRole(input.role), invitedAt: new Date(),
    })
    .returning();
  if (input.monthlyPaise) await tx.insert(salaryStructures).values({ userId: id, monthlyPaise: input.monthlyPaise, effectiveFrom: input.joiningDate, createdBy: actorId });
  const month = monthOf(istDate(clock()));
  if (user.tracksAttendance) await creditLeave(tx, user, monthOf(input.joiningDate) > month ? monthOf(input.joiningDate) : month, await readSettings(tx));
  return user;
}

/** Reuses the password reset token, with a week to act on it. Only the newest link works. */
export async function createInvite(tx: Tx, userId: string) {
  const token = randomBytes(24).toString("base64url");
  await tx.delete(verifications).where(and(like(verifications.identifier, "reset-password:%"), eq(verifications.value, userId)));
  await tx.insert(verifications).values({ id: randomUUID(), identifier: `reset-password:${token}`, value: userId, expiresAt: new Date(Date.now() + 7 * 86_400_000) });
  await tx.update(users).set({ invitedAt: new Date() }).where(eq(users.id, userId));
  return `${env().BETTER_AUTH_URL}/reset?token=${token}&welcome=1`;
}

export async function sendInvite(user: { email: string; name: string }, url: string) {
  const s = await readSettings(db);
  await sendEmail({ to: user.email, template: "invite", props: { name: user.name.split(" ")[0], company: s.companyName, url } });
}

export async function revokeAllSessions(tx: Tx, userId: string) {
  const rows = await tx.delete(sessions).where(eq(sessions.userId, userId)).returning({ id: sessions.id });
  // A trusted browser must not skip the code after being kicked.
  await tx.delete(verifications).where(and(like(verifications.identifier, "trust-device-%"), eq(verifications.value, userId)));
  return rows.length;
}
