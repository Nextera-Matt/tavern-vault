"use client";

import { useState } from "react";
import { D20 } from "@/components/D20";
import { SiteFooter, SiteHeader, usePlayHref } from "@/components/SiteChrome";

const FEATURES = [
  {
    title: "The sheet",
    body: "Build a character step by step, or start from a premade. Level up one step at a time. Edits save as you go, and older versions stay recoverable.",
  },
  {
    title: "The table",
    body: "Hit points, armour class, conditions and the dice log, live for the whole party. Initiative runs as one encounter, highest roll first.",
  },
  {
    title: "The map",
    body: "Square-grid scenes, tokens, pins, and fog the GM reveals as you explore. NPC stat blocks and secret rolls stay on the GM's side of the screen.",
  },
  {
    title: "The call",
    body: "Voice and video in the same tab, with background blur. The GM can play tavern, dungeon and battle music into the room.",
  },
  {
    title: "The rules",
    body: "A compendium of SRD 5.2.1 spells, gear and class tables, one click from any sheet.",
  },
] as const;

const STEPS = [
  {
    title: "Make an account",
    body: "You need the server's signup code. It only lets you in; it isn't a campaign.",
    hosted: true,
  },
  {
    title: "Join a table",
    body: "Your GM starts a session and sends you its invite code. Enter it in your vault. One account can sit at several tables.",
    hosted: false,
  },
  {
    title: "Bring a character",
    body: "Build one, start from a premade, or import a Roll20 2024 sheet. The party can read it. Only you can change it.",
    hosted: false,
    link: { href: "/roll20-import/", label: "How Roll20 import works" },
  },
] as const;

