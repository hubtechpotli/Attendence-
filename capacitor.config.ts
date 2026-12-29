import type { CapacitorConfig } from "@capacitor/cli";
import { APP } from "./src/config/app";

/** The Android app is a thin shell: it opens the hosted site, so web updates reach phones without a new APK. */
const url = process.env.HAZRI_APP_URL;
if (!url?.startsWith("https://")) console.warn("HAZRI_APP_URL is not set to an https address. The app will only show its offline page.");

const config: CapacitorConfig = {
  appId: APP.androidId,
  appName: APP.name,
  webDir: "android-web",
  appendUserAgent: "HazriApp",
  backgroundColor: APP.themeColor,
  server: { ...(url ? { url } : {}), errorPath: "index.html", androidScheme: "https" },
};
export default config;
