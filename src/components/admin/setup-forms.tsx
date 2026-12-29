"use client";
import { Archive, ArchiveRestore, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useState } from "react";
import { removeTarget, saveActivity, saveBrand, saveTarget, saveTeam, setArchived } from "@/actions/setup";
import { ActButton } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented, Select, Switch } from "@/components/ui/form";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { uploadPhoto } from "@/lib/image";
import { useAct } from "@/lib/use-act";

function EditSheet({ title, name, isNew, addLabel, run, children }: { title: string; name: string; isNew: boolean; addLabel: string; run: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { act, busy } = useAct();
  const submit = (e: FormEvent) => { e.preventDefault(); act(run, { success: `${name || "Saved"} saved`, onOk: () => { setOpen(false); router.refresh(); } }); };
  return (
    <Sheet open={open} onOpenChange={setOpen} title={title} trigger={isNew ? <Button variant="soft" size="sm"><Plus /> {addLabel}</Button> : <Button variant="ghost" size="icon" aria-label={`Edit ${name}`}><Pencil /></Button>}>
      <form className="space-y-4" onSubmit={submit}>{children}<Button type="submit" size="lg" block busy={busy}>Save</Button></form>
    </Sheet>
  );
}

export function TeamForm({ team }: { team?: { id: string; name: string } }) {
  const [name, setName] = useState(team?.name ?? "");
  return <EditSheet title={team ? "Rename team" : "Add a team"} name={name} isNew={!team} addLabel="Add team" run={() => saveTeam({ id: team?.id, name })}><Field label="Team name">{(p) => <Input {...p} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field></EditSheet>;
}

const COLORS = ["#2F6FED", "#EE6F2D", "#0F8F9C", "#C2388B", "#3E8E41", "#B4830B", "#7A5AF0", "#D93B3B"];
export function BrandForm({ brand }: { brand?: { id: string; name: string; color: string; logoFileId: string | null } }) {
  const [f, setF] = useState({ name: brand?.name ?? "", color: brand?.color ?? COLORS[0], logoFileId: brand?.logoFileId ?? null });
  const { act, busy } = useAct();
  return (
    <EditSheet title={brand ? "Edit brand" : "Add a brand"} name={f.name} isNew={!brand} addLabel="Add brand" run={() => saveBrand({ id: brand?.id, ...f })}>
      <Field label="Brand name">{(p) => <Input {...p} required maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      <fieldset><legend className="mb-2 text-sm font-medium">Colour</legend><div className="flex flex-wrap gap-1">{COLORS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={f.color === c} onClick={() => setF({ ...f, color: c })} className={cn("flex size-11 items-center justify-center rounded-full border-2", f.color === c ? "border-ink" : "border-transparent")}><span className="size-7 rounded-full" style={{ background: c }} /></button>)}<label className="flex size-11 items-center justify-center"><span className="sr-only">Pick any colour</span><input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value.toUpperCase() })} className="size-9 rounded-full" /></label></div></fieldset>
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- private file behind a session */}
        {f.logoFileId && <img src={`/api/files/${f.logoFileId}`} alt="" className="size-14 rounded-2xl object-contain" />}
        <label className="press inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-surface-2 px-5 font-medium"><ImagePlus className="size-5" /> {busy ? "Uploading" : f.logoFileId ? "Change logo" : "Add a logo"}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) act(() => uploadPhoto(file, "logo"), { onOk: (d) => setF((x) => ({ ...x, logoFileId: d.id })) }); }} /></label>
      </div>
    </EditSheet>
  );
}

export interface ActivityRow { id: string; teamId: string; name: string; unit: string; brandRequired: boolean; proofRequired: boolean; dailyTarget: number | null }
export function ActivityForm({ activity, teamId }: { activity?: ActivityRow; teamId: string }) {
  const [f, setF] = useState({ name: activity?.name ?? "", unit: activity?.unit ?? "items", brandRequired: activity?.brandRequired ?? true, proofRequired: activity?.proofRequired ?? false, dailyTarget: activity?.dailyTarget?.toString() ?? "" });
  return (
    <EditSheet title={activity ? "Edit activity" : "Add an activity"} name={f.name} isNew={!activity} addLabel="Add activity" run={() => saveActivity({ id: activity?.id, teamId, ...f, dailyTarget: f.dailyTarget ? Number(f.dailyTarget) : null })}>
      <Field label="What people do">{(p) => <Input {...p} required maxLength={80} placeholder="Instagram post" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Counted in">{(p) => <Input {...p} required maxLength={30} placeholder="posts" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} />}</Field>
        <Field label="Daily target" hint="Optional">{(p) => <Input {...p} type="number" min={1} inputMode="numeric" value={f.dailyTarget} onChange={(e) => setF({ ...f, dailyTarget: e.target.value })} />}</Field>
      </div>
      <Switch label="Needs a brand" checked={f.brandRequired} onChange={(v) => setF({ ...f, brandRequired: v })} />
      <Switch label="Needs a link or screenshot" checked={f.proofRequired} onChange={(v) => setF({ ...f, proofRequired: v })} />
    </EditSheet>
  );
}

export function ArchiveButton({ kind, id, name, archived }: { kind: "team" | "brand" | "activity"; id: string; name: string; archived: boolean }) {
  return <ActButton variant="ghost" size="icon" aria-label={archived ? `Bring back ${name}` : `Archive ${name}`} success={archived ? `${name} is back` : `${name} archived. Old reports keep it.`} run={() => setArchived({ kind, id, archived: !archived })}>{archived ? <ArchiveRestore /> : <Archive />}</ActButton>;
}

export function TargetForm({ activities, people }: { activities: { id: string; name: string; team: string; teamId: string }[]; people: { id: string; name: string; teamId: string | null }[] }) {
  const [f, setF] = useState<{ activityTypeId: string; userId: string; period: "daily" | "monthly"; quantity: string }>({ activityTypeId: activities[0]?.id ?? "", userId: "", period: "monthly", quantity: "" });
  const team = activities.find((a) => a.id === f.activityTypeId)?.teamId;
  return (
    <EditSheet title="Add a target" name="Target" isNew addLabel="Add target" run={() => saveTarget({ ...f, userId: f.userId || null, quantity: Number(f.quantity) })}>
      <Field label="Activity">{(p) => <Select {...p} value={f.activityTypeId} onChange={(e) => setF({ ...f, activityTypeId: e.target.value, userId: "" })}>{activities.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.team})</option>)}</Select>}</Field>
      <Field label="Who">{(p) => <Select {...p} value={f.userId} onChange={(e) => setF({ ...f, userId: e.target.value })}><option value="">Everyone in the team</option>{people.filter((x) => x.teamId === team).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
      <Segmented label="Period" value={f.period} onChange={(period) => setF({ ...f, period })} options={[{ value: "daily", label: "Per day" }, { value: "monthly", label: "Per month" }]} />
      <Field label="Target">{(p) => <Input {...p} type="number" min={1} required inputMode="numeric" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />}</Field>
    </EditSheet>
  );
}

export function RemoveTarget({ id }: { id: string }) {
  return <ActButton variant="ghost" size="icon" aria-label="Remove target" success="Target removed" run={() => removeTarget({ id })}><Trash2 /></ActButton>;
}