export function MarketingPage() {
  const play = usePlayHref();

  return (
    <div className="site">
      <SiteHeader play={play} />

      <main>
        <section className="site-hero">
          <div className="site-hero-copy">
            <h1 className="display-name site-headline">Sit down. The sheet, the map and the dice are already here.</h1>
            <p className="site-lead">
              Tavern Vault is a virtual tabletop for playing 5e online with your group. It keeps every character you
              play, then opens one live table for the session: hit points, battle map, initiative and the call.
            </p>
            <div className="site-hero-actions">
              <a className="btn btn-primary site-cta" href={play}>
                Open the table
              </a>
              <a className="btn site-cta" href="/self-hosting/">
                Host your own
              </a>
            </div>
          </div>
          <TableSlice />
        </section>

        <section className="site-section" aria-labelledby="features-title">
          <h2 id="features-title" className="display-name site-section-title">
            One tab for the whole session.
          </h2>
          <dl className="site-features">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="site-feature">
                <dt className="display-name">{feature.title}</dt>
                <dd>{feature.body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="site-section" id="start" aria-labelledby="start-title">
          <h2 id="start-title" className="display-name site-section-title">
            Two codes, and they aren&rsquo;t the same thing.
          </h2>
          <ol className="site-steps">
            {STEPS.map((step, i) => (
              <li key={step.title} className="site-step">
                <span className="site-step-num display-name" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3 className="site-step-title">{step.title}</h3>
                  <p>{step.body}</p>
                  {step.hosted ? (
                    <p className="site-step-note">
                      For the table on this site, email{" "}
                      <a href="mailto:innkeeper@tavernvault.co.uk">innkeeper@tavernvault.co.uk</a> for the code.
                    </p>
                  ) : null}
                  {"link" in step ? (
                    <p className="site-step-note">
                      <a href={step.link.href}>{step.link.label}</a>
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="site-section site-split" id="roll20" aria-labelledby="roll20-title">
          <h2 id="roll20-title" className="display-name site-section-title">
            Coming from Roll20?
          </h2>
          <p className="site-lead">
            Bring your character with you. Print your Roll20 D&amp;D 2024 sheet to PDF, import it at your new table, and
            it arrives with its abilities, skills, features, gear and backstory. The file is read in your browser.
          </p>
          <a className="btn btn-primary site-cta" href="/roll20-import/">
            How to bring your Roll20 character
          </a>
        </section>

        <section className="site-section site-split" id="host" aria-labelledby="host-title">
          <h2 id="host-title" className="display-name site-section-title">
            Host your own.
          </h2>
          <p className="site-lead">
            Tavern Vault is self-hosted too. The same software runs on a laptop for one night, or on a small server
            for a long campaign. You need
            Node, a signup code of your own and a session secret. The database is one SQLite file, and voice relay is
            optional.
          </p>
          <a className="btn btn-primary site-cta" href="/self-hosting/">
            Read the self-hosting guide
          </a>{" "}
          <a className="btn site-cta" href="https://github.com/Nextera-Matt/tavern-vault" rel="noreferrer">
            Get the code on GitHub
          </a>
          <p className="site-host-note">
            Bugs go to <a href="mailto:questboard@tavernvault.co.uk">questboard@tavernvault.co.uk</a>, and security
            problems to <a href="mailto:warden@tavernvault.co.uk">warden@tavernvault.co.uk</a>.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

type LogEntry = { id: number; who: string; what: string; total: string; tone?: "crit" | "fumble" | "secret" };

const START_LOG: LogEntry[] = [
  { id: 1, who: "Bryn", what: "Athletics", total: "14" },
  { id: 2, who: "GM", what: "Rolled in secret", total: "?", tone: "secret" },
];

const ORDER = [
  { name: "Caelric", init: 19, hp: 8, max: 8, foe: false, note: "" },
  { name: "Ghoul", init: 15, hp: 13, max: 22, foe: true, note: "Prone" },
  { name: "Bryn", init: 12, hp: 9, max: 12, foe: false, note: "" },
  { name: "Wren", init: 8, hp: 11, max: 11, foe: false, note: "" },
] as const;

// Grid cells (column, row) on an 8 × 5 map. Fog covers the last two columns: the GM hasn't revealed them yet.
const TOKENS = [
  { label: "C", col: 3, row: 3, foe: false, turn: true },
  { label: "B", col: 2, row: 2, foe: false, turn: false },
  { label: "W", col: 2, row: 4, foe: false, turn: false },
  { label: "G", col: 5, row: 2, foe: true, turn: false },
] as const;

/** A slice of a live session, built from the same parts as the app: initiative, the map with fog, and a
 *  dice log your own roll lands in. The only animation on the page, and only when the die is pressed. */
function TableSlice() {
  const [log, setLog] = useState<LogEntry[]>(START_LOG);
  const [next, setNext] = useState(3);

  function addRoll(face: number) {
    const tone = face === 20 ? "crit" : face === 1 ? "fumble" : undefined;
    setLog((entries) => [...entries.slice(-3), { id: next, who: "You", what: "d20", total: String(face), tone }]);
    setNext((n) => n + 1);
  }

  return (
    <figure className="site-slice">
      <header className="site-slice-head">
        <span className="display-name site-slice-name">The Sunless Barrow</span>
        <span className="site-slice-round">Round 2</span>
      </header>

      <div className="site-map" aria-hidden="true">
        {TOKENS.map((t) => (
          <span
            key={t.label}
            className={`site-token${t.foe ? " is-foe" : ""}${t.turn ? " is-turn" : ""}`}
            style={{ gridColumn: t.col, gridRow: t.row }}
          >
            {t.label}
          </span>
        ))}
        <span className="site-fog" />
      </div>

      <div className="site-slice-panels">
        <div>
          <p className="site-slice-label">Initiative</p>
          <ol className="site-order">
            {ORDER.map((c, i) => (
              <li key={c.name} className={i === 0 ? "is-turn" : undefined}>
                <span className="site-order-init">{c.init}</span>
                <span className="site-order-name">
                  {c.name}
                  {c.note ? <span className="site-order-note"> {c.note}</span> : null}
                </span>
                <span className="site-order-hp">
                  {c.hp}/{c.max}
                </span>
                <span className={`site-hp${c.foe ? " is-foe" : ""}`} aria-hidden="true">
                  <span style={{ width: `${(c.hp / c.max) * 100}%` }} />
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="site-log">
          <p className="site-slice-label">Dice log</p>
          <ul className="site-log-list">
            {log.map((e) => (
              <li key={e.id} className={e.tone ? `is-${e.tone}` : undefined}>
                <span>
                  <strong>{e.who}</strong> {e.what}
                </span>
                <span className="site-log-total">{e.total}</span>
              </li>
            ))}
          </ul>
          <div className="site-log-roll">
            <D20 className="site-die" onResult={addRoll} />
            <span className="site-log-hint">Press the die to roll.</span>
          </div>
        </div>
      </div>
      <figcaption className="sr-only">
        A session in progress: four in the initiative order, a battle map with part of it under fog, and a dice log.
        Press the d20 to add your own roll.
      </figcaption>
    </figure>
  );
}
