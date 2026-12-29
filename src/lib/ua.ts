/** Good enough to tell a person which device a session belongs to. */
export function describeDevice(ua: string | null | undefined): string {
  if (!ua) return "Unknown device";
  const os = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Unknown";
  const app = /DayRollApp/.test(ua) ? "DayRoll app" : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${app} on ${os}`;
}

/** ", 49.36.1.2", or nothing for local and unknown addresses. */
export const showIp = (ip: string | null) => (!ip || /^(0000:|::1$|127\.|unknown)/.test(ip) ? "" : `, ${ip}`);
