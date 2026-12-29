"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/i18n/client";

type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

/** Runs a server action with one pending flag, one error path, and a bounce to sign-in when the session is gone. */
export function useAct() {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const act = useCallback(
    async <T,>(run: () => Promise<Result<T>>, opts: { success?: string; onOk?: (data: T) => void; onFail?: (error: string) => void; quiet?: boolean } = {}) => {
      setBusy(true);
      try {
        const r = await run();
        if (r.ok) {
          if (opts.success) toast.success(opts.success);
          opts.onOk?.(r.data);
          return true;
        }
        if (r.code === "auth") router.replace("/login?ended=1");
        else if (!opts.quiet) toast.error(r.error);
        opts.onFail?.(r.error);
      } catch {
        const m = t("common.offline");
        if (!opts.quiet) toast.error(m);
        opts.onFail?.(m);
      } finally {
        setBusy(false);
      }
      return false;
    },
    [router, t],
  );
  return { act, busy };
}
