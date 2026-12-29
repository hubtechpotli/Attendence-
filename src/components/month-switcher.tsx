"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { addMonths, formatMonth, type MonthStr } from "@/domain/time";
import { useLocale } from "@/i18n/client";
import { cn } from "@/lib/cn";

/** Black track, white pill. Keeps every other filter in the URL. */
export function MonthSwitcher({ month, max, hrefBase }: { month: MonthStr; max?: MonthStr; hrefBase?: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const locale = useLocale();
  const [pending, start] = useTransition();
  const go = (n: number) => {
    const next = addMonths(month, n);
    if (hrefBase) return start(() => router.push(`${hrefBase}/${next}`));
    const p = new URLSearchParams(params);
    p.set("month", next);
    p.delete("day");
    start(() => router.push(`${path}?${p}`, { scroll: false }));
  };
  const arrow = "press flex size-11 items-center justify-center rounded-full text-white hover:bg-white/15 disabled:opacity-30";
  return (
    <div className="flex items-center gap-1 rounded-full bg-track p-1.5 max-sm:w-full">
      <button type="button" aria-label="Previous month" className={arrow} onClick={() => go(-1)}><ChevronLeft className="size-5" /></button>
      <span aria-live="polite" className={cn("flex h-11 min-w-44 flex-1 items-center justify-center rounded-full bg-white px-5 font-medium text-[#0e0e10] transition-opacity", pending && "opacity-60")}>{formatMonth(month, locale)}</span>
      <button type="button" aria-label="Next month" className={arrow} disabled={!!max && month >= max} onClick={() => go(1)}><ChevronRight className="size-5" /></button>
    </div>
  );
}
