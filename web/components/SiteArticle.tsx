"use client";

import { SiteFooter, SiteHeader, usePlayHref } from "@/components/SiteChrome";

/** A reading page on the public site: the site's header and footer around one column of prose. */
export function SiteArticle({ children }: { children: React.ReactNode }) {
  const play = usePlayHref();
  return (
    <div className="site">
      <SiteHeader play={play} />
      <main className="site-article">{children}</main>
      <SiteFooter />
    </div>
  );
}
