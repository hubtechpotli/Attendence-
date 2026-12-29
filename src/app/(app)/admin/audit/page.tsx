import { and, desc, eq, gte, ilike, lt, notInArray, or } from "drizzle-orm";
import type { Metadata } from "next";
import { Filters, Pager } from "@/components/filters";
import { AuditSearch } from "@/components/admin/audit-search";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { can } from "@/domain/roles";
import { addDays, formatDateTime, istInstant } from "@/domain/time";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Audit log" };
const SIZE = 40;
const show = (v: unknown) => JSON.stringify(v, null, 2);

export default async function AuditPage({ searchParams }: { searchParams: Search }) {
  const v = await requireAdmin();
  const q = await readParams(searchParams, clock());
  const text = q.get("q"), actor = q.get("actor"), entity = q.get("entity"), from = q.date("from"), to = q.date("to");
  const filtered = !!(text || actor || entity || from || to);
  const like = text && `%${text.replace(/[\\%_]/g, "\\$&")}%`;
  // Salary entries stay with people who may see salaries.
  const money = can.salary(v) ? undefined : notInArray(auditLogs.entity, ["salary", "payroll"]);
  const [rows, actors, entities] = await Promise.all([
    db.select().from(auditLogs).where(and(money, like ? or(ilike(auditLogs.summary, like), ilike(auditLogs.actorName, like), ilike(auditLogs.action, like)) : undefined, actor ? eq(auditLogs.actorName, actor) : undefined, entity ? eq(auditLogs.entity, entity) : undefined, from ? gte(auditLogs.createdAt, istInstant(from, "00:00")) : undefined, to ? lt(auditLogs.createdAt, istInstant(addDays(to, 1), "00:00")) : undefined)).orderBy(desc(auditLogs.id)).limit(SIZE + 1).offset((q.page - 1) * SIZE),
    db.selectDistinct({ x: auditLogs.actorName }).from(auditLogs).limit(100),
    db.selectDistinct({ x: auditLogs.entity }).from(auditLogs).limit(50),
  ]);
  const opts = (list: { x: string }[]) => list.map(({ x }) => ({ value: x, label: x[0].toUpperCase() + x.slice(1).replaceAll("_", " ") })).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <>
      <PageHeader title="Audit log" hint="Every change, who made it, and what it was before." />
      <div className="mb-3 space-y-2"><AuditSearch initial={text ?? ""} /><Filters defs={[{ key: "actor", label: "Anyone", options: opts(actors) }, { key: "entity", label: "Everything", options: opts(entities) }, { key: "from", label: "From", type: "date" }, { key: "to", label: "To", type: "date" }]} /></div>
      {!rows.length ? <Card><EmptyState title={filtered ? "No matching entries" : "Nothing logged yet"}>{filtered ? "Try fewer words, or clear a filter." : "Changes to attendance, pay, people and settings will be listed here."}</EmptyState></Card> : (
        <Card>
          <ul className="divide-y divide-line">
            {rows.slice(0, SIZE).map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                <p>{r.summary}</p>
                <p className="text-[13px] text-muted">{r.actorName}, {formatDateTime(r.createdAt)}{r.ip && !r.ip.startsWith("0000:") && `, ${r.ip}`}</p>
                {(r.before != null || r.after != null) && <details className="mt-1"><summary className="flex min-h-11 w-fit cursor-pointer items-center text-[13px] font-medium underline underline-offset-4">What changed</summary><div className="grid gap-2 pb-2 sm:grid-cols-2">{([["Before", r.before], ["After", r.after]] as const).filter(([, x]) => x != null).map(([k, x]) => <div key={k} className="rounded-input bg-surface-2 p-3"><p className="mb-1 text-[13px] text-muted">{k}</p><pre className="overflow-x-auto text-[12px] leading-relaxed whitespace-pre-wrap">{show(x)}</pre></div>)}</div></details>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Pager page={q.page} hasMore={rows.length > SIZE} />
    </>
  );
}
