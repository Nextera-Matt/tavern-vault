// srd.ts imports React and the equipment JSON, so this file stubs those
// loads and then calls the real srdEquipment matcher.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { beyondLookupName } from "../web/lib/dndbeyond.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "react") {
      return {
        url: "data:text/javascript,export function useEffect(){} export function useState(initial){return [initial,()=>{}]}",
        shortCircuit: true,
      };
    }
    if (specifier.startsWith(".") && !/\.(?:[cm]?js|json|ts)$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith(".json")) {
      return {
        format: "module",
        source: `export default ${readFileSync(new URL(url), "utf8")}`,
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const { srdEquipment } = await import("../web/lib/srd.ts");

test("SRD equipment matches a clean name, ignoring case and surrounding space", () => {
  assert.equal(srdEquipment("Spear")?.name, "Spear");
  assert.equal(srdEquipment("  dagger ")?.name, "Dagger");
  assert.equal(srdEquipment("Calligrapher's Supplies")?.name, "Calligrapher's Supplies");
  assert.equal(srdEquipment("Robe")?.kind, "gear");
});

test("a plural sheet name still finds the singular SRD entry", () => {
  assert.equal(srdEquipment("Daggers")?.name, "Dagger");
  assert.equal(srdEquipment("Spears")?.name, "Spear");
});

test("an exact plural catalog name is kept, and unknown loot stays unmatched", () => {
  assert.equal(srdEquipment("Arrows")?.name, "Arrows");
  assert.equal(srdEquipment("Caltrops")?.name, "Caltrops");
  assert.equal(srdEquipment("Silver locket"), undefined);
  assert.equal(srdEquipment("   "), undefined);
});

test("sheet notes are stripped before the equipment list is searched", () => {
  const book = beyondLookupName("A book (history)", "item");
  assert.equal(srdEquipment(book)?.name, "Book");
  const focus = beyondLookupName("Arcane Focus — crystal", "item");
  assert.equal(srdEquipment(focus)?.name, "Arcane Focus");
});
