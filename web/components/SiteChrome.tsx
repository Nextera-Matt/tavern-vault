"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { ThemeMenu } from "@/components/ThemeProvider";
import { APP_URL, isMarketingHost, playHref } from "@/lib/site";

/** The app URL, swapped for this origin only in a local preview. */
export function usePlayHref(): string {
  const [play, setPlay] = useState(APP_URL);
  useEffect(() => {
    setPlay(playHref());
  }, []);
  return play;
}

/** True on tavernvault.co.uk, false on the app host, null until the page knows. */
export function useMarketingHost(): boolean | null {
  const [marketing, setMarketing] = useState<boolean | null>(null);
  useEffect(() => {
    setMarketing(isMarketingHost(window.location.hostname));
  }, []);
  return marketing;
}

const SITE_NAV = [
  { href: "/self-hosting/", label: "Self-host" },
  { href: "/roll20-import/", label: "From Roll20" },
] as const;

export function SiteHeader({ play }: { play: string }) {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <a href="/" className="display-name site-brand">
        Tavern Vault
      </a>
      <div className="site-header-actions">
        <nav className="site-nav" aria-label="Guides">
          {SITE_NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="site-nav-link"
              aria-current={pathname === item.href || pathname === item.href.slice(0, -1) ? "page" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <ThemeMenu />
        <a className="btn btn-primary" href={play}>
          Open the table
        </a>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>
        Rules from the SRD 5.2.1, used under CC BY 4.0. <a href="/legal/">Credits and licences</a>
      </p>
      <p>
        <a href="/self-hosting/">Self-hosting guide</a> · <a href="/roll20-import/">Import from Roll20</a> ·{" "}
        <a href="https://github.com/Nextera-Matt/tavern-vault" rel="noreferrer">
          Source on GitHub
        </a>
      </p>
      <p>
        Questions: <a href="mailto:innkeeper@tavernvault.co.uk">innkeeper@tavernvault.co.uk</a>. Code and
        contributions: <a href="mailto:forge@tavernvault.co.uk">forge@tavernvault.co.uk</a>
      </p>
    </footer>
  );
}
