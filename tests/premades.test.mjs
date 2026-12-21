import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith(".") && !/\.(?:[cm]?js|json|ts)$/.test(specifier) && context.parentURL) {
      const typed = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(typed))) {
        return nextResolve(`${specifier}.ts`, context);
      }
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

const require = createRequire(import.meta.url);
const { startServer, extractCookie } = require("./server-harness");

const classes = await import("../web/lib/classes.ts");
const creation = await import("../web/lib/creation.ts");
const sheet = await import("../web/lib/sheet.ts");
const premades = await import("../web/lib/premades.ts");

const { classById, classCatalog, choiceGaps, countedSpells, readChoices } = classes;
const { sheetNeedsCreation } = creation;
const { abilityScore, characterLevel } = sheet;
const {
  applyPremadeEdits,
  buildPremadeSheet,
  editsFromSheet,
  premadeById,
  premadeCatalog,
  suggestedPremadeHp,
} = premades;

const EXPECTED_SHEETS = {
  "brakka-stonehand": { hp: 14, ac: 13 },
  "liora-quill": { hp: 9, ac: 13 },
  "brother-halden": { hp: 11, ac: 15 },
  "moss-of-the-vale": { hp: 10, ac: 14 },
  "rowan-hale": { hp: 12, ac: 17 },
  "sera-windstep": { hp: 10, ac: 15 },
  "sir-cael": { hp: 12, ac: 18 },
  "tamsin-reed": { hp: 12, ac: 15 },
  "nix-calder": { hp: 10, ac: 14 },
  "vesper-holl": { hp: 8, ac: 11 },
  "morwen-vale": { hp: 10, ac: 12 },
  "pellin-starling": { hp: 8, ac: 11 },
};

function classSpellCount(def, cards, kind) {
  return countedSpells(def.id, def.name, cards || [], kind).length;
}

function requirePremade(id) {
  const spec = premadeById(id);
  assert.ok(spec, `missing premade ${id}`);
  return spec;
}

test("the premade catalog has one finished sheet for every SRD class", () => {
  const catalog = premadeCatalog();
  const classIds = catalog.map((entry) => entry.classId).sort();
  const srdIds = classCatalog().map((entry) => entry.id).sort();
  assert.equal(catalog.length, 12);
  assert.deepEqual(classIds, srdIds);
  assert.equal(new Set(catalog.map((entry) => entry.id)).size, 12);
});

test("each premade is a level-1 sheet that no longer needs creation", () => {
  for (const spec of premadeCatalog()) {
    const built = buildPremadeSheet(spec);
    const def = classById(spec.classId);
    const row = def.levels.find((entry) => entry.level === 1);
    const choices = readChoices(built.choices);
    assert.equal(built.charName, spec.name, spec.id);
    assert.equal(characterLevel(built), 1, spec.id);
    assert.equal(sheetNeedsCreation(built), false, spec.id);
    assert.equal(choices.classId, spec.classId, spec.id);
    assert.equal(choices.speciesGranted, true, spec.id);
    assert.deepEqual(choiceGaps(def, choices, 1).map((choice) => choice.id), [], spec.id);
    if (row.cantrips != null) {
      assert.equal(classSpellCount(def, built.cantrips, "cantrip") >= row.cantrips, true, spec.id);
    }
    if (row.prepared != null) {
      assert.equal(classSpellCount(def, built.prepared, "prepared") >= row.prepared, true, spec.id);
    }
  }
});

test("each premade has the expected level-1 hit points and armor class", () => {
  for (const spec of premadeCatalog()) {
    const expected = EXPECTED_SHEETS[spec.id];
    assert.ok(expected, spec.id);
    const built = buildPremadeSheet(spec);
    assert.equal(built.vitals.hpMax, expected.hp, spec.id);
    assert.equal(built.vitals.hpCur, expected.hp, spec.id);
    assert.equal(built.vitals.ac, expected.ac, spec.id);
    assert.equal(built.vitals.acOverride, false, spec.id);
  }
});

test("editing a premade rewrites the cloned sheet and keeps it playable", () => {
  const spec = requirePremade("brakka-stonehand");
  const built = buildPremadeSheet(spec);
  const edits = editsFromSheet(spec, built);
  edits.charName = "Brakka Edited";
  edits.scores = { ...edits.scores, CON: 16 };
  edits.hpMax = suggestedPremadeHp(spec, edits.scores);
  edits.classSkills = ["Athletics", "Perception"];
  const edited = applyPremadeEdits(spec, edits);
  assert.equal(edited.charName, "Brakka Edited");
  assert.equal(abilityScore(edited.abilities, "CON"), 16);
  assert.equal(edited.vitals.hpMax, 15);
  assert.equal(edited.skills.find((skill) => skill.name === "Athletics")?.proficient, true);
  assert.equal(edited.skills.find((skill) => skill.name === "Animal Handling")?.proficient, false);
  assert.equal(sheetNeedsCreation(edited), false);
  assert.equal(characterLevel(edited), 1);
});

