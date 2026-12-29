"use server";
import { and, eq, isNull, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { files, notifications, pushSubscriptions, sessions, twoFactors, users } from "@/db/schema";
import { id } from "@/lib/validation";
import { runAction } from "@/server/action";
import { UserError } from "@/server/errors";

const anyone = () => true;

export async function savePreferences(raw: unknown) {
  return runAction(z.object({ theme: z.enum(["light", "dark", "system"]), locale: z.enum(["en", "hi"]), notifyEmail: z.boolean(), notifyPush: z.boolean(), phone: z.string().trim().max(20).nullable() }).partial(), raw, anyone, async ({ input, viewer, tx }) => {
    await tx.update(users).set({ ...input, updatedAt: new Date() }).where(eq(users.id, viewer.id));
    const jar = await cookies();
    const opts = { path: "/", maxAge: 31_536_000, sameSite: "lax" as const };
    if (input.theme) jar.set("theme", input.theme, opts);
    if (input.locale) jar.set("locale", input.locale, opts);
  });
}

export async function endMySession(raw: unknown) {
  return runAction(z.object({ sessionId: id.or(z.literal("others")) }), raw, anyone, async ({ input, viewer, tx, audit }) => {
    if (input.sessionId === viewer.sessionId) throw new UserError("Use Sign out to leave this device.");
    await tx.delete(sessions).where(and(eq(sessions.userId, viewer.id), input.sessionId === "others" ? ne(sessions.id, viewer.sessionId) : eq(sessions.id, input.sessionId)));
    await audit({ action: "account.end_session", entity: "user", entityId: viewer.id, summary: `${viewer.name} signed out ${input.sessionId === "others" ? "all other devices" : "a device"}` });
  });
}

export async function removeAuthenticator() {
  return runAction(z.undefined(), undefined, anyone, async ({ viewer, tx, audit }) => {
    // Email codes stay on: this removes the app, not the second step.
    await tx.delete(twoFactors).where(eq(twoFactors.userId, viewer.id));
    await audit({ action: "account.remove_authenticator", entity: "user", entityId: viewer.id, summary: `${viewer.name} removed their authenticator app` });
  });
}

export async function markInboxRead() {
  return runAction(z.undefined(), undefined, anyone, async ({ viewer, tx }) => {
    await tx.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, viewer.id), isNull(notifications.readAt)));
  });
}

export async function savePushSubscription(raw: unknown) {
  return runAction(z.object({ endpoint: z.url({ protocol: /^https$/ }).max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }), raw, anyone, async ({ input, viewer, tx }) => {
    const v = { userId: viewer.id, p256dh: input.keys.p256dh, auth: input.keys.auth };
    await tx.insert(pushSubscriptions).values({ endpoint: input.endpoint, ...v }).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: v });
    await tx.update(users).set({ notifyPush: true }).where(eq(users.id, viewer.id));
  });
}

const MAGIC: [string, (b: Buffer) => boolean][] = [
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["image/png", (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ["image/webp", (b) => b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP"],
];

/** Images only, checked by content rather than by the name or type the browser claims. */
export async function uploadImage(form: FormData) {
  return runAction(z.object({ file: z.instanceof(File), kind: z.enum(["proof", "selfie", "logo", "avatar"]) }), { file: form.get("file"), kind: form.get("kind") }, (v) => form.get("kind") !== "logo" || v.role === "admin" || v.role === "super_admin", async ({ input, viewer, tx }) => {
    if (input.file.size > 3_000_000) throw new UserError("That image is over 3 MB. Pick a smaller one.");
    const data = Buffer.from(await input.file.arrayBuffer());
    const mime = MAGIC.find(([, test]) => test(data))?.[0];
    if (!mime) throw new UserError("Use a JPG, PNG or WebP image.");
    const [f] = await tx.insert(files).values({ ownerId: viewer.id, kind: input.kind, mime, size: data.length, data }).returning({ id: files.id });
    if (input.kind === "avatar") await tx.update(users).set({ image: `/api/files/${f.id}` }).where(eq(users.id, viewer.id));
    return { id: f.id };
  });
}
