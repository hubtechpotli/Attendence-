"use client";
import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { savePreferences, savePushSubscription } from "@/actions/account";
import { Button } from "@/components/ui/button";
import { Segmented, Switch } from "@/components/ui/form";
import { useT } from "@/i18n/client";
import { authCall } from "@/lib/auth-client";
import { useAct } from "@/lib/use-act";

interface InstallEvent extends Event { prompt: () => Promise<void> }
const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const never = () => () => {};

export function Preferences({ theme, locale, email, push, vapidKey }: { theme: string; locale: string; email: boolean; push: boolean; vapidKey: string | null }) {
  const t = useT();
  const router = useRouter();
  const { act } = useAct();
  const [p, setP] = useState({ theme, locale, email, push });
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const supported = useSyncExternalStore(never, () => "serviceWorker" in navigator && "PushManager" in window && !!vapidKey, () => false);
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  const save = (next: Partial<typeof p>, body: object) => {
    const before = p;
    setP({ ...p, ...next });
    act(() => savePreferences(body), { onOk: () => router.refresh(), onFail: () => setP(before) });
  };
  const togglePush = async (on: boolean) => {
    if (!on) return save({ push: false }, { notifyPush: false });
    if ((await Notification.requestPermission()) !== "granted") return void toast.error("Notifications are blocked for this site. Allow them in your browser settings.");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(vapidKey!) }));
      setP({ ...p, push: true });
      act(() => savePushSubscription(sub.toJSON()), { onFail: () => setP(p) });
    } catch {
      toast.error("This browser could not turn on notifications.");
    }
  };
  return (
    <div className="space-y-5">
      <div><p className="mb-2 text-sm font-medium">{t("profile.theme")}</p><Segmented label={t("profile.theme")} value={p.theme} onChange={(v) => { document.documentElement.dataset.theme = v; save({ theme: v }, { theme: v }); }} options={[{ value: "light", label: t("profile.light") }, { value: "dark", label: t("profile.dark") }, { value: "system", label: t("profile.system") }]} /></div>
      <div><p className="mb-2 text-sm font-medium">{t("profile.language")}</p><Segmented label={t("profile.language")} value={p.locale} onChange={(v) => save({ locale: v }, { locale: v })} options={[{ value: "en", label: "English" }, { value: "hi", label: "हिन्दी" }]} /></div>
      <div className="divide-y divide-line">
        {supported && <div className="pb-2"><Switch label={t("profile.push")} hint={t("profile.pushHint")} checked={p.push && Notification.permission === "granted"} onChange={togglePush} /></div>}
        <div className="pt-2"><Switch label={t("profile.email")} hint={t("profile.emailHint")} checked={p.email} onChange={(v) => save({ email: v }, { notifyEmail: v })} /></div>
      </div>
      {install && <Button variant="soft" block onClick={() => { install.prompt(); setInstall(null); }}><Download /> {t("profile.install")}</Button>}
    </div>
  );
}

export function SignOut() {
  const t = useT();
  return <Button variant="danger" size="lg" block onClick={async () => { await authCall("/sign-out"); window.location.replace("/login"); }}>{t("profile.signOut")}</Button>;
}
