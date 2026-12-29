import { and, asc, eq, ilike, isNotNull, or } from "drizzle-orm";
import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmployeeSheet, ImportEmployees } from "@/components/admin/employee-tools";
import { Filters, UrlTabs } from "@/components/filters";
import { Avatar, Card, EmptyState, PageHeader, Pill } from "@/components/ui/kit";
import { db } from "@/db";
import { accounts, teams, users } from "@/db/schema";
import { can, ROLE_LABEL } from "@/domain/roles";
import { istDate } from "@/domain/time";
import { readParams, type Search } from "@/lib/params";
import { now as clock } from "@/server/clock";
import { getSettings } from "@/server/services/settings";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Employees" };

export default async function EmployeesPage({ searchParams }: { searchParams: Search }) {
  const v = await requireAdmin();
  const q = await readParams(searchParams, clock());
  const off = q.get("show") === "disabled", team = q.uuid("team"), text = q.get("q");
  const [people, teamList, settings, ready] = await Promise.all([
    db.select({ id: users.id, name: users.name, email: users.email, image: users.image, role: users.role, designation: users.designation, team: teams.name }).from(users).leftJoin(teams, eq(teams.id, users.teamId))
      .where(and(eq(users.banned, off), team ? eq(users.teamId, team) : undefined, text ? or(ilike(users.name, `%${text}%`), ilike(users.email, `%${text}%`)) : undefined)).orderBy(asc(users.name)),
    db.select().from(teams).orderBy(asc(teams.sortOrder)),
    getSettings(),
    db.select({ id: accounts.userId }).from(accounts).where(isNotNull(accounts.password)),
  ]);
  const live = teamList.filter((t) => !t.archivedAt).map(({ id, name }) => ({ id, name }));
  const set = new Set(ready.map((r) => r.id));
  return (
    <>
      <PageHeader title="Employees" hint={`${people.length} ${off ? "disabled" : "active"}`}>
        <ImportEmployees />
        <EmployeeSheet label="Add" title="Add a person" teams={live} roles={can.super(v) ? ["employee", "team_lead", "admin", "super_admin"] : ["employee", "team_lead"]} salary={can.salary(v)} isSuper={can.super(v)} defaultLeave={settings.leaveAllowance} initial={{ name: "", email: "", role: "employee", teamId: null, designation: "", phone: "", employeeCode: "", joiningDate: istDate(clock()), leaveAllowance: null, monthlySalary: null, canManageSalary: false }} />
      </PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <UrlTabs label="Account state" param="show" value={off ? "disabled" : "active"} tabs={[{ value: "active", label: "Active" }, { value: "disabled", label: "Disabled" }]} />
        <Filters defs={[{ key: "team", label: "All teams", options: live.map((t) => ({ value: t.id, label: t.name })) }]} />
      </div>
      {!people.length ? <Card><EmptyState title={off ? "No disabled accounts" : "Nobody here yet"}>{off ? "People who leave stay here with their full history." : "Add someone, or clear the filter above."}</EmptyState></Card> : (
        <Card className="p-2 sm:p-3">
          <ul className="grid gap-x-4 md:grid-cols-2">
            {people.map((p) => (
              <li key={p.id}>
                <Link href={`/admin/employees/${p.id}`} className="press flex min-h-18 items-center gap-3 rounded-[20px] px-3 py-3 hover:bg-surface-2">
                  <Avatar name={p.name} image={p.image} size={44} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="block truncate text-[13px] text-muted">{[p.designation ?? ROLE_LABEL[p.role], p.team].filter(Boolean).join(", ")}</span></span>
                  {!off && !set.has(p.id) ? <Pill tone="amber">Invited</Pill> : p.role !== "employee" && <Pill>{ROLE_LABEL[p.role]}</Pill>}
                  <ChevronRight className="size-5 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
