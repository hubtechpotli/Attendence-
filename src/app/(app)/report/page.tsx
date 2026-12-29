import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ReportCountdown } from "@/components/employee/today-card";
import { ReportEditor } from "@/components/report-editor";
import { Comments, ReportItems } from "@/components/report-view";
import { buttonStyle } from "@/components/ui/button";
import { Card, CardTitle, EmptyState, PageHeader } from "@/components/ui/kit";
import { db } from "@/db";
import { attendanceDays } from "@/db/schema";
import { worked } from "@/domain/attendance";
import { reportLock } from "@/domain/report";
import { isAdminRole } from "@/domain/roles";
import { formatDate, formatHM, istDate } from "@/domain/time";
import { createT } from "@/i18n";
import { now as clock } from "@/server/clock";
import { getReport, previousItems, reportOptions } from "@/server/services/reports";
import { getSettings } from "@/server/services/settings";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Daily report" };

export default async function ReportPage() {
  const v = await requireViewer();
  if (isAdminRole(v.role)) redirect("/admin/reports");
  const t = createT(v.locale);
  const now = clock();
  const date = istDate(now);
  const [s, [day], report] = await Promise.all([getSettings(), db.select().from(attendanceDays).where(and(eq(attendanceDays.userId, v.id), eq(attendanceDays.date, date))), getReport(db, v.id, date)]);
  const lock = reportLock({ date, now, hasWorked: !!day && worked(day.status), settings: s });
  const time = formatHM(s.reportCutoff);
  const header = <PageHeader title={t("report.title")} hint={<>{formatDate(date, { weekday: "long", day: "numeric", month: "long" }, v.locale)}. {lock === "open" && <ReportCountdown serverNow={now.toISOString()} cutoff={s.reportCutoff} />}</>} />;

  if (lock === "not_checked_in" && !report)
    return <>{header}<Card><EmptyState title={t("report.needIn")} action={<Link href="/home" className={buttonStyle()}>{t("home.clockIn")}</Link>}>{t("report.needInHint")}</EmptyState></Card></>;
  if (lock !== "open")
    return (
      <>
        {header}
        <Card>
          {report?.status === "submitted" ? <><p className="mb-5 rounded-input bg-surface-2 px-4 py-3">{t("report.locked", { time })}</p><ReportItems items={report.items} notes={report.notes} noBrand={t("report.noBrand")} /></> : <EmptyState title={t("home.reportLocked", { time })}>{t("report.lockedEmpty", { time })}</EmptyState>}
        </Card>
        {!!report?.comments.length && <Card className="mt-3"><CardTitle>{t("report.comments")}</CardTitle><Comments list={report.comments} /></Card>}
      </>
    );
  const [options, previous] = await Promise.all([
    reportOptions(db, v, { brands: report?.items.flatMap((i) => (i.brandId ? [i.brandId] : [])) ?? [], activities: report?.items.map((i) => i.activityTypeId) ?? [] }),
    previousItems(db, v.id, date),
  ]);
  const usable = previous.filter((p) => options.activities.some((a) => a.id === p.activityTypeId) && (!p.brandId || options.brands.some((b) => b.id === p.brandId)));
  return (
    <>
      {header}
      <ReportEditor date={date} options={options} previous={usable} initial={{ status: report?.status ?? null, notes: report?.notes ?? "", items: report?.items.map((i) => ({ brandId: i.brandId, activityTypeId: i.activityTypeId, quantity: i.quantity, note: i.note, proofUrl: i.proofUrl, proofFileId: i.proofFileId })) ?? [] }} />
      {!!report?.comments.length && <Card className="mt-3"><CardTitle>{t("report.comments")}</CardTitle><Comments list={report.comments} /></Card>}
    </>
  );
}
