import { api } from "@/lib/api";
import type { StatBlock } from "@/lib/monsters";
import type { SrdItem, SrdSpell } from "@/lib/types";

export const LIBRARY_KINDS = ["spell", "item", "monster", "subclass", "feature"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export type LibrarySpell = {
  level: number;
  school: string;
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  classes: string[];
  description: string;
};

export type LibraryItem = {
  type: string;
  rarity: string;
  requiresAttunement: boolean;
  description: string;
};

export type LibrarySubclassFeature = {
  level: number;
  name: string;
  description: string;
};

export type LibrarySubclass = {
  className: string;
  description: string;
  features: LibrarySubclassFeature[];
};

export type LibraryFeature = {
  className: string;
  level: number | null;
  description: string;
};

export type LibraryEntry = {
  id: number;
  kind: LibraryKind;
  name: string;
  data: LibrarySpell | LibraryItem | StatBlock | LibrarySubclass | LibraryFeature | null;
  authorId: number | null;
  authorName: string | null;
  updatedAt: string;
  canEdit: boolean;
};

export function isLibraryKind(value: string): value is LibraryKind {
  return (LIBRARY_KINDS as readonly string[]).includes(value);
}

export function loadLibrary(sessionId: string | number): Promise<LibraryEntry[]> {
  return api<{ entries: LibraryEntry[] }>(`/api/sessions/${sessionId}/library`).then((data) => data.entries);
}

export function librarySpell(entries: LibraryEntry[], name: string): (Omit<SrdSpell, "source"> & { source: string }) | null {
  const needle = name.trim().toLowerCase();
  if (!needle) return null;
  const entry = entries.find((item) => item.kind === "spell" && item.name.toLowerCase() === needle && item.data);
  if (!entry || !entry.data || !("castingTime" in entry.data)) return null;
  const spell = entry.data;
  return {
    name: entry.name,
    level: spell.level,
    school: spell.school,
    castingTime: spell.castingTime,
    range: spell.range,
    components: spell.components,
    duration: spell.duration,
    classes: spell.classes,
    description: spell.description,
    source: "This table",
  };
}

export function libraryItem(entries: LibraryEntry[], name: string): (Omit<SrdItem, "source"> & { source: string }) | null {
  const needle = name.trim().toLowerCase();
  if (!needle) return null;
  const entry = entries.find((item) => item.kind === "item" && item.name.toLowerCase() === needle && item.data);
  if (!entry || !entry.data || !("rarity" in entry.data) || !("description" in entry.data)) return null;
  const item = entry.data as LibraryItem;
  return {
    name: entry.name,
    type: item.type,
    rarity: item.rarity,
    requiresAttunement: item.requiresAttunement,
    description: item.description,
    source: "This table",
  };
}

export function libraryMonster(entries: LibraryEntry[], name: string): StatBlock | null {
  const needle = name.trim().toLowerCase();
  if (!needle) return null;
  const entry = entries.find((item) => item.kind === "monster" && item.name.toLowerCase() === needle && item.data);
  if (!entry || !entry.data || !("ac" in entry.data) || !("hp" in entry.data)) return null;
  return entry.data as StatBlock;
}

export function libraryMonsters(entries: LibraryEntry[]): StatBlock[] {
  return entries
    .filter((entry) => entry.kind === "monster" && entry.data && "ac" in entry.data)
    .map((entry) => entry.data as StatBlock);
}

export function librarySubclass(entries: LibraryEntry[], name: string): LibrarySubclass | null {
  const needle = name.trim().toLowerCase();
  if (!needle) return null;
  const entry = entries.find((item) => item.kind === "subclass" && item.name.toLowerCase() === needle && item.data);
  if (!entry || !entry.data || !("features" in entry.data)) return null;
  return entry.data as LibrarySubclass;
}

export function libraryFeature(entries: LibraryEntry[], name: string): LibraryFeature | null {
  const needle = name.trim().toLowerCase();
  if (!needle) return null;
  const entry = entries.find((item) => item.kind === "feature" && item.name.toLowerCase() === needle && item.data);
  if (!entry || !entry.data || !("description" in entry.data) || "features" in entry.data) return null;
  return entry.data as LibraryFeature;
}

export function librarySpellLine(spell: { castingTime: string; range: string; duration: string }): string {
  return [spell.castingTime, spell.range, spell.duration].filter(Boolean).join(" · ");
}
