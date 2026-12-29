"use client";
import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A bottom sheet under the thumb on phones, a centred dialog on larger screens. */
export function Sheet({ open, onOpenChange, title, description, children, trigger, wide }: { open?: boolean; onOpenChange?: (o: boolean) => void; title: string; description?: ReactNode; children: ReactNode; trigger?: ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-fade bg-black/45" />
        <Dialog.Content className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-card bg-surface text-ink max-sm:animate-sheet sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[88dvh] sm:animate-rise sm:rounded-card", wide ? "sm:max-w-2xl" : "sm:max-w-md")} {...(description ? {} : { "aria-describedby": undefined })}>
          <span aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-line sm:hidden" />
          <div className="flex items-start justify-between gap-4 px-5 pt-3 pb-3 sm:px-6 sm:pt-6">
            <div>
              <Dialog.Title className="text-xl">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-muted">{description}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label="Close" className="press -mr-1 flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2"><X className="size-5" /></Dialog.Close>
          </div>
          <div className="overflow-y-auto px-5 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
