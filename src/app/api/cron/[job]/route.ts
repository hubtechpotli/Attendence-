import { timingSafeEqual } from "node:crypto";
import { isValidDate, isValidMonth } from "@/domain/time";
import { istDate, monthOf } from "@/domain/time";
import { env } from "@/env";
import { now } from "@/server/clock";
import { isJob, runJob, tick } from "@/server/services/cron";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorised(req: Request) {
  const given = Buffer.from(req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "");
  const want = Buffer.from(env().CRON_SECRET);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** POST /api/cron/tick runs whatever is due. POST /api/cron/<job>?key= runs one job. */
export async function POST(req: Request, { params }: { params: Promise<{ job: string }> }) {
  if (!authorised(req)) return Response.json({ error: "Not authorised" }, { status: 401 });
  const { job } = await params;
  if (job === "tick") {
    const results = await tick();
    return Response.json({ results }, { status: results.some((r) => r.status === "failed") ? 500 : 200 });
  }
  if (!isJob(job)) return Response.json({ error: "Unknown job" }, { status: 404 });
  const monthly = job === "leave_credit" || job === "monthly_summary";
  const key = new URL(req.url).searchParams.get("key") ?? (monthly ? monthOf(istDate(now())) : istDate(now()));
  if (monthly ? !isValidMonth(key) : !isValidDate(key)) return Response.json({ error: "Bad key" }, { status: 400 });
  return Response.json(await runJob(job, key));
}
