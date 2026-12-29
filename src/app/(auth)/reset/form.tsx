"use client";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { APP } from "@/config/app";
import { authCall } from "@/lib/auth-client";

export function ResetForm({ token, welcome }: { token: string; welcome: boolean }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; expired?: boolean } | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (a.length < 8) return setError({ text: "Use at least 8 characters." });
    if (a !== b) return setError({ text: "The two passwords do not match." });
    setBusy(true);
    const r = await authCall("/reset-password", { token, newPassword: a });
    if (r.ok) return window.location.replace("/login?reset=1");
    setBusy(false);
    setError({ text: r.error, expired: r.code === "INVALID_TOKEN" });
  };
  return (
    <div className="mx-auto w-full max-w-sm">
      <h1 className="text-[28px] leading-tight">{welcome ? `Welcome to ${APP.name}` : "Set a new password"}</h1>
      <p className="mt-2 mb-6 text-muted">{welcome ? "Pick a password to finish setting up your account." : "You will be signed out on your other devices."}</p>
      <form onSubmit={submit} className="space-y-4">
        <Field label="New password" hint="At least 8 characters">{(p) => <Input {...p} type="password" autoComplete="new-password" required value={a} onChange={(e) => setA(e.target.value)} />}</Field>
        <Field label="Type it again">{(p) => <Input {...p} type="password" autoComplete="new-password" required value={b} onChange={(e) => setB(e.target.value)} />}</Field>
        {error && (
          <p role="alert" className="rounded-input bg-red-soft px-4 py-3 text-red-text">
            {error.text} {error.expired && (welcome ? "Your admin can send a new invite." : <Link href="/forgot" className="underline underline-offset-4">Get a new link</Link>)}
          </p>
        )}
        <Button type="submit" size="lg" block busy={busy}>Save password</Button>
      </form>
    </div>
  );
}
