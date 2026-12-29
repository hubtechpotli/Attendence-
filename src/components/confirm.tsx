"use client";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useAct } from "@/lib/use-act";

type Run = () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>;

/** Asks once, says what will happen, and names the action on the button. */
export function Confirm({ trigger, title, children, action, run, success, danger, then }: { trigger: ReactNode; title: string; children: ReactNode; action: string; run: Run; success?: string; danger?: boolean; then?: () => void }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { act, busy } = useAct();
  return (
    <Sheet open={open} onOpenChange={setOpen} title={title} trigger={trigger}>
      <div className="mb-6 space-y-3 text-muted">{children}</div>
      <div className="flex gap-2 max-sm:flex-col-reverse sm:justify-end">
        <Button variant="soft" size="lg" onClick={() => setOpen(false)}>Cancel</Button>
        <Button size="lg" variant={danger ? "danger" : "primary"} busy={busy} onClick={() => act(run, { success, onOk: () => { setOpen(false); router.refresh(); then?.(); } })}>{action}</Button>
      </div>
    </Sheet>
  );
}

/** A one-tap action with its own pending state. */
export function ActButton({ run, success, children, ...p }: { run: Run; success?: string } & Omit<React.ComponentProps<typeof Button>, "onClick" | "busy">) {
  const router = useRouter();
  const { act, busy } = useAct();
  return <Button {...p} busy={busy} onClick={() => act(run, { success, onOk: () => router.refresh() })}>{children}</Button>;
}
