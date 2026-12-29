import { and, count, eq, isNull, ne } from "drizzle-orm";
import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { db } from "@/db";
import { leaveRequests, notifications, regularisationRequests, users } from "@/db/schema";
import { can, isAdminRole, ROLE_LABEL } from "@/domain/roles";
import { I18nProvider } from "@/i18n/client";
import { requireViewer } from "@/server/viewer";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const v = await requireViewer();
  const admin = isAdminRole(v.role);
  const lead = v.role === "team_lead" && !!v.teamId;
  const scope = lead ? and(eq(users.teamId, v.teamId!), ne(users.id, v.id)) : undefined;
  const [[inbox], [leave], [reg]] = await Promise.all([
    db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, v.id), isNull(notifications.readAt))),
    admin || lead ? db.select({ n: count() }).from(leaveRequests).innerJoin(users, eq(users.id, leaveRequests.userId)).where(and(eq(leaveRequests.status, "pending"), scope)) : [{ n: 0 }],
    admin || lead ? db.select({ n: count() }).from(regularisationRequests).innerJoin(users, eq(users.id, regularisationRequests.userId)).where(and(eq(regularisationRequests.status, "pending"), scope)) : [{ n: 0 }],
  ]);
  return (
    <I18nProvider locale={v.locale}>
      <AppShell user={{ name: v.name, image: v.image, sub: v.designation ?? ROLE_LABEL[v.role], kind: admin ? "admin" : lead ? "lead" : "employee", salary: can.salary(v), theme: v.theme, locale: v.locale, badges: { inbox: inbox.n, requests: leave.n + reg.n } }}>{children}</AppShell>
    </I18nProvider>
  );
}
