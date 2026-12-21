import { api } from "@/lib/api";
import { loadSrdMonsters, type StatBlock } from "@/lib/monsters";
import { loadSrdSpells } from "@/lib/srd";
import type { ContentSource, SrdItem, SrdSpell } from "@/lib/types";

export const SRD_SOURCE: ContentSource = {
  key: "srd-2024",
  name: "SRD 5.2.1",
  publisher: "Wizards of the Coast",
  licence: "CC-BY-4.0",
  edition: "2024",
};

export type Open5eIndex = {
  sources: Array<ContentSource & { notice: string | null; counts: { spells: number; items: number; monsters: number } }>;
  ogl: string;
};

export type Open5eDocument = {
  source: ContentSource;
  notice: string | null;
  spells: SrdSpell[];
  items: SrdItem[];
  monsters: StatBlock[];
};

export type LoadedContent = {
  sources: ContentSource[];
  spells: SrdSpell[];
  items: SrdItem[];
  monsters: StatBlock[];
};

let indexRequest: Promise<Open5eIndex> | null = null;
const documentRequests = new Map<string, Promise<Open5eDocument>>();
let itemsRequest: Promise<SrdItem[]> | null = null;

function tagSrdSpell(spell: SrdSpell): SrdSpell {
  return { ...spell, source: spell.source || SRD_SOURCE };
}

function tagSrdItem(item: SrdItem): SrdItem {
  return { ...item, source: item.source || SRD_SOURCE };
}

function tagSrdMonster(monster: StatBlock): StatBlock {
  return { ...monster, source: monster.source || SRD_SOURCE };
}

export function sourceLabel(source: ContentSource | undefined): string {
  if (!source) return "";
  return `${source.name} · ${source.edition}`;
}

export function loadOpen5eIndex(): Promise<Open5eIndex> {
  if (!indexRequest) {
    indexRequest = fetch("/data/open5e-index.json")
      .then((response) => {
        if (!response.ok) throw new Error(`Open5e index request failed with ${response.status}`);
        return response.json() as Promise<Open5eIndex>;
      })
      .catch((err: unknown) => {
        indexRequest = null;
        throw err;
      });
  }
  return indexRequest;
}

function loadOpen5eDocument(key: string): Promise<Open5eDocument> {
  const existing = documentRequests.get(key);
  if (existing) return existing;
  const request = fetch(`/data/open5e-${key}.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`Open5e document ${key} failed with ${response.status}`);
      return response.json() as Promise<Open5eDocument>;
    })
    .catch((err: unknown) => {
      documentRequests.delete(key);
      throw err;
    });
  documentRequests.set(key, request);
  return request;
}

function loadSrdItems(): Promise<SrdItem[]> {
  if (!itemsRequest) {
    itemsRequest = fetch("/data/srd-items.json")
      .then((response) => {
        if (!response.ok) throw new Error(`SRD items request failed with ${response.status}`);
        return response.json() as Promise<SrdItem[]>;
      })
      .catch((err: unknown) => {
        itemsRequest = null;
        throw err;
      });
  }
  return itemsRequest;
}

export async function loadContent(sourceKeys: string[]): Promise<LoadedContent> {
  const extra = sourceKeys.filter((key) => key !== "srd-2024");
  const [spells, items, monsters, documents] = await Promise.all([
    loadSrdSpells(),
    loadSrdItems(),
    loadSrdMonsters(),
    Promise.all(
      extra.map((key) =>
        loadOpen5eDocument(key).catch((err: unknown) => {
          console.error("Could not load an Open5e document", { key, message: err instanceof Error ? err.message : String(err) });
          return null;
        }),
      ),
    ),
  ]);
  const loaded: LoadedContent = {
    sources: [SRD_SOURCE],
    spells: [...spells.values()].map(tagSrdSpell),
    items: items.map(tagSrdItem),
    monsters: monsters.map(tagSrdMonster),
  };
  for (const document of documents) {
    if (!document) continue;
    loaded.sources.push(document.source);
    loaded.spells.push(...document.spells);
    loaded.items.push(...document.items);
    loaded.monsters.push(...document.monsters);
  }
  return loaded;
}

export async function loadSessionSources(sessionId: string | number): Promise<string[]> {
  const session = await api<{ contentSources?: string[] }>(`/api/sessions/${sessionId}`);
  return session.contentSources && session.contentSources.length > 0 ? session.contentSources : ["srd-2024"];
}

export async function loadReaderSources(): Promise<string[]> {
  try {
    const data = await api<{ sources: string[] }>("/api/content-sources");
    return data.sources.length > 0 ? data.sources : ["srd-2024"];
  } catch (err) {
    console.error("Could not load the reader's enabled rules sources", {
      message: err instanceof Error ? err.message : String(err),
    });
    return ["srd-2024"];
  }
}

function exactName<T extends { name: string }>(rows: T[], name: string): T | undefined {
  const needle = name.trim().toLowerCase();
  if (!needle) return undefined;
  return rows.find((row) => row.name.toLowerCase() === needle);
}

/** Library matches win, then the SRD, then other enabled sources. */
export function findSpell(content: LoadedContent, name: string): SrdSpell | undefined {
  return exactName(content.spells, name);
}

export function findItem(content: LoadedContent, name: string): SrdItem | undefined {
  return exactName(content.items, name);
}

export function findMonster(content: LoadedContent, name: string): StatBlock | undefined {
  return exactName(content.monsters, name);
}

export function spellsNamed(content: LoadedContent, name: string): SrdSpell[] {
  const needle = name.trim().toLowerCase();
  if (!needle) return [];
  return content.spells.filter((spell) => spell.name.toLowerCase() === needle);
}
