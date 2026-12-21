/** Hosts that serve the public Tavern Vault site, not the table app. */
export const MARKETING_HOSTS = ["tavernvault.co.uk", "www.tavernvault.co.uk"] as const;

export const APP_HOST = "dnd.tavernvault.co.uk";

export function isMarketingHost(hostname: string): boolean {
  return (MARKETING_HOSTS as readonly string[]).includes(hostname);
}

export const APP_URL = `https://${APP_HOST}/`;
export const SITE_URL = "https://tavernvault.co.uk/";

/** Where "Open the table" goes. The built page links to the live app, so a click before the
 *  script runs (or a crawler, or a link preview) still lands on the table. Only a local
 *  preview, on a host that is neither the site nor the app, swaps it for this origin. */
export function playHref(hostname = typeof window === "undefined" ? "" : window.location.hostname): string {
  if (!hostname || isMarketingHost(hostname) || hostname === APP_HOST) return APP_URL;
  return "/";
}
