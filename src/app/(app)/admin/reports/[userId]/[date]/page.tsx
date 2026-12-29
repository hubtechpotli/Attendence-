import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportEditor } from "@/components/report-editor";
import { Card, PageHeader } from "@/components/ui/kit";
import { db } from "@/db";
import { users } from "@/db/schema";
import { formatDate, istDate, isValidDate } from "@/domain/time";
import { now as clock } from "@/server/clock";
import { getReport, reportOptions } from "@/server/services/reports";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Edit report" };

export default async function EditReportPage({ params }: { params: Promise<{ userId: string; date: string }> }) {
  await requireAdmin();
  const { userId, date } = await params;
  if (!isValidDate(date) || date > istDate(clock())) notFound();
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) notFound();
  const report = await getReport(db, user.id, date);
  const options = await reportOptions(db, user, { brands: report?.items.flatMap((i) => i.brandId ?? []) ?? [], activities: report?.items.map((i) => i.activityTypeId) ?? [] });
  return (
    <>
      <PageHeader title={`${user.name}'s report`} hint={`${formatDate(date, { weekday: "long", day: "numeric", month: "long" })}. Changes are recorded in the audit log.`} back={{ href: "/admin/reports", label: "Reports" }} />
      {options.activities.length ? <ReportEditor date={date} options={options} forUser={user.id} initial={{ status: report?.status ?? null, notes: report?.notes ?? "", items: report?.items ?? [] }} /> : <Card>{user.name} has no team activities to report on. Pick a team for them in Employees first.</Card>}
    </>
  );
}
