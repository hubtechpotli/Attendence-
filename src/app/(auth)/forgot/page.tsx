"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { authCall } from "@/lib/auth-client";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mx-auto w-full max-w-sm">
      <Link href="/login" className="-ml-1 mb-4 inline-flex min-h-11 items-center px-1 text-sm text-muted hover:text-ink">← Back to sign in</Link>
      {state === "sent" ? (
        <div role="status" className="animate-rise">
          <h1 className="text-[28px] leading-tight">Check your email</h1>
          <p className="mt-2 text-muted">If <span className="text-ink">{email.trim()}</span> has an account, a link to set a new password is on its way. It works for one hour.</p>
        </div>
      ) : (
        <>
          <h1 className="text-[28px] leading-tight">Reset your password</h1>
          <p className="mt-2 mb-6 text-muted">We will email you a link to set a new one.</p>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setState("busy");
              const r = await authCall("/request-password-reset", { email: email.trim() });
              setError(r.ok ? null : r.error);
              setState(r.ok ? "sent" : "idle");
            }}
          >
            <Field label="Work email" error={error ?? undefined}>{(p) => <Input {...p} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <Button type="submit" size="lg" block busy={state === "busy"}>Send the link</Button>
          </form>
        </>
      )}
    </div>
  );
}
