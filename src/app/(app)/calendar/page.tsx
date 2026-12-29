import { Download } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MonthSwitcher } from "@/components/month-switcher";
import { MonthView } from "@/components/month-view";
import { buttonStyle } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/kit";
import { isAdminRole } from "@/domain/roles";
import { addMonths, istDate, monthOf } from "@/domain/time";
import { createT } from "@/i18n";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Search }) {
  const v = await requireViewer();
  if (isAdminRole(v.role)) redirect("/admin/attendance");
  const t = createT(v.locale);
  const q = await readParams(searchParams, clock());
  return (
    <>
      <PageHeader title={t("cal.title")}><MonthSwitcher month={q.month} max={addMonths(monthOf(istDate(clock())), 2)} /></PageHeader>
      <MonthView userId={v.id} month={q.month} day={q.date("day")} locale={v.locale} />
      <a href={`/api/export/mine?month=${q.month}`} className={buttonStyle({ variant: "outline", className: "mt-3 max-sm:w-full" })}><Download /> {t("cal.download")}</a>
    </>
  );
}
