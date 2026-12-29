"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/form";

export function AuditSearch({ initial }: { initial: string }) {
  const [v, setV] = useState(initial);
  const last = useRef(initial);
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  useEffect(() => {
    if (v === last.current) return;
    const id = setTimeout(() => {
      last.current = v;
      const p = new URLSearchParams(params);
      if (v) p.set("q", v);
      else p.delete("q");
      p.delete("page");
      router.replace(`${path}?${p}`, { scroll: false });
    }, 350);
    return () => clearTimeout(id);
  }, [v, params, path, router]);
  return <Input type="search" aria-label="Search the audit log" placeholder="Search by name or change" value={v} onChange={(e) => setV(e.target.value)} className="border-transparent" />;
}
