"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MotionPage } from "@/components/Motion";
import { TopBar } from "@/components/TopBar";
import { ApiError, api } from "@/lib/api";
import type { AbilityKey } from "@/lib/classes";
import {
  applyPremadeEdits,
  buildPremadeSheet,
  classCantripChoices,
  classPreparedChoices,
  classSkillChoices,
  editsFromSheet,
  premadeById,
  premadeCatalog,
  premadeClassName,
  premadeSpeciesName,
  suggestedPremadeHp,
  type PremadeEdits,
  type PremadeSpec,
} from "@/lib/premades";
import { LANGUAGE_LIST } from "@/lib/sheet";
import { creationProfile } from "@/lib/creation";
import { backgroundById } from "@/lib/backgrounds";

const ABILITY_KEYS: AbilityKey[] = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];

function toggleName(list: string[], name: string, max: number): string[] {
  const has = list.some((item) => item.toLowerCase() === name.toLowerCase());
  if (has) return list.filter((item) => item.toLowerCase() !== name.toLowerCase());
  if (list.length >= max) return list;
  return [...list, name];
}

function PremadesInner() {
  const router = useRouter();
  const sessionId = useSearchParams().get("sessionId");
  const catalog = premadeCatalog();
  const [selectedId, setSelectedId] = useState(catalog[0]?.id || "");
  const spec = premadeById(selectedId) || catalog[0];
  const [edits, setEdits] = useState<PremadeEdits | null>(() => {
    if (!spec) return null;
    return editsFromSheet(spec, buildPremadeSheet(spec));
  });
  const [hpTouched, setHpTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const skillNeed = spec ? creationProfile(spec.classId)?.skillCount || 0 : 0;
  const cantripNeed = spec ? classByNeed(spec, "cantrips") : 0;
  const preparedNeed = spec ? classByNeed(spec, "prepared") : 0;
  const skillOptions = spec ? classSkillChoices(spec.classId) : [];
  const cantripOptions = spec ? classCantripChoices(spec.classId) : [];
  const preparedOptions = spec ? classPreparedChoices(spec.classId) : [];

  const preview = useMemo(() => {
    if (!spec || !edits) return null;
    return applyPremadeEdits(spec, edits);
  }, [spec, edits]);

  function choose(next: PremadeSpec) {
    setSelectedId(next.id);
    setEdits(editsFromSheet(next, buildPremadeSheet(next)));
    setHpTouched(false);
    setError("");
  }

  function patchEdits(mutator: (draft: PremadeEdits) => void) {
    setEdits((current) => {
      if (!current || !spec) return current;
      const next = {
        ...current,
        scores: { ...current.scores },
        classSkills: [...current.classSkills],
        cantrips: [...current.cantrips],
        prepared: [...current.prepared],
        languages: [...current.languages],
      };
      mutator(next);
      if (!hpTouched) next.hpMax = suggestedPremadeHp(spec, next.scores);
      return next;
    });
  }

  async function create() {
    if (!sessionId) {
      setError("No session specified. Go back to a session and start a premade from there.");
      return;
    }
    if (!spec || !edits) return;
    if (edits.classSkills.length !== skillNeed) {
      setError(`Pick ${skillNeed} class skills before creating this character.`);
      return;
    }
    if (cantripNeed > 0 && edits.cantrips.length !== cantripNeed) {
      setError(`Pick ${cantripNeed} class cantrips before creating this character.`);
      return;
    }
    if (preparedNeed > 0 && edits.prepared.length !== preparedNeed) {
      setError(`Pick ${preparedNeed} prepared spells before creating this character.`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const created = await api<{ id: number }>("/api/characters", {
        method: "POST",
        body: JSON.stringify({ sessionId }),
      });
      const sheet = applyPremadeEdits(spec, edits);
      try {
        await api(`/api/characters/${created.id}`, { method: "PUT", body: JSON.stringify(sheet) });
      } catch (err) {
        console.error("Premade character was created, but the sheet failed to save", {
          characterId: created.id,
          premadeId: spec.id,
          message: err instanceof Error ? err.message : String(err),
        });
        setError("The character was created, but the premade sheet failed to save. Open it and finish the sheet by hand.");
        router.push(`/sheet/?id=${created.id}`);
        return;
      }
      router.push(`/sheet/?id=${created.id}`);
    } catch (err) {
      console.error("Could not create a premade character", {
        premadeId: spec.id,
        message: err instanceof Error ? err.message : String(err),
      });
      setError(err instanceof ApiError ? err.message : "Could not create the character.");
    } finally {
      setBusy(false);
    }
  }

  if (!spec || !edits) {
    return <p className="text-center text-[var(--danger)] py-20">No premade characters are available.</p>;
  }

  return (
    <MotionPage>
      <TopBar backHref={sessionId ? `/session/?id=${sessionId}` : "/vault/"} backLabel={sessionId ? "Session" : "My Vault"} />
      <main className="mx-auto max-w-[1080px] px-6 pb-16 pt-10">
        <h1 className="display-name text-4xl">Start from a premade</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--ink-dim)]">
          These are finished level-1 sheets built from the SRD options already in the vault. Change the name, scores, skills, spells, languages, hit points, or story here. After you create the character, the sheet stays fully editable.
        </p>
        {!sessionId ? (
          <p className="mt-4 text-sm text-[var(--danger)]">Open this page from a session so the character has a table to join.</p>
        ) : null}

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
          <div className="grid gap-2 content-start">
            {catalog.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`pick-card${entry.id === spec.id ? " is-selected" : ""}`}
                aria-pressed={entry.id === spec.id}
                onClick={() => choose(entry)}
              >
                <span className="pick-kicker">{premadeClassName(entry)}</span>
                <span>{entry.name}</span>
                <span className="pick-note">{premadeSpeciesName(entry)} · {backgroundById(entry.backgroundId)?.name || entry.backgroundId}</span>
              </button>
            ))}
          </div>

          <section className="surface premade-form p-5">
            <h2 className="display-name text-3xl">{edits.charName || spec.name}</h2>
            <p className="mt-1 text-sm text-[var(--ink-dim)]">
              {premadeSpeciesName(spec)} {premadeClassName(spec)}. Level 1. You can keep editing after the sheet opens.
            </p>

            <label className="mt-5 block">
              <span className="label">Name</span>
              <input
                className="field-input mt-1"
                value={edits.charName}
                maxLength={80}
                onChange={(event) => patchEdits((draft) => { draft.charName = event.target.value; })}
              />
            </label>

            <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-6">
              {ABILITY_KEYS.map((key) => (
                <label key={key} className="block">
                  <span className="label">{key}</span>
                  <input
                    className="field-input mt-1 text-center"
                    type="number"
                    min={1}
                    max={30}
                    value={edits.scores[key]}
                    onChange={(event) => patchEdits((draft) => { draft.scores[key] = Number(event.target.value); })}
                  />
                </label>
              ))}
            </div>

            <label className="mt-5 block">
              <span className="label">Hit points</span>
              <input
                className="field-input mt-1 w-28"
                type="number"
                min={1}
                max={999}
                value={edits.hpMax}
                onChange={(event) => {
                  setHpTouched(true);
                  patchEdits((draft) => { draft.hpMax = Number(event.target.value); });
                }}
              />
            </label>

            <fieldset className="mt-5">
              <legend className="label">Class skills ({edits.classSkills.length} of {skillNeed})</legend>
              <div className="chip-row mt-2">
                {skillOptions.map((name) => {
                  const checked = edits.classSkills.some((item) => item.toLowerCase() === name.toLowerCase());
                  return (
                    <button
                      key={name}
                      type="button"
                      className="pick-chip"
                      aria-pressed={checked}
                      onClick={() => patchEdits((draft) => { draft.classSkills = toggleName(draft.classSkills, name, skillNeed); })}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {cantripNeed > 0 ? (
              <fieldset className="mt-5">
                <legend className="label">Class cantrips ({edits.cantrips.length} of {cantripNeed})</legend>
                <div className="chip-row mt-2">
                  {cantripOptions.map((name) => {
                    const checked = edits.cantrips.some((item) => item.toLowerCase() === name.toLowerCase());
                    return (
                      <button
                        key={name}
                        type="button"
                        className="pick-chip"
                        aria-pressed={checked}
                        onClick={() => patchEdits((draft) => { draft.cantrips = toggleName(draft.cantrips, name, cantripNeed); })}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            {preparedNeed > 0 ? (
              <fieldset className="mt-5">
                <legend className="label">Prepared spells ({edits.prepared.length} of {preparedNeed})</legend>
                <div className="chip-row mt-2">
                  {preparedOptions.map((name) => {
                    const checked = edits.prepared.some((item) => item.toLowerCase() === name.toLowerCase());
                    return (
                      <button
                        key={name}
                        type="button"
                        className="pick-chip"
                        aria-pressed={checked}
                        onClick={() => patchEdits((draft) => { draft.prepared = toggleName(draft.prepared, name, preparedNeed); })}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            <fieldset className="mt-5">
              <legend className="label">Languages besides Common</legend>
              <div className="chip-row mt-2">
                {LANGUAGE_LIST.filter((name) => name !== "Common").map((name) => {
                  const checked = edits.languages.some((item) => item.toLowerCase() === name.toLowerCase());
                  return (
                    <button
                      key={name}
                      type="button"
                      className="pick-chip"
                      aria-pressed={checked}
                      onClick={() => patchEdits((draft) => {
                        draft.languages = checked
                          ? draft.languages.filter((item) => item.toLowerCase() !== name.toLowerCase())
                          : [...draft.languages, name];
                      })}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label className="mt-5 block">
              <span className="label">Story</span>
              <textarea
                className="field-input mt-1 min-h-[6rem]"
                value={edits.story}
                onChange={(event) => patchEdits((draft) => { draft.story = event.target.value; })}
              />
            </label>

            {preview ? (
              <p className="mt-4 text-sm text-[var(--ink-dim)]">
                Preview: AC {preview.vitals.ac}, HP {preview.vitals.hpMax}, speed {preview.vitals.speed} feet, {preview.vitals.gold} GP.
              </p>
            ) : null}

            {error ? <p className="mt-3 text-sm text-[var(--danger)]" role="alert">{error}</p> : null}

            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" disabled={busy || !sessionId} onClick={() => void create()}>
                {busy ? "Creating…" : "Create and edit the sheet"}
              </button>
              <button type="button" className="btn" onClick={() => choose(spec)}>
                Reset this premade
              </button>
            </div>
          </section>
        </div>
      </main>
    </MotionPage>
  );
}

function classByNeed(spec: PremadeSpec, kind: "cantrips" | "prepared"): number {
  const sheet = buildPremadeSheet(spec);
  const tag = premadeClassName(spec).toLowerCase();
  const list = kind === "cantrips" ? sheet.cantrips : sheet.prepared;
  return list.filter((card) => (card.tag || "").trim().toLowerCase() === tag).length;
}

export default function PremadesPage() {
  return (
    <Suspense fallback={<p className="text-center py-20 text-[var(--ink-dim)]">Loading…</p>}>
      <PremadesInner />
    </Suspense>
  );
}
