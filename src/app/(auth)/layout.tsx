import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { APP } from "@/config/app";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-6xl gap-4 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] lg:grid-cols-[1.1fr_1fr] lg:gap-6 lg:p-8">
      <aside className="highlight relative flex min-h-44 flex-col justify-between overflow-hidden p-6 lg:p-10">
        <Logo />
        {/* The working day as an arc: the same dial people see on Home. */}
        <svg aria-hidden viewBox="0 0 400 210" className="pointer-events-none absolute -right-16 -bottom-6 w-80 opacity-90 lg:static lg:mx-auto lg:my-auto lg:w-full lg:max-w-md">
          <path d="M20 200a180 180 0 0 1 360 0" fill="none" stroke="currentColor" strokeOpacity=".16" strokeWidth="22" strokeLinecap="round" />
          <path d="M20 200A180 180 0 0 1 110 44.1" fill="none" stroke="currentColor" strokeWidth="22" strokeLinecap="round" />
          <circle cx="110" cy="44.1" r="20" fill="#fff" stroke="currentColor" strokeWidth="7" />
        </svg>
        <p className="relative max-w-[11rem] text-[22px] leading-tight font-semibold tracking-tight lg:max-w-sm lg:text-4xl">{APP.tagline}.</p>
      </aside>
      <section className="card flex flex-col justify-center p-6 sm:p-10">{children}</section>
    </main>
  );
}
