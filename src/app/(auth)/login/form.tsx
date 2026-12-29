"use client";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Segmented } from "@/components/ui/form";
import { authCall } from "@/lib/auth-client";

type Mode = "password" | "code";
type Step = "start" | "code" | "second";
type Method = "otp" | "totp" | "backup";

export function LoginForm({ notice }: { notice: string | null }) {
  const [mode, setMode] = useState<Mode>("password");
  const [step, setStep] = useState<Step>("start");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [methods, setMethods] = useState<string[]>([]);
  const [method, setMethod] = useState<Method>("otp");
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  // A full page load, so nothing cached from the signed-out state survives.
  const enter = () => window.location.replace("/");
  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const e = await fn();
    setError(e);
    if (e !== null) setBusy(false);
  };

  const sendCode = () =>
    run(async () => {
      const r = await authCall("/email-otp/send-verification-otp", { email: email.trim(), type: "sign-in" });
      if (!r.ok) return r.error;
      setStep("code");
      setWait(60);
      setBusy(false);
      return null;
    });
  const sendSecond = () =>
    run(async () => {
      const r = await authCall("/two-factor/send-otp");
      if (!r.ok) return r.error;
      setWait(60);
      setBusy(false);
      return null;
    });

  const submitPassword = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const r = await authCall<{ twoFactorRedirect?: boolean; twoFactorMethods?: string[] }>("/sign-in/email", { email: email.trim(), password, rememberMe: true });
      if (!r.ok) return r.error;
      if (!r.data.twoFactorRedirect) {
        enter();
        return null;
      }
      const m = r.data.twoFactorMethods ?? ["otp"];
      setMethods(m);
      setStep("second");
      setBusy(false);
      if (m.includes("totp")) setMethod("totp");
      else sendSecond();
      return null;
    });
  };
  const verify = (code: string) =>
    run(async () => {
      const r =
        step === "code"
          ? await authCall("/sign-in/email-otp", { email: email.trim(), otp: code })
          : await authCall(method === "otp" ? "/two-factor/verify-otp" : method === "totp" ? "/two-factor/verify-totp" : "/two-factor/verify-backup-code", { code, trustDevice: trust });
      if (!r.ok) return r.error;
      enter();
      return null;
    });
  const back = () => {
    setStep("start");
    setError(null);
    setBusy(false);
  };

  if (step !== "start") {
    const title = step === "code" || method === "otp" ? "Check your email" : method === "totp" ? "Open your authenticator" : "Use a backup code";
    return (
      <div className="mx-auto w-full max-w-sm animate-rise">
        <button type="button" onClick={back} className="-ml-1 mb-4 min-h-11 rounded-full px-1 text-sm text-muted hover:text-ink">← Start again</button>
        <h1 className="text-[28px] leading-tight">{title}</h1>
        <p className="mt-2 mb-6 text-muted">
          {step === "code" || method === "otp" ? <>We sent a 6-digit code to <span className="text-ink">{email.trim()}</span>. It works for 10 minutes.</> : method === "totp" ? "Enter the 6-digit code shown for DayRoll." : "Enter one of the codes you saved when you set up your authenticator."}
        </p>
        <CodeForm key={`${step}-${method}`} backup={step === "second" && method === "backup"} busy={busy} error={error} onSubmit={verify}>
          {step === "second" && (
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={trust} onChange={(e) => setTrust(e.target.checked)} className="size-5 accent-[var(--ink)]" />
              Trust this device for 30 days
            </label>
          )}
        </CodeForm>
        <div className="mt-4 flex flex-col items-start gap-1 text-[15px]">
          {(step === "code" || method === "otp") && (
            <button type="button" disabled={wait > 0 || busy} onClick={step === "code" ? sendCode : sendSecond} className="min-h-11 font-medium underline underline-offset-4 disabled:text-muted disabled:no-underline">
              {wait > 0 ? <span className="tnum">Send again in {wait}s</span> : "Send a new code"}
            </button>
          )}
          {step === "second" && method === "totp" && <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => { setMethod("otp"); setError(null); sendSecond(); }}>Email me a code instead</button>}
          {step === "second" && method !== "backup" && methods.includes("totp") && <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => { setMethod("backup"); setError(null); }}>Use a backup code</button>}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-sm">
      <h1 className="text-[28px] leading-tight">Sign in</h1>
      <p className="mt-2 mb-6 text-muted">Use the email your admin invited.</p>
      {notice && <p role="status" className="mb-5 rounded-input bg-surface-2 px-4 py-3">{notice}</p>}
      <Segmented label="How to sign in" value={mode} onChange={(m) => { setMode(m); setError(null); }} options={[{ value: "password", label: "Password" }, { value: "code", label: "Email code" }]} className="mb-5" />
      <form onSubmit={mode === "password" ? submitPassword : (e) => { e.preventDefault(); sendCode(); }} className="space-y-4">
        <Field label="Work email">{(p) => <Input {...p} type="email" name="email" autoComplete="username" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        {mode === "password" && (
          <Field label="Password">
            {(p) => (
              <div className="relative">
                <Input {...p} type={show ? "text" : "password"} name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="pr-18" />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-1 min-w-14 rounded-input px-3 text-sm text-muted hover:text-ink">{show ? "Hide" : "Show"}</button>
              </div>
            )}
          </Field>
        )}
        {error && <p role="alert" className="rounded-input bg-red-soft px-4 py-3 text-red-text">{error}</p>}
        <Button type="submit" size="lg" block busy={busy}>{mode === "password" ? "Sign in" : "Email me a code"}</Button>
      </form>
      {mode === "password" && <Link href="/forgot" className="mt-3 inline-flex min-h-11 items-center underline underline-offset-4">Forgot your password?</Link>}
    </div>
  );
}

function CodeForm({ backup, busy, error, onSubmit, children }: { backup: boolean; busy: boolean; error: string | null; onSubmit: (code: string) => void; children?: React.ReactNode }) {
  const [code, setCode] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(code.trim()); }} className="space-y-4">
      <input
        ref={ref}
        aria-label={backup ? "Backup code" : "6-digit code"}
        name="code"
        autoComplete="one-time-code"
        inputMode={backup ? "text" : "numeric"}
        maxLength={backup ? 20 : 6}
        value={code}
        onChange={(e) => setCode(backup ? e.target.value : e.target.value.replace(/\D/g, ""))}
        className={`tnum h-16 w-full rounded-input border border-line bg-surface text-center font-semibold ${backup ? "text-xl" : "pl-[0.35em] text-[28px] tracking-[0.35em]"}`}
      />
      {error && <p role="alert" className="rounded-input bg-red-soft px-4 py-3 text-red-text">{error}</p>}
      {children}
      <Button type="submit" size="lg" block busy={busy} disabled={backup ? code.length < 6 : code.length !== 6}>Continue</Button>
    </form>
  );
}