test("editing wizard spells replaces the class list and leaves species spells", () => {
  const spec = requirePremade("pellin-starling");
  const built = buildPremadeSheet(spec);
  const edits = editsFromSheet(spec, built);
  edits.prepared = ["Mage Armor", "Magic Missile", "Shield", "Burning Hands"];
  const edited = applyPremadeEdits(spec, edits);
  const prepared = edited.prepared.map((card) => card.name);
  assert.equal(prepared.includes("Burning Hands"), true);
  assert.equal(prepared.includes("Sleep"), false);
  assert.equal(edited.cantrips.some((card) => card.name === "Prestidigitation"), true);
  assert.equal(classSpellCount(classById("wizard"), edited.prepared, "prepared"), 4);
});

test("a blank premade name falls back to the roster name", () => {
  const spec = requirePremade("liora-quill");
  const edits = editsFromSheet(spec, buildPremadeSheet(spec));
  edits.charName = "   ";
  assert.equal(applyPremadeEdits(spec, edits).charName, "Liora Quill");
});

test("a premade saved from a session stays owner-editable", async () => {
  const server = await startServer(3995);
  try {
    const signup = async (displayName, password) => {
      const res = await fetch(`${server.base}/api/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, password, signupCode: "test-signup-code" }),
      });
      return { res, cookie: extractCookie(res) };
    };
    const authed = (cookie, opts = {}) => ({
      ...opts,
      headers: { ...(opts.headers || {}), "Content-Type": "application/json", Cookie: cookie },
    });

    const owner = await signup("PremadeOwner", "premadepass1");
    assert.equal(owner.res.status, 200);
    const sessionRes = await fetch(`${server.base}/api/sessions`, authed(owner.cookie, {
      method: "POST",
      body: JSON.stringify({ name: "Premade Table" }),
    }));
    const { id: sessionId, inviteCode } = await sessionRes.json();

    const created = await fetch(`${server.base}/api/characters`, authed(owner.cookie, {
      method: "POST",
      body: JSON.stringify({ sessionId }),
    }));
    assert.equal(created.status, 200);
    const { id: characterId } = await created.json();

    const spec = requirePremade("brakka-stonehand");
    const sheetData = buildPremadeSheet(spec);
    const saved = await fetch(`${server.base}/api/characters/${characterId}`, authed(owner.cookie, {
      method: "PUT",
      body: JSON.stringify(sheetData),
    }));
    assert.equal(saved.status, 200);

    const loaded = await fetch(`${server.base}/api/characters/${characterId}`, authed(owner.cookie));
    const loadedBody = await loaded.json();
    assert.equal(loaded.status, 200);
    assert.equal(loadedBody.isOwner, true);
    assert.equal(loadedBody.data.charName, "Brakka Stonehand");
    assert.equal(loadedBody.data.vitals.hpMax, 14);
    assert.equal(loadedBody.data.vitals.ac, 13);
    assert.equal(characterLevel(loadedBody.data), 1);
    assert.equal(sheetNeedsCreation(loadedBody.data), false);

    const edits = editsFromSheet(spec, loadedBody.data);
    edits.charName = "Brakka Sheet Edit";
    edits.hpMax = 16;
    const edited = applyPremadeEdits(spec, edits);
    const ownerEdit = await fetch(`${server.base}/api/characters/${characterId}`, authed(owner.cookie, {
      method: "PUT",
      body: JSON.stringify(edited),
    }));
    assert.equal(ownerEdit.status, 200);

    const afterEdit = await fetch(`${server.base}/api/characters/${characterId}`, authed(owner.cookie));
    const afterBody = await afterEdit.json();
    assert.equal(afterBody.data.charName, "Brakka Sheet Edit");
    assert.equal(afterBody.data.vitals.hpMax, 16);

    const viewer = await signup("PremadeViewer", "premadepass2");
    await fetch(`${server.base}/api/join-session`, authed(viewer.cookie, {
      method: "POST",
      body: JSON.stringify({ inviteCode }),
    }));
    const blocked = await fetch(`${server.base}/api/characters/${characterId}`, authed(viewer.cookie, {
      method: "PUT",
      body: JSON.stringify({ charName: "Hacked Premade" }),
    }));
    assert.equal(blocked.status, 404);
  } finally {
    server.stop();
  }
});
