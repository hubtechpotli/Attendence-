import { and, desc, eq } from "drizzle-orm";
import { Download } from "lucide-react";
import type { Metadata } from "next";
import { buttonStyle } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/kit";
import { db } from "@/db";
import { payrollRuns, payslips } from "@/db/schema";
import { formatPaise } from "@/domain/money";
import { formatDate, formatMonth } from "@/domain/time";
import { createT } from "@/i18n";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Payslips" };

export default async function PayslipsPage() {
  const v = await requireViewer();
  const t = createT(v.locale);
  // A reopened month is being corrected, so its old payslips are hidden until it is final again.
  const rows = await db.select({ id: payslips.id, month: payslips.month, net: payslips.netPaise, paidOn: payslips.paidOn }).from(payslips).innerJoin(payrollRuns, eq(payrollRuns.id, payslips.runId)).where(and(eq(payslips.userId, v.id), eq(payrollRuns.status, "finalised"))).orderBy(desc(payslips.month));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("pay.title")} back={{ href: "/profile", label: t("profile.title") }} />
      {!rows.length && <Card><EmptyState title={t("pay.none")}>{t("pay.noneHint")}</EmptyState></Card>}
      <ul className="space-y-3">
        {rows.map((p) => (
          <li key={p.id}>
            <Card className="flex flex-wrap items-center justify-between gap-4">
              <div><p className="text-muted">{formatMonth(p.month, v.locale)}</p><p className="tnum text-[28px] leading-tight font-semibold tracking-tight">{formatPaise(p.net)}</p><p className="text-[13px] text-muted">{p.paidOn ? t("pay.paid", { date: formatDate(p.paidOn, undefined, v.locale) }) : t("pay.unpaid")}</p></div>
              <a href={`/api/payslips/${p.id}`} className={buttonStyle({ variant: "soft" })}><Download /> {t("pay.download")}</a>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
