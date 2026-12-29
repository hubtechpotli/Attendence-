import { CalendarDays, CalendarHeart, ChartNoAxesColumn, FileText, House, Inbox, LayoutDashboard, type LucideIcon, Megaphone, NotebookPen, ScrollText, Settings2, SlidersHorizontal, UserRound, UserRoundCheck, UsersRound, Wallet } from "lucide-react";
import type { Key } from "@/i18n";

export interface NavItem {
  href: string;
  label: Key;
  icon: LucideIcon;
  badge?: "inbox" | "requests";
}
export const EMPLOYEE_NAV: NavItem[] = [
  { href: "/home", label: "nav.home", icon: House },
  { href: "/report", label: "nav.report", icon: NotebookPen },
  { href: "/calendar", label: "nav.calendar", icon: CalendarDays },
  { href: "/inbox", label: "nav.inbox", icon: Inbox, badge: "inbox" },
  { href: "/profile", label: "nav.profile", icon: UserRound },
];
export const TEAM_NAV: NavItem = { href: "/team", label: "nav.team", icon: UsersRound, badge: "requests" };
export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "nav.dashboard", icon: LayoutDashboard },
  { href: "/admin/attendance", label: "nav.attendance", icon: UserRoundCheck },
  { href: "/admin/requests", label: "nav.requests", icon: FileText, badge: "requests" },
  { href: "/admin/reports", label: "nav.reports", icon: NotebookPen },
  { href: "/admin/employees", label: "nav.employees", icon: UsersRound },
  { href: "/admin/payroll", label: "nav.payroll", icon: Wallet },
  { href: "/admin/holidays", label: "nav.holidays", icon: CalendarHeart },
  { href: "/admin/analytics", label: "nav.analytics", icon: ChartNoAxesColumn },
  { href: "/admin/announcements", label: "nav.announcements", icon: Megaphone },
  { href: "/admin/setup", label: "nav.setup", icon: SlidersHorizontal },
  { href: "/admin/settings", label: "nav.settings", icon: Settings2 },
  { href: "/admin/audit", label: "nav.audit", icon: ScrollText },
];
export const ACCOUNT_NAV: NavItem[] = [EMPLOYEE_NAV[3], { ...EMPLOYEE_NAV[4], label: "nav.account" }];
