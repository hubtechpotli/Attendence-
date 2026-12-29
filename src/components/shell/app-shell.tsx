"use client";
import { Ellipsis, Search } from "lucide-react";
import dynamic from "next/dynamic";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { Avatar } from "@/components/ui/kit";
import { Sheet } from "@/components/ui/sheet";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { ACCOUNT_NAV, ADMIN_NAV, EMPLOYEE_NAV, type NavItem, TEAM_NAV } from "./nav";

const CommandSearch = dynamic(() => import("./search").then((m) => m.CommandSearch), { ssr: false });

export interface ShellUser {
  name: string;
  image: string | null;
  sub: string;
  kind: "admin" | "lead" | "employee";
  salary: boolean;
  theme: string;
  locale: string;
  badges: { inbox: number; requests: number };
}

/** Bottom tabs under the thumb on phones; a sidebar from 1024px up. */
export function AppShell({ user, children }: { user: ShellUser; children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const admin = user.kind === "admin";
  const active = (href: string) => (href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`));

  useEffect(() => {
    document.documentElement.dataset.theme = user.theme;
    document.documentElement.lang = user.locale;
    for (const [k, v] of [["theme", user.theme], ["locale", user.locale]]) document.cookie = `${k}=${v};path=/;max-age=31536000;samesite=lax`;
  }, [user.theme, user.locale]);

  // Renews the long sign-in once a day, and refreshes the page after the app was in the background.
  useEffect(() => {
    let hiddenAt = 0;
    const ping = () => {
      try {
        if (Date.now() - Number(localStorage.getItem("ping") ?? 0) < 20 * 3_600_000) return;
        localStorage.setItem("ping", String(Date.now()));
      } catch {}
      fetch("/api/auth/get-session").catch(() => {});
    };
    const onVisible = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 60_000) {
        ping();
        router.refresh();
      }
    };
    ping();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  useEffect(() => {
    if (!admin) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearching((s) => !s);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [admin]);

  const adminNav = ADMIN_NAV.filter((n) => n.href !== "/admin/payroll" || user.salary);
  const side = admin ? adminNav : user.kind === "lead" ? [...EMPLOYEE_NAV.slice(0, 3), TEAM_NAV, ...EMPLOYEE_NAV.slice(3)] : EMPLOYEE_NAV;
  const tabs = admin ? [adminNav[0], adminNav[1], adminNav[2], adminNav[4]] : EMPLOYEE_NAV;

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[264px_1fr]">
      <a href="#main" className="sr-only z-50 rounded-full bg-primary px-5 py-3 text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 overflow-y-auto p-4 lg:flex">
        <Link href={admin ? "/admin" : "/home"} className="mb-4 rounded-2xl px-2 py-2"><Logo /></Link>
        {admin && (
          <button type="button" onClick={() => setSearching(true)} className="press mb-3 flex h-11 items-center gap-2.5 rounded-full bg-surface px-4 text-muted hover:text-ink">
            <Search className="size-4" /> Search <kbd className="ml-auto rounded-md bg-surface-2 px-1.5 py-0.5 font-sans text-xs">Ctrl K</kbd>
          </button>
        )}
        <nav aria-label="Main" className="flex flex-col gap-0.5">{side.map((n) => <SideLink key={n.href} item={n} active={active(n.href)} badges={user.badges} />)}</nav>
        {admin && <nav aria-label="Account" className="mt-auto flex flex-col gap-0.5 pt-4">{ACCOUNT_NAV.map((n) => <SideLink key={n.href} item={n} active={active(n.href)} badges={user.badges} />)}</nav>}
        <Link href="/profile" className={cn("press flex items-center gap-3 rounded-[20px] bg-surface p-3", admin ? "mt-2" : "mt-auto")}>
          <Avatar name={user.name} image={user.image} />
          <span className="min-w-0"><span className="block truncate font-medium">{user.name}</span><span className="block truncate text-[13px] text-muted">{user.sub}</span></span>
        </Link>
      </aside>

      <div className="min-w-0">
        {admin && (
          <div className="flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] lg:hidden">
            <Link href="/admin" aria-label="Dashboard" className="flex min-h-11 items-center"><Logo className="text-lg" /></Link>
            <button type="button" aria-label="Search" onClick={() => setSearching(true)} className="press flex size-11 items-center justify-center rounded-full bg-surface"><Search className="size-5" /></button>
          </div>
        )}
        <main id="main" className={cn("mx-auto w-full px-3 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-5 lg:px-6 lg:pt-7 lg:pb-12", admin ? "max-w-[1320px]" : "max-w-5xl pt-[max(1rem,env(safe-area-inset-top))]")}>{children}</main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 rounded-t-card border-t border-line bg-surface px-1.5 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden">
        <ul className="mx-auto flex max-w-lg">
          {tabs.map((n) => <li key={n.href} className="flex-1"><TabLink item={n} active={active(n.href)} badges={user.badges} /></li>)}
          {admin && <li className="flex-1"><MoreTab items={[...adminNav.filter((n) => !tabs.includes(n)), ...ACCOUNT_NAV]} active={active} badges={user.badges} /></li>}
        </ul>
      </nav>
      {searching && <CommandSearch open={searching} onOpenChange={setSearching} nav={adminNav} />}
    </div>
  );
}

function Count({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return <span className={cn("tnum flex h-5 min-w-5 items-center justify-center rounded-full bg-red px-1.5 text-xs font-semibold text-white", className)}>{n > 99 ? "99+" : n}<span className="sr-only"> new</span></span>;
}

function SideLink({ item: n, active, badges }: { item: NavItem; active: boolean; badges: ShellUser["badges"] }) {
  const t = useT();
  return (
    <Link href={n.href} aria-current={active ? "page" : undefined} className={cn("press flex h-11 items-center gap-3 rounded-full px-4 font-medium", active ? "bg-primary text-on-primary" : "text-muted hover:bg-surface hover:text-ink")}>
      <n.icon className="size-[19px]" strokeWidth={1.9} /> {t(n.label)}
      {n.badge && <Count n={badges[n.badge]} className="ml-auto" />}
    </Link>
  );
}

const tab = "press relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-2xl text-[11.5px] font-medium";
function TabFace({ icon: Icon, label, active, badge }: { icon: NavItem["icon"]; label: string; active: boolean; badge: number }) {
  // Lights up the tapped tab while its page is on the way.
  const { pending } = useLinkStatus();
  return (
    <>
      <span className={cn("relative flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150", active ? "bg-primary text-on-primary" : pending && "bg-surface-2 text-ink")}>
        <Icon className="size-[21px]" strokeWidth={1.9} />
        <Count n={badge} className="absolute -top-0.5 right-1 h-[18px] min-w-[18px] px-1 text-[11px]" />
      </span>
      <span className="max-w-full truncate">{label}</span>
    </>
  );
}
function TabLink({ item: n, active, badges }: { item: NavItem; active: boolean; badges: ShellUser["badges"] }) {
  const t = useT();
  return (
    <Link href={n.href} aria-current={active ? "page" : undefined} className={cn(tab, active ? "text-ink" : "text-muted")}>
      <TabFace icon={n.icon} label={t(n.label)} active={active} badge={n.badge ? badges[n.badge] : 0} />
    </Link>
  );
}
function MoreTab({ items, active, badges }: { items: NavItem[]; active: (h: string) => boolean; badges: ShellUser["badges"] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const on = items.some((n) => active(n.href));
  return (
    <Sheet open={open} onOpenChange={setOpen} title={t("nav.more")} trigger={<button type="button" className={cn(tab, on ? "text-ink" : "text-muted")}><TabFace icon={Ellipsis} label={t("nav.more")} active={on} badge={badges.inbox} /></button>}>
      <div className="grid grid-cols-2 gap-2">
        {items.map((n) => (
          <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active(n.href) ? "page" : undefined} className={cn("press flex min-h-14 items-center gap-3 rounded-[20px] px-4 font-medium", active(n.href) ? "bg-primary text-on-primary" : "bg-surface-2")}>
            <n.icon className="size-5 shrink-0" strokeWidth={1.9} /> <span className="min-w-0 leading-tight">{t(n.label)}</span>
            {n.badge && <Count n={badges[n.badge]} className="ml-auto" />}
          </Link>
        ))}
      </div>
    </Sheet>
  );
}
