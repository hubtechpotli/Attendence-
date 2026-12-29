import { eq } from "drizzle-orm";
import { db } from "@/db";
import { attendanceDays, dailyReports, files, reportItems, users } from "@/db/schema";
import { can } from "@/domain/roles";
import { getViewer } from "@/server/viewer";

/** Private images. Logos and profile photos are for everyone signed in; the rest follow report permissions. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = await getViewer();
  if (!v) return new Response("Sign in first", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const [f] = await db.select().from(files).where(eq(files.id, id));
  if (!f) return new Response("Not found", { status: 404 });

  let allowed = f.kind === "logo" || f.kind === "avatar" || f.ownerId === v.id || can.admin(v);
  if (!allowed) {
    // An admin may have uploaded a proof for someone, so check who the image is used for, not only who sent it.
    const used = [
      ...(await db.select({ id: users.id, teamId: users.teamId }).from(reportItems).innerJoin(dailyReports, eq(dailyReports.id, reportItems.reportId)).innerJoin(users, eq(users.id, dailyReports.userId)).where(eq(reportItems.proofFileId, id))),
      ...(await db.select({ id: users.id, teamId: users.teamId }).from(attendanceDays).innerJoin(users, eq(users.id, attendanceDays.userId)).where(eq(attendanceDays.selfieFileId, id))),
    ];
    allowed = used.some((u) => can.view(v, u));
  }
  if (!allowed) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=86400", "Content-Security-Policy": "default-src 'none'", "Content-Disposition": "inline" } });
}
