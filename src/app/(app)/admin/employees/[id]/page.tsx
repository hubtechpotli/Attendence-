import { and, desc, eq, gt } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditDayButtons } from "@/components/admin/edit-day-button";
import { AccountActions, EndSession, LeaveTools, SalaryForm } from "@/components/admin/employee-actions";
import { EmployeeSheet } from "@/components/admin/employee-tools";
import { MonthSwitcher } from "@/components/month-switcher";
import { MonthView } from "@/components/month-view";
import { Avatar, Card, CardTitle, PageHeader, Pill } from "@/components/ui/kit";
import { db } from "@/db";
import { accounts, auditLogs, salaryStructures, sessions, teams, users } from "@/db/schema";
import { formatPaise } from "@/domain/money";
import { can, ROLE_LABEL } from "@/domain/roles";
import { addMonths, formatDate, formatDateTime, istDate, monthEnd, monthOf, monthStart } from "@/domain/time";
import { readParams, type Search } from "@/lib/params";
import { describeDevice, showIp } from "@/lib/ua";
import { now as clock } from "@/server/clock";
import { attendanceGrid } from "@/server/grid";
import { balanceFor } from "@/server/services/leave";
import { getSettings } from "@/server/services/settings";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Employee" };

export default async function EmployeePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Search }) {
  const v = await requireAdmin();
  const { id } = await params;
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) notFound();
  const q = await readParams(searchParams, clock());
  const today = istDate(clock());
  const seeSalary = can.salary(v), manage = can.manageUser(v, u);
  const [settings, teamList, devices, [account], history, salaries, grid] = await Promise.all([
    getSettings(),
    db.select().from(teams).orderBy(teams.sortOrder),
    db.select().from(sessions).where(and(eq(sessions.userId, u.id), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.updatedAt)),
    db.select({ password: accounts.password }).from(accounts).where(eq(accounts.userId, u.id)),
    db.select().from(auditLogs).where(and(eq(auditLogs.entityId, u.id), eq(auditLogs.entity, "user"))).orderBy(desc(auditLogs.id)).limit(8),
    seeSalary ? db.select().from(salaryStructures).where(eq(salaryStructures.userId, u.id)).orderBy(desc(salaryStructures.effectiveFrom)) : [],
    u.tracksAttendance ? attendanceGrid({ start: monthStart(q.month), end: monthEnd(q.month), userIds: [u.id] }) : null,
  ]);
  const balance = u.tracksAttendance ? await balanceFor(db, u.id, settings) : null;
  const team = teamList.find((t) => t.id === u.teamId);
  const current = salaries.find((s) => s.effectiveFrom <= today);
  const facts = [["Role", ROLE_LABEL[u.role]], ["Team", team?.name], ["Email", u.email], ["Phone", u.phone], ["Code", u.employeeCode], ["Joined", u.joiningDate && formatDate(u.joiningDate)], ["Last day", u.lastWorkingDate && formatDate(u.lastWorkingDate)]].filter((f) => f[1]);
  return (
    <>
      <PageHeader back={{ href: "/admin/employees", label: "Employees" }} title={<span className="flex items-center gap-3"><Avatar name={u.name} image={u.image} size={52} /><span className="min-w-0">{u.name}</span></span>} hint={u.designation ?? undefined}>
        {u.banned && <Pill tone="red">Disabled</Pill>}
        {manage && <EmployeeSheet variant="soft" id={u.id} label="Edit details" title={`Edit ${u.name}`} teams={teamList.filter((t) => !t.archivedAt || t.id === u.teamId).map(({ id, name }) => ({ id, name }))} roles={can.super(v) ? ["employee", "team_lead", "admin", "super_admin"] : ["employee", "team_lead"]} salary={false} isSuper={can.super(v)} defaultLeave={settings.leaveAllowance} initial={{ name: u.name, email: u.email, role: u.role, teamId: u.teamId, designation: u.designation ?? "", phone: u.phone ?? "", employeeCode: u.employeeCode ?? "", joiningDate: u.joiningDate ?? today, lastWorkingDate: u.lastWorkingDate, leaveAllowance: u.leaveAllowance, monthlySalary: null, canManageSalary: u.canManageSalary }} />}
      </PageHeader>
      <div className="space-y-3">
        {grid && (
          <>
            <MonthSwitcher month={q.month} max={addMonths(monthOf(today), 1)} />
            <MonthView userId={u.id} month={q.month} day={q.date("day")} locale="en" action={(date) => { const d = grid.rows[0]?.days.find((x) => x.date === date); return d && d.status !== "none" ? <EditDayButtons day={d} reportable={date <= today} /> : null; }} />
          </>
        )}
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <Card><CardTitle>Details</CardTitle><dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">{facts.map(([k, val]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="truncate">{val}</dd></div>)}</dl></Card>
          {balance && <Card><CardTitle action={<span className="tnum text-2xl font-semibold">{balance.total}</span>}>Leave balance</CardTitle><p className="mb-4 text-muted">{balance.regular} from the {settings.leaveCycle} allowance{balance.compOff > 0 && `, ${balance.compOff} earned on days off`}.</p><div className="flex flex-wrap gap-2"><LeaveTools userId={u.id} today={today} /></div></Card>}
          {seeSalary && u.tracksAttendance && (
            <Card>
              <CardTitle action={<span className="tnum text-2xl font-semibold">{current ? formatPaise(current.monthlyPaise) : "Not set"}</span>}>Salary</CardTitle>
              {salaries.length > 1 && <ul className="tnum mb-4 space-y-1 text-muted">{salaries.map((s) => <li key={s.id} className="flex justify-between"><span>From {formatDate(s.effectiveFrom)}</span><span>{formatPaise(s.monthlyPaise)}</span></li>)}</ul>}
              <SalaryForm userId={u.id} today={today} />
            </Card>
          )}
          <Card>
            <CardTitle>Devices</CardTitle>
            {!devices.length && <p className="text-muted">Not signed in anywhere.</p>}
            <ul className="divide-y divide-line">{devices.map((s) => <li key={s.id} className="flex min-h-14 items-center justify-between gap-3 py-2"><div className="min-w-0"><p className="font-medium">{describeDevice(s.userAgent)}</p><p className="text-[13px] text-muted">Since {formatDateTime(s.createdAt)}{showIp(s.ipAddress)}</p></div>{manage && <EndSession userId={u.id} sessionId={s.id} />}</li>)}</ul>
          </Card>
          {manage && <Card><CardTitle>Account</CardTitle><AccountActions userId={u.id} name={u.name.split(" ")[0]} banned={u.banned} hasPassword={!!account?.password} today={today} self={u.id === v.id} /></Card>}
          {history.length > 0 && <Card><CardTitle>Recent changes</CardTitle><ul className="space-y-3">{history.map((h) => <li key={h.id}><p>{h.summary}</p><p className="text-[13px] text-muted">{h.actorName}, {formatDateTime(h.createdAt)}</p></li>)}</ul></Card>}
        </div>
      </div>
    </>
  );
}
