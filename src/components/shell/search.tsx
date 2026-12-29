"use client";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/kit";
import { useT } from "@/i18n/client";
import type { NavItem } from "./nav";

interface Hit { id: string; name: string; sub: string; href: string; group: string; image?: string | null }

export function CommandSearch({ open, onOpenChange, nav }: { open: boolean; onOpenChange: (o: boolean) => void; nav: NavItem[] }) {
  const router = useRouter();
  const t = useT();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  useEffect(() => {
    const ctl = new AbortController();
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal });
        if (r.ok) setHits(await r.json());
      } catch {}
    }, 140);
    return () => { clearTimeout(id); ctl.abort(); };
  }, [q]);
  const go = (href: string) => { onOpenChange(false); router.push(href); };
  const pages = nav.filter((n) => t(n.label).toLowerCase().includes(q.trim().toLowerCase()));
  const groups = [...new Set(hits.map((h) => h.group))];
  const item = "flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl px-3 data-[selected=true]:bg-surface-2";
  const heading = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[13px] [&_[cmdk-group-heading]]:text-muted";
  return (
    <Command.Dialog open={open} onOpenChange={onOpenChange} shouldFilter={false} label="Search" overlayClassName="fixed inset-0 z-50 animate-fade bg-black/45" contentClassName="fixed inset-x-3 top-[8dvh] z-50 mx-auto max-w-xl animate-rise overflow-hidden rounded-card bg-surface text-ink">
      <Command.Input value={q} onValueChange={setQ} placeholder="Search people, teams, brands and pages" className="h-16 w-full border-b border-line bg-transparent px-6 text-lg outline-none placeholder:text-muted" />
      <Command.List className="max-h-[60dvh] overflow-y-auto p-2">
        <Command.Empty className="px-4 py-8 text-center text-muted">Nothing matches “{q}”. Try a name, email or brand.</Command.Empty>
        {groups.map((g) => (
          <Command.Group key={g} heading={g} className={heading}>
            {hits.filter((h) => h.group === g).map((h) => (
              <Command.Item key={h.id} value={h.id} onSelect={() => go(h.href)} className={item}>
                {g === "People" && <Avatar name={h.name} image={h.image} size={32} />}
                <span className="min-w-0"><span className="block truncate">{h.name}</span><span className="block truncate text-[13px] text-muted">{h.sub}</span></span>
              </Command.Item>
            ))}
          </Command.Group>
        ))}
        {pages.length > 0 && (
          <Command.Group heading="Pages" className={heading}>
            {pages.map((n) => <Command.Item key={n.href} value={n.href} onSelect={() => go(n.href)} className={item}><n.icon className="size-5 text-muted" /> {t(n.label)}</Command.Item>)}
          </Command.Group>
        )}
      </Command.List>
    </Command.Dialog>
  );
}
