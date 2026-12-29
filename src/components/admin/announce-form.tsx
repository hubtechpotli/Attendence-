"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { postAnnouncement } from "@/actions/setup";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { useAct } from "@/lib/use-act";

const BLANK = { title: "", body: "", teamId: "", email: false };
export function AnnounceForm({ teams }: { teams: { id: string; name: string }[] }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [f, setF] = useState(BLANK);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => postAnnouncement({ ...f, teamId: f.teamId || null }), { success: "Announcement posted", onOk: () => { setF(BLANK); router.refresh(); } }); }}>
      <Field label="Title">{(p) => <Input {...p} required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
      <Field label="Message">{(p) => <Textarea {...p} required rows={5} maxLength={4000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />}</Field>
      <Field label="Send to">{(p) => <Select {...p} value={f.teamId} onChange={(e) => setF({ ...f, teamId: e.target.value })}><option value="">Everyone</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>}</Field>
      <Switch label="Also send by email" hint="It always shows in the inbox and on Home." checked={f.email} onChange={(email) => setF({ ...f, email })} />
      <Button type="submit" size="lg" block busy={busy}>Post announcement</Button>
    </form>
  );
}
