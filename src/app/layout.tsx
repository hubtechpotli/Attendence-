import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { ServiceWorker } from "@/components/service-worker";
import { APP } from "@/config/app";
import { I18nProvider } from "@/i18n/client";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: APP.name, template: `%s · ${APP.name}` },
  description: APP.tagline,
  applicationName: APP.name,
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: APP.name, statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", apple: "/icons/apple-180.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#E9ECEF" }, { media: "(prefers-color-scheme: dark)", color: "#0F1113" }],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const theme = jar.get("theme")?.value ?? "system";
  const locale = jar.get("locale")?.value === "hi" ? "hi" : "en";
  return (
    <html lang={locale} data-theme={theme} className={GeistSans.variable} suppressHydrationWarning>
      <body>
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <Toaster position="top-center" toastOptions={{ classNames: { toast: "!rounded-[20px] !border-0 !bg-primary !text-on-primary !font-sans !text-[15px]", description: "!text-on-primary/80" } }} />
        <ServiceWorker />
      </body>
    </html>
  );
}
