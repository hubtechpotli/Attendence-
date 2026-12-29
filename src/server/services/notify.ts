import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { notifications, users } from "@/db/schema";
import { env } from "@/env";
import { sendEmail } from "../email";
import { sendPush } from "../push";

export type NoticeType = "announcement" | "approval" | "rejection" | "reminder" | "payslip" | "comment" | "request" | "attendance";

/** Inbox entry always; push and email follow each person's settings. Call after the transaction commits. */
export async function notify(userIds: string[], n: { type: NoticeType; title: string; body: string; href: string; email?: boolean; cta?: string }) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return;
  const people = await db.select({ id: users.id, name: users.name, email: users.email, banned: users.banned, notifyEmail: users.notifyEmail, notifyPush: users.notifyPush }).from(users).where(inArray(users.id, ids));
  const active = people.filter((p) => !p.banned);
  if (!active.length) return;
  await db.insert(notifications).values(active.map((p) => ({ userId: p.id, type: n.type, title: n.title, body: n.body, href: n.href })));
  await sendPush(active.filter((p) => p.notifyPush).map((p) => p.id), n).catch((e) => console.error("Push failed", e)); // never blocks the email
  if (n.email) {
    for (const p of active.filter((x) => x.notifyEmail)) {
      await sendEmail({ to: p.email, template: "notice", props: { name: p.name.split(" ")[0], title: n.title, body: n.body, url: `${env().BETTER_AUTH_URL}${n.href}`, cta: n.cta ?? "Open DayRoll" } }).catch((e) => console.error("Notice email failed", e));
    }
  }
}

export async function adminIds() {
  return (await db.select({ id: users.id }).from(users).where(inArray(users.role, ["admin", "super_admin"]))).map((u) => u.id);
}
