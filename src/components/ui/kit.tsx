import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { ViewStatus } from "@/domain/attendance";
import { cn } from "@/lib/cn";
import { STATUS_LABEL, STATUS_TONE, type Tone, TONE_SOFT, TONE_SOLID } from "@/lib/status";

export function Card({ className, ...p }: ComponentProps<"section">) {
  return <section className={cn("card p-5 sm:p-6", className)} {...p} />;
}
/** The accent surface. At most one per screen. */
export function HighlightCard({ className, ...p }: ComponentProps<"section">) {
  return <section className={cn("highlight p-5 sm:p-6", className)} {...p} />;
}
export function CardTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex min-h-7 items-center justify-between gap-3", className)}>
      <h2 className="text-[17px]">{children}</h2>
      {action}
    </div>
  );
}

export function PageHeader({ title, hint, children, back }: { title: ReactNode; hint?: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1">
      <div className="min-w-0">
        {back && <Link href={back.href} className="-ml-1 mb-1 inline-flex min-h-8 items-center gap-1 rounded-full px-1 text-sm text-muted hover:text-ink"><span aria-hidden>←</span> {back.label}</Link>}
        <h1 className="text-[26px] leading-tight sm:text-[30px]">{title}</h1>
        {hint && <p className="mt-1 text-muted">{hint}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Pill({ tone = "grey", dot, className, children }: { tone?: Tone; dot?: boolean; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium whitespace-nowrap", TONE_SOFT[tone], className)}>
      {dot && <span aria-hidden className={cn("size-1.5 rounded-full", TONE_SOLID[tone])} />}
      {children}
    </span>
  );
}
export function StatusPill({ status, label, className }: { status: ViewStatus; label?: string; className?: string }) {
  return <Pill dot tone={STATUS_TONE[status]} className={className}>{label ?? STATUS_LABEL[status]}</Pill>;
}

export function StatTile({ label, value, tone, sub, className }: { label: string; value: ReactNode; tone?: Tone; sub?: ReactNode; className?: string }) {
  return (
    <div className={cn("card flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5", className)}>
      <span className="flex items-center gap-2 text-sm text-muted">
        {tone && <span aria-hidden className={cn("size-2 rounded-full", TONE_SOLID[tone])} />}
        {label}
      </span>
      <span className="tnum text-[32px] leading-none font-semibold tracking-tight sm:text-[36px]">{value}</span>
      {sub && <span className="text-[13px] text-muted">{sub}</span>}
    </div>
  );
}

export function Avatar({ name, image, size = 40, className }: { name: string; image?: string | null; size?: number; className?: string }) {
  const initials = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const hue = [...name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 360, 7);
  // eslint-disable-next-line @next/next/no-img-element -- private images served by an authenticated route
  if (image) return <img src={image} alt="" width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />;
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", className)} style={{ width: size, height: size, fontSize: size * 0.36, background: `oklch(0.88 0.06 ${hue})`, color: `oklch(0.34 0.08 ${hue})` }}>
      {initials}
    </span>
  );
}

export function EmptyState({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      {/* An empty day track: the product's own mark for "nothing here yet". */}
      <svg aria-hidden viewBox="0 0 96 52" className="mb-4 w-20 text-line">
        <path d="M6 48a42 42 0 0 1 84 0" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeDasharray="1 13" />
        <circle cx="48" cy="6" r="6" fill="var(--accent)" stroke="var(--ink)" strokeWidth="2.5" />
      </svg>
      <p className="font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-xs text-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-shimmer rounded-card bg-surface", className)} />;
}

export function SegmentedBar({ parts, className, label }: { parts: { tone: Tone; value: number; label: string }[]; className?: string; label: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  return (
    <div role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.value}`).join(", ")}`} className={cn("flex h-3 gap-[3px] overflow-hidden rounded-full", className)}>
      {total === 0 ? <span className="flex-1 bg-surface-2" /> : parts.filter((p) => p.value > 0).map((p) => <span key={p.label} className={cn("first:rounded-l-full last:rounded-r-full", TONE_SOLID[p.tone])} style={{ flexGrow: p.value, flexBasis: 0 }} />)}
    </div>
  );
}

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-2.5 overflow-hidden rounded-full bg-surface-2">
      <div className={cn("h-full rounded-full transition-[width] duration-200", pct >= 100 ? "bg-green" : "bg-ink")} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function BrandDot({ color, className }: { color: string | null; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ background: color ?? "var(--grey)" }} />;
}
