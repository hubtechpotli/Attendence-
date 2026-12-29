"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { cancelMyLeave, previewMyLeave, requestLeave } from "@/actions/leave";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented, Textarea } from "@/components/ui/form";
import { useT } from "@/i18n/client";
import { useAct } from "@/lib/use-act";
import { leaveSchema } from "@/lib/validation";

type In = z.input<typeof leaveSchema>;

export function LeaveForm({ today }: { today: string }) {
  const t = useT();
  const router = useRouter();
  const { act, busy } = useAct();
  const { register, handleSubmit, setValue, control, reset, formState: { errors } } = useForm<In, unknown, z.output<typeof leaveSchema>>({ resolver: zodResolver(leaveSchema), defaultValues: { kind: "paid", startDate: today, endDate: today, reason: "" } });
  const [kind, startDate, endDate] = useWatch({ control, name: ["kind", "startDate", "endDate"] });
  const [preview, setPreview] = useState<{ days: number; paid: number; unpaid: number } | null>(null);
  useEffect(() => {
    if (!startDate || (kind !== "half_day" && (!endDate || endDate < startDate))) return;
    let live = true;
    const id = setTimeout(async () => {
      const r = await previewMyLeave({ kind, startDate, endDate, reason: "preview" }).catch(() => null);
      if (live) setPreview(r?.ok ? r.data : null);
    }, 350);
    return () => { live = false; clearTimeout(id); };
  }, [kind, startDate, endDate]);
  return (
    <form className="space-y-4" onSubmit={handleSubmit((v) => act(() => requestLeave(v), { success: t("leave.sent"), onOk: () => { reset(); router.refresh(); } }))}>
      <Segmented label={t("leave.type")} value={kind} onChange={(v) => setValue("kind", v)} options={(["paid", "unpaid", "half_day"] as const).map((value) => ({ value, label: t(`leave.${value}`) }))} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t(kind === "half_day" ? "leave.on" : "leave.from")} error={errors.startDate?.message} className={kind === "half_day" ? "col-span-2" : undefined}>{(p) => <Input {...p} type="date" {...register("startDate", { onChange: (e) => { if (endDate < e.target.value) setValue("endDate", e.target.value); } })} />}</Field>
        {kind !== "half_day" && <Field label={t("leave.to")} error={errors.endDate?.message}>{(p) => <Input {...p} type="date" min={startDate} {...register("endDate")} />}</Field>}
      </div>
      <Field label={t("leave.reason")} error={errors.reason?.message}>{(p) => <Textarea {...p} maxLength={500} {...register("reason")} />}</Field>
      {preview && <p role="status" className="tnum rounded-input bg-surface-2 px-4 py-3">{kind === "half_day" ? t("leave.previewHalf") : t("leave.preview", { ...preview })}</p>}
      <Button type="submit" size="lg" block busy={busy}>{t("leave.send")}</Button>
    </form>
  );
}

export function CancelLeave({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const { act, busy } = useAct();
  return <Button variant="soft" size="sm" busy={busy} onClick={() => act(() => cancelMyLeave({ id }), { onOk: () => router.refresh() })}>{t("leave.cancel")}</Button>;
}
