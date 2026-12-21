export type BeyondKind = "spell" | "item" | "feature" | "subclass" | "monster";

const SITE_SEARCH = "https://www.dndbeyond.com/search";

/** Listing searches that still return results for a clean name. */
const LISTINGS: Partial<Record<BeyondKind, { path: string; param: string }>> = {
  spell: { path: "https://www.dndbeyond.com/spells", param: "filter-search" },
  monster: { path: "https://www.dndbeyond.com/monsters", param: "filter-search" },
};

const CLASS_LISTS = new Set([
  "artificer",
  "bard",
  "cleric",
  "druid",
  "paladin",
  "ranger",
  "sorcerer",
  "warlock",
  "wizard",
]);

const NOTE_WORDS = /\b(attunement|attuned|uncommon|common|rare|legendary|artifact|requires|gp|sp|cp|pp)\b/i;

/**
 * Turn a sheet label into a D&D Beyond query.
 * Sheet rows often append notes, quantities, or a background name after the rules name.
 */
export function beyondLookupName(name: string, kind: BeyondKind = "item"): string {
  let text = name
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001F]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";

  const noteCut = text.search(/\s+[—–-]\s+/);
  if (noteCut > 0) text = text.slice(0, noteCut).trim();

  if (kind === "feature" && text.includes(",")) {
    text = text.split(",")[0]?.trim() ?? text;
  }

  text = stripLookupParens(text, kind);

  if (kind === "item") {
    text = text.replace(/^(?:a|an|the)\s+/i, "").trim();
  }

  return text.slice(0, 120);
}

export function dndBeyondSearchUrl(kind: BeyondKind, name: string): string | null {
  const query = beyondLookupName(name, kind);
  if (!query) return null;
  const listing = LISTINGS[kind];
  if (listing) return `${listing.path}?${listing.param}=${encodeURIComponent(query)}`;
  return `${SITE_SEARCH}?q=${encodeURIComponent(query)}`;
}

function stripLookupParens(text: string, kind: BeyondKind): string {
  const open = text.indexOf("(");
  if (open <= 0) return text;
  const inside = text.slice(open + 1).replace(/\)\s*$/, "").trim();
  if (!inside) return text.slice(0, open).trim();
  if (kind === "feature" && CLASS_LISTS.has(inside.toLowerCase())) return text;
  if (kind !== "feature" && keepNameQualifier(inside)) return text;
  return text.slice(0, open).trim();
}

function keepNameQualifier(inside: string): boolean {
  if (isNoteParen(inside)) return false;
  return /^[A-Z0-9+]/.test(inside);
}

function isNoteParen(inside: string): boolean {
  if (/\d/.test(inside)) return true;
  if (NOTE_WORDS.test(inside)) return true;
  return inside.length > 32;
}
