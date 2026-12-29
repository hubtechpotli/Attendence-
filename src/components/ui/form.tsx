"use client";
import { type ComponentProps, type ReactNode, useId } from "react";
import { Switch as RSwitch } from "radix-ui";
import { cn } from "@/lib/cn";

const control = "w-full rounded-input border border-line bg-surface px-4 text-base text-ink placeholder:text-muted/80 hover:border-grey focus-visible:border-ink focus-visible:outline-offset-0 disabled:opacity-50 aria-invalid:border-red";

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: ReactNode; children: (p: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-d` : undefined })}
      {(error || hint) && <p id={`${id}-d`} role={error ? "alert" : undefined} className={cn("mt-1.5 text-[13px]", error ? "text-red-text" : "text-muted")}>{error ?? hint}</p>}
    </div>
  );
}
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cn(control, "h-12", className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea rows={3} className={cn(control, "min-h-24 resize-y py-3", className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => (
  <select className={cn(control, "h-12 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%228%22 fill=%22none%22 stroke=%22%23808893%22 stroke-width=%222%22 stroke-linecap=%22round%22><path d=%22M1 1.5 6 6.5l5-5%22/></svg>')] bg-[position:right_1rem_center] bg-no-repeat pr-10", className)} {...p} />
);

export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex min-h-12 items-center justify-between gap-4">
      <label htmlFor={id} className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </label>
      <RSwitch.Root id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} className="relative h-8 w-13 shrink-0 before:absolute before:-inset-2 rounded-full bg-grey transition-colors duration-150 data-[state=checked]:bg-green disabled:opacity-50">
        <RSwitch.Thumb className="block size-6 translate-x-1 rounded-full bg-white transition-transform duration-150 ease-out data-[state=checked]:translate-x-6" />
      </RSwitch.Root>
    </div>
  );
}

export function Segmented<V extends string>({ value, onChange, options, label, className }: { value: V; onChange: (v: V) => void; options: { value: V; label: string }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex rounded-full bg-surface-2 p-1", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cn("press min-h-11 flex-1 rounded-full px-3 text-sm font-medium whitespace-nowrap", value === o.value ? "bg-primary text-on-primary" : "text-muted hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, label, max = 9999 }: { value: number; onChange: (n: number) => void; label: string; max?: number }) {
  const btn = "press flex size-11 items-center justify-center rounded-full bg-surface text-xl leading-none disabled:opacity-40";
  return (
    <div className="flex items-center rounded-full bg-surface-2 p-0.5">
      <button type="button" className={btn} aria-label={`One less: ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>−</button>
      <input aria-label={`Quantity: ${label}`} inputMode="numeric" value={value} onFocus={(e) => e.target.select()} onChange={(e) => onChange(Math.min(max, Number(e.target.value.replace(/\D/g, "")) || 0))} className="tnum h-11 w-12 bg-transparent text-center text-base font-semibold" />
      <button type="button" className={btn} aria-label={`One more: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
