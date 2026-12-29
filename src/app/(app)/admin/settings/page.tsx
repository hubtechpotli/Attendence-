import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/settings-form";
import { PageHeader } from "@/components/ui/kit";
import { can } from "@/domain/roles";
import { getSettings } from "@/server/services/settings";
import { requireAdmin } from "@/server/viewer";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const v = await requireAdmin();
  const s = await getSettings();
  return <><PageHeader title="Settings" hint="New rules apply from now on. Past days keep the status they had." /><SettingsForm key={JSON.stringify(s)} initial={s} canPay={can.salary(v)} /></>;
}
