"use client";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { createT, type T } from "./index";

const Ctx = createContext<{ t: T; locale: string }>({ t: createT("en"), locale: "en" });
export function I18nProvider({ locale, children }: { locale: string; children: ReactNode }) {
  return <Ctx.Provider value={useMemo(() => ({ t: createT(locale), locale }), [locale])}>{children}</Ctx.Provider>;
}
export const useT = () => useContext(Ctx).t;
export const useLocale = () => useContext(Ctx).locale;
