import type { Metadata } from "next";
import { AttendanceTrend } from "@/components/admin/charts";
import { LiveDashboard } from "@/components/admin/live-dashboard";
import { Card, CardTitle, PageHeader } from "@/components/ui/kit";
import { formatDate } from "@/domain/time";
import { attendanceTrend, liveToday } from "@/server/services/stats";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  await requireAdmin();
  const [live, trend, q] = await Promise.all([liveToday(), attendanceTrend(30), searchParams]);
  const rated = trend.filter((t) => t.rate !== null);
  const average = rated.length ? Math.round(rated.reduce((n, t) => n + t.rate!, 0) / rated.length) : null;
  return (
    <>
      <PageHeader title="Dashboard" hint={formatDate(live.date, { weekday: "long", day: "numeric", month: "long" })} />
      {q.denied && <p role="alert" className="mb-3 rounded-input bg-red-soft px-4 py-3 text-red-text">You do not have access to payroll. Ask the super admin to turn it on for you.</p>}
      <LiveDashboard initial={live} admin />
      <Card className="mt-3">
        <CardTitle action={average !== null && <span className="tnum text-muted">{average}% average</span>}>Attendance, last 30 days</CardTitle>
        <AttendanceTrend data={trend.filter((t) => t.onTime + t.late + t.absent > 0)} />
      </Card>
    </>
  );
}
