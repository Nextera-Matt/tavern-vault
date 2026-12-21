"use client";

import { useEffect, useState } from "react";
import { MotionPage } from "@/components/Motion";
import { SiteFooter, SiteHeader, useMarketingHost, usePlayHref } from "@/components/SiteChrome";
import { TopBar } from "@/components/TopBar";
import type { TabletopManifest } from "@/components/table/musicCatalog";
import { loadOpen5eIndex, type Open5eIndex } from "@/lib/content";

export default function LegalPage() {
  const [manifest, setManifest] = useState<TabletopManifest | null>(null);
  const [open5e, setOpen5e] = useState<Open5eIndex | null>(null);
  // The apex site links here too. Visitors there get the site's header, not the app's vault and account menu.
  const marketing = useMarketingHost();
  const play = usePlayHref();

  useEffect(() => {
    fetch("/music/manifest.json")
      .then((response) => {
        if (!response.ok) throw new Error(`Music manifest responded ${response.status}`);
        return response.json() as Promise<TabletopManifest>;
      })
      .then(setManifest)
      .catch((err: unknown) => {
        console.error("Could not load music credits", { message: err instanceof Error ? err.message : String(err) });
      });
    loadOpen5eIndex()
      .then(setOpen5e)
      .catch((err: unknown) => {
        console.error("Could not load Open5e credits", { message: err instanceof Error ? err.message : String(err) });
      });
  }, []);

  return (
    <MotionPage>
      {marketing === null ? (
        <div className="h-[57px] border-b border-[var(--hairline)]" />
      ) : marketing ? (
        <SiteHeader play={play} />
      ) : (
        <TopBar backHref="/vault/" backLabel="My Vault" />
      )}
      <main className="mx-auto max-w-[800px] px-6 pb-16 pt-10">
        <h1 className="display-name text-4xl">Credits and licences</h1>
        <section className="mt-8">
          <h2 className="text-xl font-semibold">Rules</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-dim)]">
            This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC,
            available at{" "}
            <a className="underline" href="https://www.dndbeyond.com/srd" target="_blank" rel="noreferrer">
              dndbeyond.com/srd
            </a>
            . The SRD 5.2.1 is licensed under the{" "}
            <a className="underline" href="https://creativecommons.org/licenses/by/4.0/legalcode" target="_blank" rel="noreferrer">
              Creative Commons Attribution 4.0 International License
            </a>
            .
          </p>
          {open5e ? (
            <div className="mt-4 text-sm leading-relaxed text-[var(--ink-dim)]">
              <p>Other books a table can switch on:</p>
              <ul className="mt-2 list-disc pl-5">
                {open5e.sources.map((source) => (
                  <li key={source.key}>
                    {source.name} by {source.publisher}. {source.licence}. Edition {source.edition}.
                    {source.notice ? ` ${source.notice}` : ""}
                  </li>
                ))}
              </ul>
              <h3 className="mt-6 text-lg font-semibold text-[var(--ink)]">Open Game License 1.0a</h3>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-sm">{open5e.ogl}</pre>
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--ink-dim)]">Loading source credits…</p>
          )}
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-semibold">Music</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-dim)]">
            Scene loops are public domain (CC0) from OpenGameArt. Orchestra tracks are by Of Far Different Nature, licensed
            CC BY 4.0. Full notes are in the music credits file.
          </p>
          <p className="mt-2 text-sm">
            <a className="underline" href="/music/CREDITS.txt">
              OpenGameArt credits
            </a>
          </p>
          {manifest ? (
            <div className="mt-4 text-sm leading-relaxed text-[var(--ink-dim)]">
              <p>{manifest.credit}</p>
              <p className="mt-2">
                Licence:{" "}
                <a className="underline" href={manifest.licenceUrl} target="_blank" rel="noreferrer">
                  {manifest.licence}
                </a>
                . Tracks play whole and unedited.
              </p>
              <ul className="mt-3 list-disc pl-5">
                {manifest.tracks.map((track) => (
                  <li key={track.id}>
                    {track.credit}.{" "}
                    <a className="underline" href={track.sourcePage} target="_blank" rel="noreferrer">
                      tabletopaudio.com
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-sm text-[var(--ink-dim)]">Loading Tabletop Audio credits…</p>
          )}
        </section>
      </main>
      {marketing ? <SiteFooter /> : null}
    </MotionPage>
  );
}
