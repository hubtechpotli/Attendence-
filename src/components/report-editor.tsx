"use client";
import { Copy, ImagePlus, Link2, MessageSquareText, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { saveMyReport, saveReportFor } from "@/actions/report";
import { Button } from "@/components/ui/button";
import { Input, Stepper, Textarea } from "@/components/ui/form";
import { BrandDot, Card, CardTitle, EmptyState } from "@/components/ui/kit";
import { NumberRoll } from "@/components/number-roll";
import { formatTime } from "@/domain/time";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { uploadPhoto } from "@/lib/image";
import { useAct } from "@/lib/use-act";
import type { ReportOptions } from "@/server/services/reports";

export interface EditorItem { brandId: string | null; activityTypeId: string; quantity: number; note: string; proofUrl: string | null; proofFileId: string | null }
interface Row extends EditorItem { key: number }

export function ReportEditor({ date, options, initial, previous = [], forUser, onSaved }: {
  date: string;
  options: ReportOptions;
  initial: { status: "draft" | "submitted" | null; notes: string; items: EditorItem[] };
  previous?: { brandId: string | null; activityTypeId: string }[];
  /** Set when an admin edits someone else's report. */
  forUser?: string;
  onSaved?: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const { act, busy } = useAct();
  const nextKey = useRef(initial.items.length);
  const [rows, setRows] = useState<Row[]>(() => initial.items.map((i, key) => ({ ...i, key })));
  const [notes, setNotes] = useState(initial.notes);
  const [brand, setBrand] = useState<string | null>(() => initial.items[0]?.brandId ?? options.brands[0]?.id ?? null);
  const [sent, setSent] = useState(initial.status === "submitted");
  const [state, setState] = useState<{ kind: "idle" | "dirty" | "saving" } | { kind: "saved"; at: string }>({ kind: "idle" });
  const total = rows.reduce((n, r) => n + r.quantity, 0);
  const brandOf = (id: string | null) => options.brands.find((b) => b.id === id);

  const change = (fn: (r: Row[]) => Row[]) => { setRows(fn); setState({ kind: "dirty" }); };
  const patch = (key: number, p: Partial<Row>) => change((list) => list.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const payload = (submit: boolean) => ({ date, notes, submit, items: rows.map(({ key: _key, ...r }) => r) });

  // Drafts save themselves. Once a report is sent, changes wait for the button.
  const auto = !forUser && !sent;
  useEffect(() => {
    if (!auto || state.kind !== "dirty" || busy) return;
    const id = setTimeout(async () => {
      setState({ kind: "saving" });
      const r = await saveMyReport(payload(false)).catch(() => null);
      setState((now) => (now.kind === "saving" ? (r?.ok ? { kind: "saved", at: r.data.savedAt } : { kind: "idle" }) : now));
      if (r && !r.ok && r.code === "auth") router.replace("/login?ended=1");
    }, 1200);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- payload is derived from rows and notes
  }, [rows, notes, auto, state.kind, busy]);

  const add = (activityTypeId: string, needsBrand: boolean) => {
    const brandId = brand;
    if (needsBrand && !brandId) return void toast(t("report.pickBrand"));
    navigator.vibrate?.(8);
    change((list) => {
      const hit = list.find((r) => r.activityTypeId === activityTypeId && r.brandId === brandId);
      return hit ? list.map((r) => (r === hit ? { ...r, quantity: r.quantity + 1 } : r)) : [...list, { key: nextKey.current++, brandId, activityTypeId, quantity: 1, note: "", proofUrl: null, proofFileId: null }];
    });
  };
  const copy = () => {
    if (!previous.length) return void toast(t("report.nothingToCopy"));
    change((list) => [...list, ...previous.filter((p) => !list.some((r) => r.activityTypeId === p.activityTypeId && r.brandId === p.brandId)).map((p) => ({ ...p, key: nextKey.current++, quantity: 0, note: "", proofUrl: null, proofFileId: null }))]);
  };
  const submit = () => {
    const before = { sent, state };
    setSent(true);
    setState({ kind: "saving" });
    act<unknown>(async () => (forUser ? saveReportFor({ ...payload(true), userId: forUser }) : saveMyReport(payload(true))), {
      success: t(before.sent ? "report.updated" : "report.sent"),
      onOk: () => { setState({ kind: "idle" }); router.refresh(); onSaved?.(); },
      onFail: () => { setSent(before.sent); setState({ kind: "dirty" }); },
    });
  };

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[1.05fr_1fr]">
      <Card>
        <CardTitle action={!forUser && <Button variant="soft" size="sm" onClick={copy} aria-label={t("report.copy")}><Copy /> <span className="hidden sm:inline">{t("report.copy")}</span><span className="sm:hidden">{t("report.copyShort")}</span></Button>}>{t("report.brand")}</CardTitle>
        <div className="scroll-x -mx-5 flex gap-2 px-5 pb-1 sm:-mx-6 sm:px-6" role="radiogroup" aria-label={t("report.brand")}>
          {[...options.brands, { id: null, name: t("report.noBrand"), color: "" }].map((b) => (
            <button key={b.id ?? "none"} type="button" role="radio" aria-checked={brand === b.id} onClick={() => setBrand(b.id)} className={cn("press flex h-11 shrink-0 items-center gap-2 rounded-full px-4 font-medium", brand === b.id ? "bg-primary text-on-primary" : "bg-surface-2")}>
              {b.id && <BrandDot color={b.color} />} {b.name}
            </button>
          ))}
        </div>
        <h2 className="mt-6 mb-3 text-[17px]">{t("report.activity")}</h2>
        {options.activities.length === 0 ? (
          <EmptyState title={t("report.noActivities")} className="py-4">{t("report.noActivitiesHint")}</EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
            {options.activities.map((a) => {
              const n = rows.filter((r) => r.activityTypeId === a.id && r.brandId === brand).reduce((s, r) => s + r.quantity, 0);
              return (
                <button key={a.id} type="button" onClick={() => add(a.id, a.brandRequired)} className={cn("press flex min-h-16 items-center justify-between gap-2 rounded-[20px] px-4 py-2 text-left leading-tight", n ? "bg-primary text-on-primary" : "bg-surface-2 hover:bg-line")}>
                  <span className="min-w-0"><span className="font-medium">{a.name.replaceAll("/", "/\u200b")}</span>{a.target && <span className={cn("block text-[13px]", n ? "opacity-75" : "text-muted")}>{t("report.target", { n: a.target })}</span>}</span>
                  {n ? <span className="tnum text-lg font-semibold">{n}</span> : <Plus className="size-5 shrink-0 text-muted" aria-hidden />}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      <div className="space-y-3">
        <Card>
          <CardTitle action={<span className="text-[13px] text-muted" role="status">{state.kind === "saving" ? t("report.saving") : state.kind === "saved" ? `${t("report.saved")} ${formatTime(state.at)}` : ""}</span>}>{t("report.items")}</CardTitle>
          {rows.length === 0 ? (
            <EmptyState title={t("report.empty")} className="py-4">{t("report.emptyHint")}</EmptyState>
          ) : (
            <ul className="divide-y divide-line">
              {rows.map((r) => {
                const a = options.activities.find((x) => x.id === r.activityTypeId);
                return <ItemRow key={r.key} row={r} name={a?.name ?? "?"} proof={!!a?.proofRequired} brand={brandOf(r.brandId)} onPatch={(p) => patch(r.key, p)} onRemove={() => change((l) => l.filter((x) => x.key !== r.key))} />;
              })}
            </ul>
          )}
          <label className="mt-4 block">
            <span className="mb-1.5 block text-sm font-medium">{t("report.notes")}</span>
            <Textarea value={notes} maxLength={2000} placeholder={t("report.notesHint")} onChange={(e) => { setNotes(e.target.value); setState({ kind: "dirty" }); }} />
          </label>
        </Card>
        <div className={cn("card flex items-center justify-between gap-4 p-3 pl-6", !forUser && "sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-30 border border-line lg:bottom-6")}>
          <p><span className="block text-[13px] text-muted">{t("report.total")}</span><span className="text-2xl leading-none font-semibold"><NumberRoll value={total} /></span></p>
          <Button size="lg" busy={busy} disabled={sent && state.kind !== "dirty"} onClick={submit}>{t(sent ? "report.update" : "report.submit")}</Button>
        </div>
      </div>
    </div>
  );
}

function ItemRow({ row: r, name, brand, proof, onPatch, onRemove }: { row: Row; name: string; brand?: { name: string; color: string }; proof: boolean; onPatch: (p: Partial<Row>) => void; onRemove: () => void }) {
  const t = useT();
  const [open, setOpen] = useState<"link" | "note" | null>(r.proofUrl ? "link" : r.note ? "note" : null);
  const [up, setUp] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const needs = proof && r.quantity > 0 && !r.proofUrl && !r.proofFileId;
  const small = "press flex h-11 min-w-9 items-center justify-center gap-1 rounded-full px-2 text-[13px] font-medium";
  return (
    <li className="py-3 first:pt-0">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0"><p className="leading-tight font-medium">{name}</p><p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted"><BrandDot color={brand?.color ?? null} className="size-2" /> {brand?.name ?? t("report.noBrand")}</p></div>
        <Stepper label={name} value={r.quantity} onChange={(quantity) => onPatch({ quantity })} />
      </div>
      <div className="-mx-2 flex flex-wrap items-center">
        <button type="button" aria-expanded={open === "link"} onClick={() => setOpen(open === "link" ? null : "link")} className={cn(small, needs ? "text-red-text" : r.proofUrl ? "text-ink" : "text-muted")}><Link2 className="size-4" /> {needs ? t("report.linkRequired") : t("report.link")}</button>
        <button type="button" disabled={up} onClick={() => (r.proofFileId ? onPatch({ proofFileId: null }) : file.current?.click())} className={cn(small, r.proofFileId ? "text-green-text" : "text-muted", up && "animate-shimmer")}>{r.proofFileId ? <X className="size-4" /> : <ImagePlus className="size-4" />} {t("report.screenshot")}</button>
        <button type="button" aria-expanded={open === "note"} onClick={() => setOpen(open === "note" ? null : "note")} className={cn(small, r.note ? "text-ink" : "text-muted")}><MessageSquareText className="size-4" /> {t("report.addNote")}</button>
        <button type="button" onClick={onRemove} aria-label={`${t("report.remove")}: ${name}`} className={cn(small, "ml-auto text-muted hover:text-red-text")}><X className="size-4" /></button>
        <input ref={file} type="file" accept="image/*" className="hidden" aria-label={t("report.screenshot")} onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setUp(true);
          const res = await uploadPhoto(f, "proof").catch(() => ({ ok: false as const, error: t("common.offline") }));
          setUp(false);
          if (res.ok) onPatch({ proofFileId: res.data.id });
          else toast.error(res.error);
        }} />
      </div>
      {open === "link" && <Input type="url" inputMode="url" aria-label={t("report.link")} placeholder="https://" value={r.proofUrl ?? ""} onChange={(e) => onPatch({ proofUrl: e.target.value || null })} onBlur={(e) => { const u = e.target.value.trim(); if (u && !/^https?:\/\//.test(u)) onPatch({ proofUrl: `https://${u}` }); }} />}
      {open === "note" && <Input aria-label={t("report.addNote")} maxLength={300} placeholder={t("report.addNote")} value={r.note} onChange={(e) => onPatch({ note: e.target.value })} />}
    </li>
  );
}
