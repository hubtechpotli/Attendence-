"use client";
import { BrandDot, Pill } from "@/components/ui/kit";
import { ActivityForm, type ActivityRow, ArchiveButton, BrandForm, TeamForm } from "./setup-forms";
import { SortableList } from "./sortable";

export function TeamList({ items }: { items: { id: string; name: string; people: number }[] }) {
  return <SortableList kind="team" items={items} render={(t) => <><span className="min-w-0 flex-1 truncate font-medium">{t.name} <span className="tnum font-normal text-muted">{t.people} {t.people === 1 ? "person" : "people"}</span></span><TeamForm key={t.name} team={t} /><ArchiveButton kind="team" id={t.id} name={t.name} archived={false} /></>} />;
}
export function BrandList({ items }: { items: { id: string; name: string; color: string; logoFileId: string | null }[] }) {
  return <SortableList kind="brand" items={items} render={(b) => <><BrandDot color={b.color} /><span className="min-w-0 flex-1 truncate font-medium">{b.name}</span><BrandForm key={`${b.name}${b.color}${b.logoFileId}`} brand={b} /><ArchiveButton kind="brand" id={b.id} name={b.name} archived={false} /></>} />;
}
export function ActivityList({ items }: { items: ActivityRow[] }) {
  return <SortableList kind="activity" items={items} render={(a) => <><span className="min-w-0 flex-1 py-1"><span className="block font-medium">{a.name}</span><span className="block text-[13px] text-muted">{[`Counted in ${a.unit}`, a.dailyTarget && `${a.dailyTarget} a day`].filter(Boolean).join(", ")}</span></span>{a.proofRequired && <Pill tone="blue" className="max-sm:hidden">Proof</Pill>}<ActivityForm key={JSON.stringify(a)} activity={a} teamId={a.teamId} /><ArchiveButton kind="activity" id={a.id} name={a.name} archived={false} /></>} />;
}
export function ArchivedList({ items }: { items: { kind: "team" | "brand" | "activity"; id: string; name: string }[] }) {
  return <ul>{items.map((i) => <li key={i.id} className="flex min-h-12 items-center gap-3 text-muted"><span className="min-w-0 flex-1 truncate">{i.name} <span className="text-[13px]">({i.kind})</span></span><ArchiveButton {...i} archived /></li>)}</ul>;
}
