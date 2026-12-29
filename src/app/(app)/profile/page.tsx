import { CalendarHeart, ChevronRight, ShieldCheck, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AvatarPicker } from "@/components/employee/avatar-picker";
import { Preferences, SignOut } from "@/components/employee/preferences";
import { Card, CardTitle, PageHeader } from "@/components/ui/kit";
import { isAdminRole, ROLE_LABEL } from "@/domain/roles";
import { formatDate } from "@/domain/time";
import { env } from "@/env";
import { createT } from "@/i18n";
import { requireViewer } from "@/server/viewer";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const v = await requireViewer();
  const t = createT(v.locale);
  const links = [
    ...(isAdminRole(v.role) ? [] : [
      { href: "/profile/leave", icon: CalendarHeart, label: t("profile.leave"), hint: t("profile.leaveHint") },
      { href: "/profile/payslips", icon: Wallet, label: t("profile.payslips"), hint: t("profile.payslipsHint") },
    ]),
    { href: "/profile/security", icon: ShieldCheck, label: t("profile.password"), hint: t("profile.devicesHint") },
  ];
  return (
    <>
      <PageHeader title={t("profile.title")} />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <Card className="flex items-center gap-5">
            <AvatarPicker name={v.name} image={v.image} />
            <div className="min-w-0">
              <h2 className="truncate text-xl">{v.name}</h2>
              <p className="truncate text-muted">{v.designation ?? ROLE_LABEL[v.role]}{v.teamName && `, ${v.teamName}`}</p>
              <p className="truncate text-muted">{v.email}</p>
              {v.joiningDate && <p className="text-[13px] text-muted">{t("profile.joined", { date: formatDate(v.joiningDate, undefined, v.locale) })}{v.employeeCode && `, ${v.employeeCode}`}</p>}
            </div>
          </Card>
          <Card className="p-2 sm:p-2">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="press flex min-h-16 items-center gap-4 rounded-[20px] px-3 hover:bg-surface-2">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2"><l.icon className="size-5" strokeWidth={1.9} /></span>
                <span className="min-w-0 flex-1"><span className="block font-medium">{l.label}</span><span className="block text-[13px] text-muted">{l.hint}</span></span>
                <ChevronRight className="size-5 text-muted" />
              </Link>
            ))}
          </Card>
        </div>
        <div className="space-y-3">
          <Card><CardTitle>{t("profile.settings")}</CardTitle><Preferences theme={v.theme} locale={v.locale} email={v.notifyEmail} push={v.notifyPush} vapidKey={env().VAPID_PUBLIC_KEY ?? null} /></Card>
          <SignOut />
        </div>
      </div>
    </>
  );
}
