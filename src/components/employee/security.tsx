"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { endMySession, removeAuthenticator } from "@/actions/account";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Pill } from "@/components/ui/kit";
import { authCall } from "@/lib/auth-client";
import { useAct } from "@/lib/use-act";

export function PasswordForm() {
  const router = useRouter();
  const [f, setF] = useState({ currentPassword: "", newPassword: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      if (f.newPassword.length < 8) return setError("Use at least 8 characters.");
      setBusy(true);
      const r = await authCall("/change-password", f);
      setBusy(false);
      setError(r.ok ? null : r.error);
      if (r.ok) { setF({ currentPassword: "", newPassword: "" }); toast.success("Password changed. Other devices were signed out."); router.refresh(); }
    }}>
      <Field label="Current password">{(p) => <Input {...p} type="password" autoComplete="current-password" required value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} />}</Field>
      <Field label="New password" hint="At least 8 characters. Your other devices will be signed out." error={error ?? undefined}>{(p) => <Input {...p} type="password" autoComplete="new-password" required value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} />}</Field>
      <Button type="submit" busy={busy}>Change password</Button>
    </form>
  );
}

export function Devices({ list }: { list: { id: string; device: string; sub: string; current: boolean }[] }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const end = (sessionId: string) => act(() => endMySession({ sessionId }), { success: "Signed out", onOk: () => router.refresh() });
  return (
    <>
      <ul className="divide-y divide-line">
        {list.map((s) => (
          <li key={s.id} className="flex min-h-16 items-center justify-between gap-3 py-2">
            <div className="min-w-0"><p className="font-medium">{s.device}</p><p className="text-[13px] text-muted">{s.sub}</p></div>
            {s.current ? <Pill tone="green">This device</Pill> : <Button variant="soft" size="sm" disabled={busy} onClick={() => end(s.id)}>Sign out</Button>}
          </li>
        ))}
      </ul>
      {list.length > 1 && <Button variant="danger" className="mt-4" disabled={busy} onClick={() => end("others")}>Sign out all other devices</Button>}
    </>
  );
}

/** Admins always get an email code. An authenticator app is the stronger, faster option. */
export function Authenticator({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const [password, setPassword] = useState("");
  const [setup, setSetup] = useState<{ qr: string; secret: string; codes: string[] } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(false);

  if (setup)
    return (
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault();
        setWait(true);
        const r = await authCall("/two-factor/verify-totp", { code });
        setWait(false);
        if (!r.ok) return setError(r.error);
        setSetup(null); setCode(""); setPassword(""); setError(null);
        toast.success("Authenticator app is on");
        router.refresh();
      }}>
        <p>1. Scan this with Google Authenticator, Authy or similar.</p>
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated in the browser */}
          <img src={setup.qr} alt="QR code for your authenticator app" width={168} height={168} className="rounded-2xl bg-white p-2" />
          <p className="max-w-52 text-[13px] text-muted">No camera? Type this key instead:<br /><span className="tnum font-medium break-all text-ink select-all">{setup.secret}</span></p>
        </div>
        <div><p>2. Save these backup codes somewhere safe. Each works once if you lose your phone.</p><ul className="tnum mt-2 grid grid-cols-2 gap-1 rounded-input bg-surface-2 p-4 font-medium select-all">{setup.codes.map((c) => <li key={c}>{c}</li>)}</ul></div>
        <Field label="3. Enter the 6-digit code from the app" error={error ?? undefined}>{(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="tnum" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />}</Field>
        <div className="flex gap-2"><Button type="submit" busy={wait} disabled={code.length !== 6}>Turn on</Button><Button variant="ghost" onClick={() => { setSetup(null); act(removeAuthenticator); }}>Cancel</Button></div>
      </form>
    );
  if (enabled) return <div className="flex flex-wrap items-center justify-between gap-3"><Pill tone="green" dot>Authenticator app is on</Pill><Button variant="soft" size="sm" busy={busy} onClick={() => act(removeAuthenticator, { success: "Removed. You will get codes by email.", onOk: () => router.refresh() })}>Remove app</Button></div>;
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setWait(true);
      const r = await authCall<{ totpURI: string; backupCodes: string[] }>("/two-factor/enable", { password });
      if (r.ok) {
        const { toDataURL } = await import("qrcode");
        setSetup({ qr: await toDataURL(r.data.totpURI, { margin: 1, width: 336 }), secret: new URL(r.data.totpURI).searchParams.get("secret") ?? "", codes: r.data.backupCodes });
      }
      setError(r.ok ? null : r.error);
      setWait(false);
    }}>
      <p className="text-muted">You get a code by email at each sign-in. An authenticator app is faster and works without email.</p>
      <Field label="Confirm your password to set it up" error={error ?? undefined}>{(p) => <Input {...p} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      <Button type="submit" busy={wait}>Set up authenticator app</Button>
    </form>
  );
}
