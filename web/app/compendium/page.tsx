"use client";

import { useEffect, useMemo, useState } from "react";
import { MotionPage } from "@/components/Motion";
import { TopBar } from "@/components/TopBar";
import { loadContent, loadReaderSources, sourceLabel } from "@/lib/content";
import { dndBeyondSearchUrl } from "@/lib/dndbeyond";
import type { SrdEquipment, SrdGear, SrdItem, SrdSpell } from "@/lib/types";

function formatMarkdownish(s: string): string {
  const d = document.createElement("div");
  d.textContent = s;
  return d.innerHTML
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/_(.+?)_/g, "<em>$1</em>")
    .replace(/\n\n/g, "<br><br>")
    .replace(/\n/g, "<br>");
}

type Tab = "spells" | "items" | "weapons" | "armor" | "gear";

export default function CompendiumPage() {
  const [spells, setSpells] = useState<SrdSpell[]>([]);
  const [items, setItems] = useState<SrdItem[]>([]);
  const [equipment, setEquipment] = useState<SrdEquipment[]>([]);
  const [tab, setTab] = useState<Tab>("spells");
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const [cls, setCls] = useState("");
  const [rarity, setRarity] = useState("");
  const [gearCategory, setGearCategory] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      loadReaderSources().then((sources) => loadContent(sources)),
      fetch("/data/srd-equipment.json").then((r) => r.json() as Promise<SrdEquipment[]>),
    ]).then(([content, e]) => {
      setSpells(content.spells);
      setItems(content.items);
      setEquipment(e);
    }).catch((err: unknown) => {
      console.error("Could not load the compendium", { message: err instanceof Error ? err.message : String(err) });
    });
  }, []);

  const levels = useMemo(() => [...new Set(spells.map((s) => s.level))].sort((a, b) => a - b), [spells]);
  const classes = useMemo(() => [...new Set(spells.flatMap((s) => s.classes))].sort(), [spells]);
  const rarities = useMemo(() => {
    const order = ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Artifact"];
    return [...new Set(items.map((i) => i.rarity).filter(Boolean))].sort(
      (a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99),
    );
  }, [items]);

  const gearCategories = useMemo(
    () => [...new Set(equipment.filter((entry): entry is SrdGear => entry.kind === "gear").map((entry) => entry.category))].sort(),
    [equipment],
  );

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (tab === "spells") {
      return spells.filter(
        (s) =>
          (!needle || s.name.toLowerCase().includes(needle)) &&
          (level === "" || s.level === Number(level)) &&
          (cls === "" || s.classes.includes(cls)),
      );
    }
    if (tab === "items") {
      return items.filter(
        (i) => (!needle || i.name.toLowerCase().includes(needle)) && (rarity === "" || i.rarity === rarity),
      );
    }
    return equipment.filter((entry) => {
      if (tab === "weapons" && entry.kind !== "weapon") return false;
      if (tab === "armor" && entry.kind !== "armor") return false;
      if (tab === "gear" && entry.kind !== "gear") return false;
      if (tab === "gear" && gearCategory && entry.kind === "gear" && entry.category !== gearCategory) return false;
      return !needle || entry.name.toLowerCase().includes(needle);
    });
  }, [tab, spells, items, equipment, q, level, cls, rarity, gearCategory]);

  return (
    <MotionPage>
      <TopBar backHref="/vault/" backLabel="My Vault" />
      <main className="mx-auto max-w-[1120px] px-6 py-8 pb-16">
        <h1 className="display-name text-4xl">Compendium</h1>
        <p className="mb-6 text-sm text-[var(--ink-dim)]">Spells, magic items, weapons, armor, and gear from the SRD 5.2.1 and any extra sources your tables have switched on.</p>
        <div className="flex gap-2 mb-4 flex-wrap">
          {(["spells", "items", "weapons", "armor", "gear"] as const).map((name) => (
            <button key={name} type="button" className={`btn flex-1 ${tab === name ? "btn-primary" : ""}`} onClick={() => { setTab(name); setQ(""); setOpen(null); }}>
              {name === "items" ? "Magic Items" : name[0].toUpperCase() + name.slice(1)}
            </button>
          ))}
        </div>
        <input
          className="field-input mb-3"
          placeholder="Search by name…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {tab === "gear" ? (
          <div className="flex gap-2 mb-4">
            <select className="bg-[var(--bg-raised)] border border-[var(--hairline)] px-2 py-1 text-sm" value={gearCategory} onChange={(e) => setGearCategory(e.target.value)}>
              <option value="">Any gear</option>
              {gearCategories.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
        ) : null}
        {tab === "spells" ? (
          <div className="flex gap-2 flex-wrap mb-4">
            <select aria-label="Spell level" className="bg-[var(--bg-raised)] border border-[var(--hairline)] px-2 py-1 text-sm" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="">Any level</option>
              {levels.map((l) => (
                <option key={l} value={l}>
                  {l === 0 ? "Cantrip" : `Level ${l}`}
                </option>
              ))}
            </select>
            <select aria-label="Class" className="bg-[var(--bg-raised)] border border-[var(--hairline)] px-2 py-1 text-sm" value={cls} onChange={(e) => setCls(e.target.value)}>
              <option value="">Any class</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        ) : tab === "items" ? (
          <div className="flex gap-2 mb-4">
            <select className="bg-[var(--bg-raised)] border border-[var(--hairline)] px-2 py-1 text-sm" value={rarity} onChange={(e) => setRarity(e.target.value)}>
              <option value="">Any rarity</option>
              {rarities.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <p className="text-[var(--ink-dim)] text-sm mb-4">
          {list.length} result{list.length === 1 ? "" : "s"}
        </p>
        {list.length === 0 ? (
          <p className="text-center italic text-[var(--ink-dim)] py-8">
            Nothing matches.
            {q.trim() && (tab === "spells" || tab === "items") ? (
              <>
                {" "}
                <a
                  className="underline"
                  href={dndBeyondSearchUrl(tab === "spells" ? "spell" : "item", q) || undefined}
                  target="_blank"
                  rel="noreferrer"
                >
                  Look it up on D&D Beyond
                </a>
              </>
            ) : null}
          </p>
        ) : null}
        {tab === "spells"
          ? (list as SrdSpell[]).map((s) => (
              <article key={`${s.source?.key || "srd"}-${s.name}`} className="surface mb-2">
                <button type="button" className="w-full text-left px-4 py-3 flex justify-between" onClick={() => setOpen(open === `${s.source?.key || "srd"}-${s.name}` ? null : `${s.source?.key || "srd"}-${s.name}`)}>
                  <span className="font-semibold">{s.name}</span>
                  <span className="text-sm text-[var(--ink-dim)]">
                    {s.level === 0 ? "Cantrip" : `Lvl ${s.level}`} · {s.school}
                    {s.source ? ` · ${sourceLabel(s.source)}` : ""}
                  </span>
                </button>
                {open === `${s.source?.key || "srd"}-${s.name}` ? (
                  <div className="px-4 pb-4 border-t border-dotted border-[var(--hairline)] pt-3">
                    <p className="text-xs text-[var(--ink-dim)] mb-2">
                      <b className="text-[var(--accent-dim)]">Casting Time:</b> {s.castingTime} · <b className="text-[var(--accent-dim)]">Range:</b> {s.range}
                      <br />
                      <b className="text-[var(--accent-dim)]">Components:</b> {s.components} · <b className="text-[var(--accent-dim)]">Duration:</b> {s.duration}
                      <br />
                      <b className="text-[var(--accent-dim)]">Classes:</b> {s.classes.join(", ")}
                    </p>
                    <div className="text-base" dangerouslySetInnerHTML={{ __html: formatMarkdownish(s.description) }} />
                  </div>
                ) : null}
              </article>
            ))
          : tab === "items"
          ? (list as SrdItem[]).map((it) => (
              <article key={`${it.source?.key || "srd"}-${it.name}`} className="surface mb-2">
                <button type="button" className="w-full text-left px-4 py-3 flex justify-between" onClick={() => setOpen(open === `${it.source?.key || "srd"}-${it.name}` ? null : `${it.source?.key || "srd"}-${it.name}`)}>
                  <span className="font-semibold">{it.name}</span>
                  <span className="text-sm text-[var(--ink-dim)]">
                    {it.rarity}
                    {it.requiresAttunement ? " · Attunement" : ""}
                    {it.source ? ` · ${sourceLabel(it.source)}` : ""}
                  </span>
                </button>
                {open === `${it.source?.key || "srd"}-${it.name}` ? (
                  <div className="px-4 pb-4 border-t border-dotted border-[var(--hairline)] pt-3">
                    <p className="text-xs text-[var(--ink-dim)] mb-2">
                      <b className="text-[var(--accent-dim)]">Type:</b> {it.type} · <b className="text-[var(--accent-dim)]">Rarity:</b> {it.rarity}
                      {it.requiresAttunement ? " (requires attunement)" : ""}
                    </p>
                    <div className="text-base" dangerouslySetInnerHTML={{ __html: formatMarkdownish(it.description) }} />
                  </div>
                ) : null}
              </article>
            ))
          : (list as SrdEquipment[]).map((entry) => (
              <article key={`${entry.kind}-${entry.name}`} className="surface mb-2">
                <button type="button" className="w-full text-left px-4 py-3 flex justify-between gap-3" onClick={() => setOpen(open === entry.name ? null : entry.name)}>
                  <span className="font-semibold">{entry.name}</span>
                  <span className="text-sm text-[var(--ink-dim)] text-right">
                    {entry.kind === "weapon" ? `${entry.category} ${entry.range}` : entry.kind === "armor" ? entry.category : entry.category}
                  </span>
                </button>
                {open === entry.name ? (
                  <div className="px-4 pb-4 border-t border-dotted border-[var(--hairline)] pt-3">
                    <p className="text-xs text-[var(--ink-dim)] mb-2">
                      {entry.kind === "weapon" ? (
                        <>
                          <b className="text-[var(--accent-dim)]">Damage:</b> {entry.damage || "—"} · <b className="text-[var(--accent-dim)]">Properties:</b> {entry.properties || "—"}
                          <br />
                          <b className="text-[var(--accent-dim)]">Mastery:</b> {entry.mastery || "—"} · <b className="text-[var(--accent-dim)]">Cost:</b> {entry.cost || "—"} · <b className="text-[var(--accent-dim)]">Weight:</b> {entry.weight || "—"}
                        </>
                      ) : null}
                      {entry.kind === "armor" ? (
                        <>
                          <b className="text-[var(--accent-dim)]">AC:</b> {entry.ac || "—"} · <b className="text-[var(--accent-dim)]">Strength:</b> {entry.strength || "—"} · <b className="text-[var(--accent-dim)]">Stealth:</b> {entry.stealth || "—"}
                          <br />
                          <b className="text-[var(--accent-dim)]">Cost:</b> {entry.cost || "—"} · <b className="text-[var(--accent-dim)]">Weight:</b> {entry.weight || "—"}
                        </>
                      ) : null}
                      {entry.kind === "gear" ? (
                        <>
                          <b className="text-[var(--accent-dim)]">Cost:</b> {entry.cost || "—"} · <b className="text-[var(--accent-dim)]">Weight:</b> {entry.weight || "—"}
                        </>
                      ) : null}
                    </p>
                    {entry.description ? <div className="text-base" dangerouslySetInnerHTML={{ __html: formatMarkdownish(entry.description) }} /> : null}
                  </div>
                ) : null}
              </article>
            ))}
        <p className="mt-12 pt-6 border-t border-[var(--hairline)] text-xs text-[var(--ink-dim)] leading-relaxed">
          This work includes material from the System Reference Document 5.2.1 (&quot;SRD 5.2.1&quot;) by Wizards of the Coast LLC, available at{" "}
          <a className="text-[var(--ink-dim)] underline" href="https://www.dndbeyond.com/srd" target="_blank" rel="noreferrer">
            dndbeyond.com/srd
          </a>
          . The SRD 5.2.1 is licensed under the{" "}
          <a className="text-[var(--ink-dim)] underline" href="https://creativecommons.org/licenses/by/4.0/legalcode" target="_blank" rel="noreferrer">
            Creative Commons Attribution 4.0 International License
          </a>
          .{" "}
          <a className="text-[var(--veil)] underline" href="/legal/">
            Credits and licences
          </a>
          .
        </p>
      </main>
    </MotionPage>
  );
}
