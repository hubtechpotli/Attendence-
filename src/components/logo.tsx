import { APP } from "@/config/app";
import { cn } from "@/lib/cn";

/** The mark: a day arc with the sun part-way up. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={cn("size-9", className)}>
      <rect width="40" height="40" rx="12" fill="#0e0e10" />
      <path d="M8.5 27a11.5 11.5 0 0 1 23 0" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="13.4" cy="17.4" r="4.6" fill="#eef25c" stroke="#0e0e10" strokeWidth="2.2" />
    </svg>
  );
}
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-xl font-semibold tracking-tight", className)}>
      <Mark /> {APP.name}
    </span>
  );
}
