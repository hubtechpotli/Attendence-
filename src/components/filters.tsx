"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { cn } from "@/lib/cn";

export interface FilterDef { key: string; label: string; options?: { value: string; label: string }[]; type?: "date"; value?: string }

/** Filters live in the URL, so a view can be bookmarked, shared and exported exactly as seen. */
export function Filters({ defs, className }: { defs: FilterDef[]; className?: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const set = (key: string, value: string) => {
    const p = new URLSearchParams(params);
    if (value) p.set(key, value);
    else p.delete(key);
    p.delete("page");
    start(() => router.push(`${path}?${p}`, { scroll: false }));
  };
  return (
    <div className={cn("scroll-x -mx-3 flex gap-2 px-3 pb-1 transition-opacity sm:mx-0 sm:flex-wrap sm:px-0", pending && "opacity-60", className)} aria-busy={pending}>
      {defs.map((d) => {
        const value = params.get(d.key) ?? d.value ?? "";
        const on = !!params.get(d.key);
        const cls = cn("h-11 shrink-0 rounded-full border px-4 text-[15px] font-medium", on ? "border-ink bg-surface text-ink" : "border-line bg-surface text-muted");
        return d.type === "date" ? (
          <label key={d.key} className={cn(cls, "flex items-center gap-2")}><span className="text-[13px]">{d.label}</span><input type="date" value={value} onChange={(e) => e.target.value && set(d.key, e.target.value)} className="bg-transparent text-ink" /></label>
        ) : (
          <select key={d.key} aria-label={d.label} value={value} onChange={(e) => set(d.key, e.target.value)} className={cn(cls, "select-arrow max-w-52 appearance-none pr-9")}>
            <option value="">{d.label}</option>
            {d.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        );
      })}
    </div>
  );
}

/** Black-pill tabs that also live in the URL. */
export function UrlTabs({ param, value, tabs, label }: { param: string; value: string; tabs: { value: string; label: string; count?: number }[]; label: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <nav aria-label={label} className={cn("scroll-x flex max-w-full gap-1 rounded-full bg-surface p-1", pending && "opacity-60")}>
      {tabs.map((t) => (
        <button key={t.value} type="button" aria-current={value === t.value ? "page" : undefined} onClick={() => { const p = new URLSearchParams(params); p.set(param, t.value); p.delete("page"); start(() => router.push(`${path}?${p}`, { scroll: false })); }} className={cn("press h-11 shrink-0 rounded-full px-5 font-medium", value === t.value ? "bg-primary text-on-primary" : "text-muted hover:text-ink")}>
          {t.label}{!!t.count && <span className="tnum ml-1.5 opacity-70">{t.count}</span>}
        </button>
      ))}
    </nav>
  );
}

export function Pager({ page, hasMore }: { page: number; hasMore: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  if (page === 1 && !hasMore) return null;
  const go = (n: number) => { const p = new URLSearchParams(params); p.set("page", String(n)); router.push(`${path}?${p}`); };
  const cls = "press h-11 rounded-full bg-surface px-5 font-medium disabled:opacity-40";
  return <div className="mt-4 flex items-center justify-center gap-3"><button type="button" className={cls} disabled={page <= 1} onClick={() => go(page - 1)}>Newer</button><span className="tnum text-muted">Page {page}</span><button type="button" className={cls} disabled={!hasMore} onClick={() => go(page + 1)}>Older</button></div>;
}
