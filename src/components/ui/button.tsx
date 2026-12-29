import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const buttonStyle = cva("press inline-flex select-none items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 [&_svg]:size-[1.15em] [&_svg]:shrink-0", {
  variants: {
    variant: {
      primary: "bg-primary text-on-primary hover:opacity-90",
      accent: "bg-accent text-on-accent hover:brightness-95",
      soft: "bg-surface-2 text-ink hover:bg-line",
      outline: "border border-line bg-surface text-ink hover:bg-surface-2",
      ghost: "text-ink hover:bg-surface-2",
      danger: "bg-red-soft text-red-text hover:brightness-95",
    },
    size: { lg: "h-14 px-7 text-base", md: "h-11 px-5 text-[15px]", sm: "h-9 px-4 text-sm max-lg:h-11", icon: "size-11" },
    block: { true: "w-full" },
  },
  defaultVariants: { variant: "primary", size: "md" },
});

export function Button({ className, variant, size, block, busy, children, disabled, type = "button", ...p }: ComponentProps<"button"> & VariantProps<typeof buttonStyle> & { busy?: boolean }) {
  return (
    <button type={type} className={cn(buttonStyle({ variant, size, block }), className)} disabled={disabled || busy} aria-busy={busy || undefined} {...p}>
      {busy && <span aria-hidden className="size-2 animate-shimmer rounded-full bg-current" />}
      {children}
    </button>
  );
}
