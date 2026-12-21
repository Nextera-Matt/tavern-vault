import {
  choiceOptions,
  classById,
  featuresForLevel,
  highestSlotLevel,
  levelRow,
  spellsFromLists,
  type ChoiceDef,
  type ChoiceOption,
  type ClassDef,
  type ClassFeature,
  type ClassSpellRef,
} from "./classes";
import type { LoadedContent } from "./content";
import { sourceLabel } from "./content";
import type { LibraryEntry, LibraryFeature, LibrarySpell, LibrarySubclass } from "./library";

export type BuildSources = {
  library: LibraryEntry[];
  content: LoadedContent | null;
};

export type SourcedSpell = ClassSpellRef & { source: string };

const SRD_SPELL_SOURCE = "SRD 5.2.1";
const LIBRARY_SPELL_SOURCE = "This table";

function byLevelThenName(left: { level: number; name: string }, right: { level: number; name: string }): number {
  return left.level - right.level || left.name.localeCompare(right.name);
}

function sameName(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function classKeys(def: ClassDef): Set<string> {
  return new Set([def.id.toLowerCase(), def.name.toLowerCase()]);
}

function listsMatchClass(classes: string[], defs: ClassDef[]): boolean {
  const keys = new Set(defs.flatMap((def) => [...classKeys(def)]));
  return classes.some((name) => keys.has(name.trim().toLowerCase()));
}

function librarySpellData(entry: LibraryEntry): LibrarySpell | null {
  if (entry.kind !== "spell" || !entry.data || !("castingTime" in entry.data) || !("classes" in entry.data)) return null;
  return entry.data;
}

function librarySubclassData(entry: LibraryEntry): LibrarySubclass | null {
  if (entry.kind !== "subclass" || !entry.data || !("features" in entry.data) || !("className" in entry.data)) return null;
  return entry.data;
}

function libraryFeatureData(entry: LibraryEntry): LibraryFeature | null {
  if (entry.kind !== "feature" || !entry.data || !("description" in entry.data) || "features" in entry.data) return null;
  return entry.data as LibraryFeature;
}

function subclassFitsClass(className: string, def: ClassDef): boolean {
  const needle = className.trim().toLowerCase();
  if (!needle) return false;
  return classKeys(def).has(needle);
}

/** Spells the class builder may offer: library first, then extra enabled books, then the SRD class list. Shared names stay on the SRD. */
export function spellsForClassLists(
  listIds: string[],
  minLevel: number,
  maxLevel: number,
  exact: number | null,
  sources: BuildSources,
): SourcedSpell[] {
  const defs = listIds.map((id) => classById(id)).filter((def): def is ClassDef => Boolean(def));
  const seen = new Set<string>();
  const librarySpells: SourcedSpell[] = [];
  const sourceSpells: SourcedSpell[] = [];
  const srdSpells: SourcedSpell[] = [];

  function take(bucket: SourcedSpell[], spell: SourcedSpell) {
    if (exact != null && spell.level !== exact) return;
    if (exact == null && (spell.level < minLevel || spell.level > maxLevel)) return;
    const key = spell.name.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    bucket.push(spell);
  }

  for (const entry of sources.library) {
    const data = librarySpellData(entry);
    if (!data) continue;
    const tagged = data.classes.length > 0;
    if (tagged && !listsMatchClass(data.classes, defs)) continue;
    take(librarySpells, { name: entry.name, level: data.level, source: LIBRARY_SPELL_SOURCE });
  }

  for (const spell of spellsFromLists(listIds, minLevel, maxLevel, exact)) {
    take(srdSpells, { name: spell.name, level: spell.level, source: SRD_SPELL_SOURCE });
  }

  for (const spell of sources.content?.spells || []) {
    if (!spell.source || spell.source.key === "srd-2024") continue;
    if (!listsMatchClass(spell.classes || [], defs)) continue;
    take(sourceSpells, {
      name: spell.name,
      level: spell.level,
      source: sourceLabel(spell.source) || spell.source.name,
    });
  }

  return [...librarySpells.sort(byLevelThenName), ...sourceSpells.sort(byLevelThenName), ...srdSpells.sort(byLevelThenName)];
}

export function spellLevelFromSources(name: string, fallback: number, sources: BuildSources, listIds: string[] = []): number {
  const needle = name.trim().toLowerCase();
  if (!needle) return fallback;
  for (const entry of sources.library) {
    const data = librarySpellData(entry);
    if (data && sameName(entry.name, name)) return data.level;
  }
  for (const id of listIds) {
    const def = classById(id);
    const hit = def?.spells.find((spell) => spell.name.toLowerCase() === needle);
    if (hit) return hit.level;
  }
  const fromContent = sources.content?.spells.find((spell) => spell.name.toLowerCase() === needle);
  return fromContent ? fromContent.level : fallback;
}

export function wizardCantripsFromSources(sources: BuildSources, fallback: string[]): string[] {
  const names = spellsForClassLists(["wizard"], 0, 0, 0, sources).map((spell) => spell.name);
  return names.length > 0 ? names : fallback;
}

export function subclassOptionsFromSources(def: ClassDef, sources: BuildSources): ChoiceOption[] {
  const seen = new Set<string>();
  const options: ChoiceOption[] = [];
  for (const subclass of def.subclasses) {
    const key = subclass.name.toLowerCase();
    seen.add(key);
    options.push({
      name: subclass.name,
      detail: "Printed in the SRD.",
      minLevel: 1,
    });
  }
  for (const entry of sources.library) {
    const data = librarySubclassData(entry);
    if (!data || !subclassFitsClass(data.className, def)) continue;
    const key = entry.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({
      name: entry.name,
      detail: data.description.trim() || "This table",
      minLevel: 1,
    });
  }
  return options;
}

function librarySubclassFor(def: ClassDef, subclassName: string, library: LibraryEntry[]): { name: string; data: LibrarySubclass } | null {
  const needle = subclassName.trim().toLowerCase();
  if (!needle) return null;
  for (const entry of library) {
    const data = librarySubclassData(entry);
    if (!data || !sameName(entry.name, subclassName) || !subclassFitsClass(data.className, def)) continue;
    return { name: entry.name, data };
  }
  return null;
}

function featureLine(name: string, description: string): ClassFeature {
  const text = description.trim();
  return {
    name,
    nextStep: text || `Write "${name}" into your traits and use it when you play.`,
  };
}

/** Level features, using a table subclass when that is the one chosen. */
export function featuresForLevelFromSources(
  def: ClassDef,
  level: number,
  subclassName: string,
  sources: BuildSources,
): ClassFeature[] {
  const librarySubclass = librarySubclassFor(def, subclassName, sources.library);
  const row = levelRow(def, level);
  if (!row) return [];

  const shown: ClassFeature[] = [];
  if (librarySubclass) {
    const extra = librarySubclass.data.features.filter((feature) => feature.level === level);
    for (const feature of row.features) {
      if (/subclass/i.test(feature.name) && extra.length > 0) {
        shown.push(...extra.map((feature) => featureLine(feature.name, feature.description)));
        continue;
      }
      if (/subclass/i.test(feature.name)) continue;
      shown.push(feature);
    }
  } else {
    shown.push(...featuresForLevel(def, level, subclassName));
  }

  const seen = new Set(shown.map((feature) => feature.name.toLowerCase()));
  for (const entry of sources.library) {
    const data = libraryFeatureData(entry);
    if (!data || data.level !== level || !subclassFitsClass(data.className, def)) continue;
    if (seen.has(entry.name.toLowerCase())) continue;
    seen.add(entry.name.toLowerCase());
    shown.push(featureLine(entry.name, data.description));
  }
  return shown;
}

export function milestoneTextFromSources(def: ClassDef, level: number, subclassName: string, sources: BuildSources): string {
  return [1, 2]
    .map((step) => {
      const next = level + step;
      if (next > 20) return "";
      const names = featuresForLevelFromSources(def, next, subclassName, sources).map((feature) => feature.name);
      return `Level ${next}: ${names.length ? names.join(", ") : "no new class feature"}`;
    })
    .filter(Boolean)
    .join(". ");
}

function spellDetail(spell: SourcedSpell): string {
  const level = spell.level === 0 ? "Cantrip" : `Level ${spell.level}`;
  return spell.source === SRD_SPELL_SOURCE ? level : `${level} · ${spell.source}`;
}

export function spellSuggestions(pool: SourcedSpell[], limit = 8): SourcedSpell[] {
  const library = pool.filter((spell) => spell.source === LIBRARY_SPELL_SOURCE);
  const extra = pool.filter((spell) => spell.source !== LIBRARY_SPELL_SOURCE && spell.source !== SRD_SPELL_SOURCE);
  const srd = pool.filter((spell) => spell.source === SRD_SPELL_SOURCE);
  return [...library, ...extra, ...srd].slice(0, limit);
}

function spellsInChoiceWindow(def: ClassDef, choice: ChoiceDef, level: number, sources: BuildSources): SourcedSpell[] {
  const exact = choice.spellLevel ?? choice.spellLevelByGrant[String(level)] ?? null;
  const reached = Object.entries(choice.spellLevelByGrant)
    .filter(([grantLevel]) => Number(grantLevel) <= level)
    .map(([, spellLevel]) => spellLevel);
  const row = levelRow(def, level);
  const max = highestSlotLevel(row);
  const min = choice.id === "magicalDiscoveries" ? 0 : 1;
  const lists = choice.spellLists.length ? choice.spellLists : [def.id];
  if (reached.length > 0 && choice.spellLevel == null) {
    return reached.flatMap((spellLevel) => spellsForClassLists(lists, spellLevel, spellLevel, spellLevel, sources));
  }
  return spellsForClassLists(lists, exact == null ? min : exact, exact == null ? Math.max(max, min) : exact, exact, sources);
}

export function choiceOptionsFromSources(def: ClassDef, choice: ChoiceDef, level: number, sources: BuildSources): ChoiceOption[] {
  if (choice.storage === "subclass") return subclassOptionsFromSources(def, sources);
  if (choice.optionSource === "spells") {
    return spellsInChoiceWindow(def, choice, level, sources).map((spell) => ({
      name: spell.name,
      detail: spellDetail(spell),
      minLevel: 1,
    }));
  }
  return choiceOptions(def, choice, level);
}

export function subclassChoiceNote(choice: ChoiceDef, options: ChoiceOption[]): string {
  if (choice.storage !== "subclass") return choice.note || choice.label;
  const extra = options.filter((option) => option.detail !== "Printed in the SRD.").length;
  if (extra > 0) return "Pick the SRD subclass, or one this table added for this class. You can still type another name.";
  return choice.note || choice.label;
}
