import "server-only";
import { eq, inArray } from "drizzle-orm";
import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { env } from "@/env";

export const pushEnabled = () => !!env().VAPID_PUBLIC_KEY && !!env().VAPID_PRIVATE_KEY;

export async function sendPush(userIds: string[], message: { title: string; body: string; href: string }) {
  const e = env();
  if (!pushEnabled() || userIds.length === 0) return;
  setVapidDetails(e.BETTER_AUTH_URL.startsWith("https") ? e.BETTER_AUTH_URL : "mailto:dev@localhost.test", e.VAPID_PUBLIC_KEY!, e.VAPID_PRIVATE_KEY!);
  const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.userId, userIds));
  await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), { TTL: 3600 });
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
        else console.error("Push failed", code);
      }
    }),
  );
}
