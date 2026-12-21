import test from "node:test";
import assert from "node:assert/strict";
import { beyondLookupName, dndBeyondSearchUrl } from "../web/lib/dndbeyond.ts";

test("empty lookup names produce no D&D Beyond URL", () => {
  assert.equal(beyondLookupName("   "), "");
  assert.equal(dndBeyondSearchUrl("spell", ""), null);
  assert.equal(dndBeyondSearchUrl("item", "  "), null);
});

test("spells and monsters keep the listing search, with sheet notes removed", () => {
  assert.equal(
    dndBeyondSearchUrl("spell", "Toll the Dead"),
    "https://www.dndbeyond.com/spells?filter-search=Toll%20the%20Dead",
  );
  assert.equal(
    dndBeyondSearchUrl("spell", "Absorb Elements — wand"),
    "https://www.dndbeyond.com/spells?filter-search=Absorb%20Elements",
  );
  assert.equal(
    dndBeyondSearchUrl("monster", "Beholder (lair notes)"),
    "https://www.dndbeyond.com/monsters?filter-search=Beholder",
  );
  assert.equal(
    dndBeyondSearchUrl("monster", "Goblin Boss (Variant)"),
    "https://www.dndbeyond.com/monsters?filter-search=Goblin%20Boss%20(Variant)",
  );
});

test("features, subclasses, and mixed gear use site search", () => {
  assert.equal(
    dndBeyondSearchUrl("feature", "Arcane Recovery"),
    "https://www.dndbeyond.com/search?q=Arcane%20Recovery",
  );
  assert.equal(
    dndBeyondSearchUrl("subclass", "Warrior of Shadow"),
    "https://www.dndbeyond.com/search?q=Warrior%20of%20Shadow",
  );
  assert.equal(
    dndBeyondSearchUrl("item", "Moonblade"),
    "https://www.dndbeyond.com/search?q=Moonblade",
  );
});

test("feature titles drop background notes and keep a class list qualifier", () => {
  assert.equal(beyondLookupName("Magic Initiate (Cleric) — Acolyte", "feature"), "Magic Initiate (Cleric)");
  assert.equal(beyondLookupName("Magic Initiate (Wizard)", "feature"), "Magic Initiate (Wizard)");
  assert.equal(
    beyondLookupName("Darkvision, Fey Ancestry, Keen Senses (Perception), Trance", "feature"),
    "Darkvision",
  );
  assert.equal(beyondLookupName("Keen Senses (Perception)", "feature"), "Keen Senses");
});

test("item names drop loot notes and keep an official parenthetical", () => {
  assert.equal(beyondLookupName("A book (history)", "item"), "book");
  assert.equal(beyondLookupName("Arcane Focus — crystal", "item"), "Arcane Focus");
  assert.equal(beyondLookupName("Silver locket (25 gp)", "item"), "Silver locket");
  assert.equal(
    beyondLookupName("Ring of Mind Shielding (uncommon, requires attunement; thoughts stay private)", "item"),
    "Ring of Mind Shielding",
  );
  assert.equal(beyondLookupName("Armor of Resistance (Cold)", "item"), "Armor of Resistance (Cold)");
  assert.equal(
    dndBeyondSearchUrl("item", "Jewelry box (75 gp)"),
    "https://www.dndbeyond.com/search?q=Jewelry%20box",
  );
});

test("lookup names drop markup and control characters before they reach a URL", () => {
  assert.equal(beyondLookupName("<b>Fireball</b>", "spell"), "Fireball");
  assert.equal(beyondLookupName("Fireball\u0000", "spell"), "Fireball");
  assert.equal(
    dndBeyondSearchUrl("spell", "  Fireball  "),
    "https://www.dndbeyond.com/spells?filter-search=Fireball",
  );
});
