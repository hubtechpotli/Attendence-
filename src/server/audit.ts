import "server-only";
import type { DbLike } from "@/db";
import { auditLogs } from "@/db/schema";

export interface AuditEntry {
  action: string;
  entity: string;
  entityId?: string | null;
  summary: string;
  before?: unknown;
  after?: unknown;
}

export async function writeAudit(tx: DbLike, actor: { id: string; name: string } | null, entry: AuditEntry, ip?: string | null) {
  await tx.insert(auditLogs).values({
    actorId: actor?.id ?? null,
    actorName: actor?.name ?? "System",
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    summary: entry.summary,
    before: entry.before ?? null,
    after: entry.after ?? null,
    ip: ip ?? null,
  });
}
