import "server-only";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import type { z } from "zod";
import { db, type Tx } from "@/db";
import { type AuditEntry, writeAudit } from "./audit";
import { UserError } from "./errors";
import { clientIp } from "./request";
import { getViewer, type Viewer } from "./viewer";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string; code?: "auth" | "denied" | "invalid" };

export interface ActionContext<I> {
  input: I;
  viewer: Viewer;
  tx: Tx;
  ip: string;
  userAgent: string;
  audit: (entry: AuditEntry) => Promise<void>;
  /** Runs once the transaction has committed and the response is on its way: emails and push. */
  onCommit: (fn: () => Promise<unknown>) => void;
}

/** Every mutation goes through here: sign-in, permission, validation, one transaction, audit, error handling. */
export async function runAction<S extends z.ZodType, T = undefined>(
  schema: S,
  raw: unknown,
  allow: (v: Viewer) => boolean,
  fn: (ctx: ActionContext<z.output<S>>) => Promise<T>,
): Promise<ActionResult<T>> {
  const requestId = randomUUID().slice(0, 8);
  try {
    const viewer = await getViewer();
    if (!viewer) return { ok: false, code: "auth", error: "You have been signed out. Sign in again to continue." };
    if (!allow(viewer)) return { ok: false, code: "denied", error: "You do not have permission to do that." };
    const parsed = schema.safeParse(raw);
    if (!parsed.success) return { ok: false, code: "invalid", error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
    const h = await headers();
    const ip = clientIp(h);
    const jobs: (() => Promise<unknown>)[] = [];
    const data = await db.transaction((tx) =>
      fn({
        input: parsed.data,
        viewer,
        tx,
        ip,
        userAgent: h.get("user-agent") ?? "",
        audit: (entry) => writeAudit(tx, viewer, entry, ip),
        onCommit: (job) => jobs.push(job),
      }),
    );
    if (jobs.length) {
      after(async () => {
        for (const job of jobs) await job().catch((e) => console.error(`[${requestId}] follow-up failed`, e));
      });
    }
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error(`[${requestId}] action failed`, e);
    return { ok: false, error: `Something went wrong and nothing was saved. Try again. (Ref ${requestId})` };
  }
}
