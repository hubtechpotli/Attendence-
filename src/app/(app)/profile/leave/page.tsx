import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { CancelLeave, LeaveForm } from "@/components/employee/leave-form";
import { Card, CardTitle, EmptyState, HighlightCard, PageHeader, Pill } from "@/components/ui/kit";
import { db } from "@/db";
import { leaveRequests } from "@/db/schema";
import { formatDate, istDate } from "@/domain/time";
import { createT } from "@/i18n";
import { now as clock } from "@/server/clock";
import { balanceFor } from "@/server/services/leave";
import { getSettings } from "@/server/services/settings";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Leave" };
const TONE = { pending: "amber", approved: "green", rejected: "red", cancelled: "grey" } as const;

export default async function LeavePage() {
  const v = await requireViewer();
  const t = createT(v.locale);
  const [bal, rows] = await Promise.all([balanceFor(db, v.id, await getSettings()), db.select().from(leaveRequests).where(eq(leaveRequests.userId, v.id)).orderBy(desc(leaveRequests.createdAt)).limit(50)]);
  return (
    <>
      <PageHeader title={t("leave.title")} back={{ href: "/profile", label: t("profile.title") }} />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <HighlightCard className="flex items-end justify-between gap-4">
            <p className="max-w-[12rem] font-medium">{t("leave.balance")}{bal.compOff > 0 && <span className="block text-sm font-normal text-on-accent-muted">{t("leave.compOff", { n: bal.compOff })}</span>}</p>
            <p className="tnum text-[56px] leading-none font-semibold tracking-tight">{Math.max(0, bal.total)}</p>
          </HighlightCard>
          <Card><CardTitle>{t("leave.ask")}</CardTitle><LeaveForm today={istDate(clock())} /></Card>
        </div>
        <Card>
          <CardTitle>{t("leave.requests")}</CardTitle>
          {!rows.length && <EmptyState title={t("leave.none")}>{t("leave.noneHint")}</EmptyState>}
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="font-medium">{formatDate(r.startDate, { day: "numeric", month: "short" }, v.locale)}{r.endDate !== r.startDate && ` – ${formatDate(r.endDate, { day: "numeric", month: "short" }, v.locale)}`}</p><p className="text-muted">{t(`leave.${r.kind}`)}: {r.reason}</p></div>
                  <Pill tone={TONE[r.status]}>{t(`leave.${r.status}`)}</Pill>
                </div>
                {r.decisionNote && <p className="mt-2 rounded-input bg-surface-2 px-4 py-2.5">{r.decisionNote}</p>}
                {r.status === "pending" && <div className="mt-3"><CancelLeave id={r.id} /></div>}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
