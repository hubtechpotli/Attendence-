import { and, desc, eq, gt } from "drizzle-orm";
import type { Metadata } from "next";
import { Authenticator, Devices, PasswordForm } from "@/components/employee/security";
import { Card, CardTitle, PageHeader } from "@/components/ui/kit";
import { db } from "@/db";
import { sessions, twoFactors } from "@/db/schema";
import { isAdminRole } from "@/domain/roles";
import { formatDateTime } from "@/domain/time";
import { createT } from "@/i18n";
import { describeDevice } from "@/lib/ua";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Password and security" };

export default async function SecurityPage() {
  const v = await requireViewer();
  const t = createT(v.locale);
  const [list, [app]] = await Promise.all([
    db.select().from(sessions).where(and(eq(sessions.userId, v.id), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.updatedAt)),
    db.select({ verified: twoFactors.verified }).from(twoFactors).where(eq(twoFactors.userId, v.id)),
  ]);
  return (
    <>
      <PageHeader title={t("profile.password")} back={{ href: "/profile", label: t("profile.title") }} />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <Card><CardTitle>{t("profile.passwordHint")}</CardTitle><PasswordForm /></Card>
          {isAdminRole(v.role) && <Card><CardTitle>Two-step sign-in</CardTitle><Authenticator enabled={!!app?.verified} /></Card>}
        </div>
        <Card>
          <CardTitle>{t("profile.devices")}</CardTitle>
          <Devices list={list.map((s) => ({ id: s.id, device: describeDevice(s.userAgent), sub: `Signed in ${formatDateTime(s.createdAt, v.locale)}${s.ipAddress ? `, ${s.ipAddress}` : ""}`, current: s.id === v.sessionId }))} />
        </Card>
      </div>
    </>
  );
}
