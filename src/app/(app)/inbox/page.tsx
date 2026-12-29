import { desc, eq } from "drizzle-orm";
import { Bell, CalendarCheck, CircleCheck, CircleX, FileText, Megaphone, MessageSquareText, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarkRead } from "@/components/employee/mark-read";
import { Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/kit";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { formatDateTime } from "@/domain/time";
import { createT } from "@/i18n";
import { cn } from "@/lib/cn";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Inbox" };
const ICON = { announcement: Megaphone, approval: CircleCheck, rejection: CircleX, reminder: Bell, payslip: Wallet, comment: MessageSquareText, request: FileText, attendance: CalendarCheck } as const;

export default async function InboxPage() {
  const v = await requireViewer();
  const t = createT(v.locale);
  const rows = await db.select().from(notifications).where(eq(notifications.userId, v.id)).orderBy(desc(notifications.createdAt)).limit(80);
  const groups = [{ label: t("inbox.new"), rows: rows.filter((r) => !r.readAt) }, { label: t("inbox.earlier"), rows: rows.filter((r) => r.readAt) }].filter((g) => g.rows.length);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("inbox.title")} />
      {!rows.length && <Card><EmptyState title={t("inbox.empty")}>{t("inbox.emptyHint")}</EmptyState></Card>}
      <div className="space-y-3">
        {groups.map((g) => (
          <Card key={g.label} className="px-2 sm:px-3">
            <CardTitle className="mb-1 px-3">{g.label}</CardTitle>
            <ul>
              {g.rows.map((n) => {
                const Icon = ICON[n.type as keyof typeof ICON] ?? Bell;
                const body = (
                  <>
                    <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", n.readAt ? "bg-surface-2 text-muted" : "bg-primary text-on-primary")}><Icon className="size-5" strokeWidth={1.9} /></span>
                    <span className="min-w-0 flex-1"><span className="block leading-snug font-medium">{n.title}</span>{n.body && <span className="mt-0.5 block whitespace-pre-line text-muted first-letter:uppercase">{n.body}</span>}<span className="mt-1 block text-[13px] text-muted">{formatDateTime(n.createdAt, v.locale)}</span></span>
                  </>
                );
                const cls = "flex gap-3 rounded-[20px] p-3";
                return <li key={n.id}>{n.href && n.href !== "/inbox" ? <Link href={n.href} className={cn(cls, "press hover:bg-surface-2")}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
              })}
            </ul>
          </Card>
        ))}
      </div>
      {rows.some((r) => !r.readAt) && <MarkRead />}
    </div>
  );
}
