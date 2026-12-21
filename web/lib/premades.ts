import {
  classById,
  emptyChoices,
  levelOneHp,
  levelRow,
  makeSpellCard,
  readChoices,
  spellsFromLists,
  writeChoice,
  type AbilityKey,
  type CharacterChoices,
  type ClassDef,
} from "./classes";
import {
  applyLanguages,
  applySavingThrows,
  applySkillProficiencies,
  applyCreationArmorClass,
  applyStartingPackage,
  assignAbilityScores,
  creationProfile,
  ensureStandardSkills,
  finishedCharacterName,
  levelOneFeatureNotes,
  mergeLevelOneTraits,
  type StartingOption,
} from "./creation";
import { applyDerived } from "./derive";
import { applyBackgroundGrants, backgroundById, backgroundOption, bumpedScores } from "./backgrounds";
import { SKILL_LIST, abilityScore, derivedSkillVal, fmtMod, mod } from "./sheet";
import { applySpeciesGrants, speciesById, speciesExtraHp, type SpeciesBuild } from "./species";
import type { CharacterData, SpellCard } from "./types";

export type PremadeFeatSpells = {
  list: "Cleric" | "Wizard";
  ability: AbilityKey;
  cantrips: string[];
  spell: string;
};

export type PremadeSpec = {
  id: string;
  name: string;
  classId: string;
  species: SpeciesBuild;
  backgroundId: string;
  backgroundTool: string;
  plusTwo: AbilityKey;
  plusOne: AbilityKey;
  baseScores: Record<AbilityKey, number>;
  classSkills: string[];
  languages: string[];
  weaponMastery: string[];
  fightingStyle: string[];
  expertise: string[];
  invocations: string[];
  picks: Record<string, string[]>;
  cantrips: string[];
  prepared: string[];
  alwaysPrepared: { name: string; free?: number }[];
  spellbook: string[];
  featSpells: PremadeFeatSpells | null;
  gearRenames: { from: string; to: string }[];
  story: string;
};

export type PremadeEdits = {
  charName: string;
  scores: Record<AbilityKey, number>;
  hpMax: number;
  classSkills: string[];
  cantrips: string[];
  prepared: string[];
  languages: string[];
  story: string;
};

const ABILITY_KEYS: AbilityKey[] = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];

export const PREMADES: PremadeSpec[] = [
  {
    id: "brakka-stonehand",
    name: "Brakka Stonehand",
    classId: "barbarian",
    species: { speciesId: "goliath", lineageId: "hill" },
    backgroundId: "soldier",
    backgroundTool: "Dice",
    plusTwo: "STR",
    plusOne: "CON",
    baseScores: { STR: 15, DEX: 13, CON: 14, INT: 8, WIS: 12, CHA: 10 },
    classSkills: ["Animal Handling", "Perception"],
    languages: ["Giant", "Orc"],
    weaponMastery: ["Greataxe", "Handaxe"],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: {},
    cantrips: [],
    prepared: [],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: null,
    gearRenames: [{ from: "Gaming Set", to: "Dice" }],
    story: "A hill-clan scout who left the high camps after a border raid and now sells the same strength to whoever feeds the company.",
  },
  {
    id: "liora-quill",
    name: "Liora Quill",
    classId: "bard",
    species: { speciesId: "human", size: "Medium", skill: "Persuasion", feat: "Skilled", featSkills: ["Deception", "Insight", "Performance"] },
    backgroundId: "sage",
    backgroundTool: "",
    plusTwo: "CHA",
    plusOne: "INT",
    baseScores: { STR: 8, DEX: 14, CON: 13, INT: 12, WIS: 10, CHA: 15 },
    classSkills: ["Investigation", "Medicine", "Survival"],
    languages: ["Elvish", "Halfling"],
    weaponMastery: [],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: {},
    cantrips: ["Vicious Mockery", "Prestidigitation"],
    prepared: ["Cure Wounds", "Healing Word", "Dissonant Whispers", "Faerie Fire"],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: { list: "Wizard", ability: "CHA", cantrips: ["Mage Hand", "Light"], spell: "Detect Magic" },
    gearRenames: [{ from: "Musical Instrument", to: "Lute" }],
    story: "A college dropout who kept the songs and lost the stipend, and now trades verses for a seat at the fire.",
  },
  {
    id: "brother-halden",
    name: "Brother Halden",
    classId: "cleric",
    species: { speciesId: "dwarf" },
    backgroundId: "acolyte",
    backgroundTool: "",
    plusTwo: "WIS",
    plusOne: "CON",
    baseScores: { STR: 13, DEX: 10, CON: 14, INT: 8, WIS: 15, CHA: 12 },
    classSkills: ["Medicine", "Persuasion"],
    languages: ["Dwarvish", "Celestial"],
    weaponMastery: [],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: { divineOrder: ["Protector"] },
    cantrips: ["Sacred Flame", "Guidance", "Spare the Dying"],
    prepared: ["Bless", "Cure Wounds", "Guiding Bolt", "Healing Word"],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: { list: "Cleric", ability: "WIS", cantrips: ["Light", "Thaumaturgy"], spell: "Shield of Faith" },
    gearRenames: [],
    story: "A shrine-keeper from a closed mountain hall, sent out because the last healer on the road never came back.",
  },
  {
    id: "moss-of-the-vale",
    name: "Moss of the Vale",
    classId: "druid",
    species: { speciesId: "elf", lineageId: "wood-elf", spellAbility: "WIS", skill: "Perception" },
    backgroundId: "acolyte",
    backgroundTool: "",
    plusTwo: "WIS",
    plusOne: "CHA",
    baseScores: { STR: 8, DEX: 13, CON: 14, INT: 12, WIS: 15, CHA: 10 },
    classSkills: ["Nature", "Survival"],
    languages: ["Elvish", "Sylvan"],
    weaponMastery: [],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: { primalOrder: ["Magician"] },
    cantrips: ["Guidance", "Produce Flame", "Spare the Dying"],
    prepared: ["Cure Wounds", "Entangle", "Healing Word", "Goodberry"],
    alwaysPrepared: [{ name: "Speak with Animals" }],
    spellbook: [],
    featSpells: { list: "Cleric", ability: "WIS", cantrips: ["Light", "Thaumaturgy"], spell: "Shield of Faith" },
    gearRenames: [],
    story: "A vale warden who learned temple prayers from a traveling acolyte and still trusts the trees more than the pews.",
  },
  {
    id: "rowan-hale",
    name: "Rowan Hale",
    classId: "fighter",
    species: { speciesId: "human", size: "Medium", skill: "Perception", feat: "Alert" },
    backgroundId: "soldier",
    backgroundTool: "Dice",
    plusTwo: "STR",
    plusOne: "CON",
    baseScores: { STR: 15, DEX: 13, CON: 14, INT: 8, WIS: 12, CHA: 10 },
    classSkills: ["Insight", "Survival"],
    languages: ["Dwarvish", "Orc"],
    weaponMastery: ["Greatsword", "Flail", "Javelin"],
    fightingStyle: ["Defense"],
    expertise: [],
    invocations: [],
    picks: {},
    cantrips: [],
    prepared: [],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: null,
    gearRenames: [{ from: "Gaming Set", to: "Dice" }],
    story: "A discharged line soldier who kept the mail and the habit of standing where the blow is going to land.",
  },
  {
    id: "sera-windstep",
    name: "Sera Windstep",
    classId: "monk",
    species: { speciesId: "halfling" },
    backgroundId: "criminal",
    backgroundTool: "",
    plusTwo: "DEX",
    plusOne: "CON",
    baseScores: { STR: 12, DEX: 15, CON: 13, INT: 8, WIS: 14, CHA: 10 },
    classSkills: ["Acrobatics", "Insight"],
    languages: ["Halfling", "Elvish"],
    weaponMastery: [],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: {},
    cantrips: [],
    prepared: [],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: null,
    gearRenames: [{ from: "Artisan's Tools", to: "Woodcarver's Tools" }],
    story: "A rooftop courier who learned the open-hand forms in a hidden yard and still takes jobs that need a quiet pair of feet.",
  },
  {
    id: "sir-cael",
    name: "Sir Cael",
    classId: "paladin",
    species: { speciesId: "dragonborn", lineageId: "gold" },
    backgroundId: "soldier",
    backgroundTool: "Dice",
    plusTwo: "STR",
    plusOne: "CON",
    baseScores: { STR: 15, DEX: 10, CON: 13, INT: 8, WIS: 12, CHA: 14 },
    classSkills: ["Persuasion", "Religion"],
    languages: ["Draconic", "Celestial"],
    weaponMastery: ["Longsword", "Javelin"],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: {},
    cantrips: [],
    prepared: ["Bless", "Cure Wounds"],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: null,
    gearRenames: [{ from: "Gaming Set", to: "Dice" }],
    story: "A gold-scaled oath-candidate who marched with a company until the company burned a village, then walked the other way.",
  },
  {
    id: "tamsin-reed",
    name: "Tamsin Reed",
    classId: "ranger",
    species: { speciesId: "orc" },
    backgroundId: "criminal",
    backgroundTool: "",
    plusTwo: "DEX",
    plusOne: "CON",
    baseScores: { STR: 12, DEX: 15, CON: 13, INT: 10, WIS: 14, CHA: 8 },
    classSkills: ["Perception", "Survival", "Animal Handling"],
    languages: ["Orc", "Goblin"],
    weaponMastery: ["Scimitar", "Longbow"],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: {},
    cantrips: [],
    prepared: ["Cure Wounds", "Ensnaring Strike"],
    alwaysPrepared: [{ name: "Hunter's Mark", free: 2 }],
    spellbook: [],
    featSpells: null,
    gearRenames: [],
    story: "A trail-runner who took smuggling work after the old hunting grounds were fenced, and still knows every deer path.",
  },
  {
    id: "nix-calder",
    name: "Nix Calder",
    classId: "rogue",
    species: { speciesId: "gnome", lineageId: "forest-gnome", spellAbility: "INT" },
    backgroundId: "criminal",
    backgroundTool: "",
    plusTwo: "DEX",
    plusOne: "CON",
    baseScores: { STR: 8, DEX: 15, CON: 13, INT: 14, WIS: 12, CHA: 10 },
    classSkills: ["Acrobatics", "Investigation", "Perception", "Insight"],
    languages: ["Gnomish", "Elvish"],
    weaponMastery: ["Shortsword", "Shortbow"],
    fightingStyle: [],
    expertise: ["Stealth", "Perception"],
    invocations: [],
    picks: { languages: ["Elvish"] },
    cantrips: [],
    prepared: [],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: null,
    gearRenames: [],
    story: "A locksmith's apprentice who started opening doors for people who could not wait for the owner, and got good at leaving first.",
  },
  {
    id: "vesper-holl",
    name: "Vesper Holl",
    classId: "sorcerer",
    species: { speciesId: "tiefling", size: "Medium", lineageId: "infernal", spellAbility: "CHA" },
    backgroundId: "acolyte",
    backgroundTool: "",
    plusTwo: "CHA",
    plusOne: "CON",
    baseScores: { STR: 8, DEX: 13, CON: 14, INT: 12, WIS: 10, CHA: 15 },
    classSkills: ["Arcana", "Persuasion"],
    languages: ["Infernal", "Draconic"],
    weaponMastery: [],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: {},
    cantrips: ["Chill Touch", "Mage Hand", "Prestidigitation", "Sorcerous Burst"],
    prepared: ["Chromatic Orb", "Shield"],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: { list: "Cleric", ability: "CHA", cantrips: ["Guidance", "Sacred Flame"], spell: "Cure Wounds" },
    gearRenames: [],
    story: "A shrine novice whose fire came in before the prayers did, and who left before the order could decide what that meant.",
  },
  {
    id: "morwen-vale",
    name: "Morwen Vale",
    classId: "warlock",
    species: { speciesId: "tiefling", size: "Medium", lineageId: "chthonic", spellAbility: "CHA" },
    backgroundId: "sage",
    backgroundTool: "",
    plusTwo: "CHA",
    plusOne: "WIS",
    baseScores: { STR: 8, DEX: 13, CON: 14, INT: 10, WIS: 12, CHA: 15 },
    classSkills: ["Deception", "Intimidation"],
    languages: ["Infernal", "Deep Speech"],
    weaponMastery: [],
    fightingStyle: [],
    expertise: [],
    invocations: ["Pact of the Tome"],
    picks: {},
    cantrips: ["Eldritch Blast", "Mage Hand"],
    prepared: ["Hex", "Hellish Rebuke"],
    alwaysPrepared: [],
    spellbook: [],
    featSpells: { list: "Wizard", ability: "CHA", cantrips: ["Light", "Prestidigitation"], spell: "Detect Magic" },
    gearRenames: [],
    story: "A library copyist who signed a margin note that signed back, and now carries the book that answered.",
  },
  {
    id: "pellin-starling",
    name: "Pellin Starling",
    classId: "wizard",
    species: { speciesId: "elf", lineageId: "high-elf", spellAbility: "INT", skill: "Perception", lineageCantrip: "Prestidigitation" },
    backgroundId: "sage",
    backgroundTool: "",
    plusTwo: "INT",
    plusOne: "CON",
    baseScores: { STR: 8, DEX: 13, CON: 14, INT: 15, WIS: 12, CHA: 10 },
    classSkills: ["Investigation", "Insight"],
    languages: ["Elvish", "Draconic"],
    weaponMastery: [],
    fightingStyle: [],
    expertise: [],
    invocations: [],
    picks: {},
    cantrips: ["Fire Bolt", "Mage Hand", "Light"],
    prepared: ["Mage Armor", "Magic Missile", "Shield", "Sleep"],
    alwaysPrepared: [],
    spellbook: ["Mage Armor", "Magic Missile", "Shield", "Sleep", "Detect Magic", "Burning Hands"],
    featSpells: { list: "Wizard", ability: "INT", cantrips: ["Minor Illusion", "Ray of Frost"], spell: "Find Familiar" },
    gearRenames: [],
    story: "A tower student sent to copy a field journal and told not to come home until the last blank page is full.",
  },
];

export function premadeCatalog(): PremadeSpec[] {
  return PREMADES;
}

export function premadeById(id: string): PremadeSpec | undefined {
  const key = id.trim().toLowerCase();
  return PREMADES.find((entry) => entry.id === key);
}

export function classSkillChoices(classId: string): string[] {
  const profile = creationProfile(classId);
  if (!profile) return [...SKILL_LIST];
  return profile.skills.length > 0 ? [...profile.skills] : [...SKILL_LIST];
}

export function classCantripChoices(classId: string): string[] {
  return spellsFromLists([classId], 0, 0, 0).map((spell) => spell.name);
}

export function classPreparedChoices(classId: string): string[] {
  return spellsFromLists([classId], 1, 1, 1).map((spell) => spell.name);
}

export function premadeClassName(spec: PremadeSpec): string {
  return classById(spec.classId)?.name || spec.classId;
}

export function premadeSpeciesName(spec: PremadeSpec): string {
  return speciesById(spec.species.speciesId)?.name || spec.species.speciesId;
}

function blankSheet(): CharacterData {
  return {
    charName: "New Character",
    subtitle: "Species &middot; Class &middot; Background",
    vitals: { ac: 10, hpCur: 8, hpMax: 8, speed: 30, init: "+0", prof: 2, gold: 0, initOverride: false, conditions: "" },
    abilities: ABILITY_KEYS.map((key) => ({ key, score: 10, save: false })),
    skills: SKILL_LIST.map((name) => ({ name, val: "+0", proficient: false, override: false })),
    languages: ["Common"],
    traits: [{ title: "New Trait", body: "Describe what it does." }],
    slots: [{ level: 1, total: 0, used: 0 }],
    attacks: [],
    cantrips: [],
    prepared: [],
    gear: ["Starting item"],
    quad: { trait: "", ideal: "", bond: "", flaw: "" },
    backstoryHTML: "<p>Write your character's story here.</p>",
    choices: emptyChoices(),
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function storyHtml(text: string): string {
  const trimmed = text.replace(/\s+/g, " ").trim();
  return trimmed ? `<p>${escapeHtml(trimmed)}</p>` : "<p>Write your character's story here.</p>";
}

function renameGear(draft: CharacterData, from: string, to: string): void {
  const needle = from.trim().toLowerCase();
  draft.gear = (draft.gear || []).map((item) => {
    if (typeof item === "string") return item.toLowerCase() === needle ? to : item;
    if (item.name.toLowerCase() !== needle) return item;
    return { ...item, name: to };
  });
  draft.attacks = (draft.attacks || []).map((attack) => (
    attack.name.toLowerCase() === needle ? { ...attack, name: to } : attack
  ));
}

function addSpell(
  list: SpellCard[],
  name: string,
  tag: string,
  level: number,
  abilities: CharacterData["abilities"],
  proficiency: number,
  ability: AbilityKey | null,
  free = 0,
): void {
  if (list.some((card) => card.name.toLowerCase() === name.toLowerCase())) return;
  const card = makeSpellCard(name, tag, level, abilities, proficiency, ability);
  if (!card) return;
  list.push({ ...card, free, freeUsed: 0 });
}

function writePicks(choices: CharacterChoices, def: ClassDef, spec: PremadeSpec): void {
  const save = (choiceId: string, names: string[]) => {
    const choice = def.choices.find((entry) => entry.id === choiceId);
    if (!choice || names.length === 0) return;
    writeChoice(choices, def, choice, names, 1);
  };
  save("weaponMastery", spec.weaponMastery);
  save("fightingStyle", spec.fightingStyle);
  save("expertise", spec.expertise);
  save("invocations", spec.invocations);
  save("spellbook", spec.spellbook);
  for (const [choiceId, names] of Object.entries(spec.picks)) save(choiceId, names);
}

function grantSkills(draft: CharacterData): Set<string> {
  const kept = new Set<string>();
  for (const skill of draft.skills || []) {
    if (skill.proficient && skill.source) kept.add(skill.name.toLowerCase());
  }
  return kept;
}

function applyClassSkills(draft: CharacterData, classSkills: string[]): void {
  const granted = grantSkills(draft);
  draft.skills = ensureStandardSkills(draft.skills || []).map((skill) => {
    if (granted.has(skill.name.toLowerCase())) return skill;
    const chosen = classSkills.some((name) => name.toLowerCase() === skill.name.toLowerCase());
    return { ...skill, proficient: chosen, override: false, expertise: chosen ? skill.expertise : false };
  });
  draft.skills = applySkillProficiencies(draft.skills, classSkills);
}

function replaceClassSpells(
  draft: CharacterData,
  def: ClassDef,
  cantrips: string[],
  prepared: string[],
): void {
  const classTag = def.name.toLowerCase();
  draft.cantrips = (draft.cantrips || []).filter((card) => (card.tag || "").trim().toLowerCase() !== classTag);
  draft.prepared = (draft.prepared || []).filter((card) => (card.tag || "").trim().toLowerCase() !== classTag);
  const proficiency = Number(draft.vitals.prof) || 2;
  for (const name of cantrips) {
    addSpell(draft.cantrips, name, def.name, 0, draft.abilities, proficiency, def.spellcastingAbility);
  }
  for (const name of prepared) {
    addSpell(draft.prepared, name, def.name, 1, draft.abilities, proficiency, def.spellcastingAbility);
  }
}

function levelOneHitPoints(draft: CharacterData, classId: string): number {
  const def = classById(classId);
  if (!def) return draft.vitals.hpMax;
  const con = mod(abilityScore(draft.abilities, "CON"));
  const speciesId = readChoices(draft.choices).species;
  return Math.max(1, levelOneHp(def.hitDie, con) + speciesExtraHp(speciesId));
}

function refreshSkillValues(draft: CharacterData): void {
  const prof = Number(draft.vitals.prof) || 2;
  for (const skill of draft.skills || []) {
    if (skill.override === false) skill.val = derivedSkillVal(draft.abilities, prof, skill);
  }
  draft.vitals.initOverride = false;
  draft.vitals.init = fmtMod(mod(abilityScore(draft.abilities, "DEX")));
}

/** Builds a finished level-1 sheet from one SRD premade. The result is ordinary CharacterData. */
export function buildPremadeSheet(spec: PremadeSpec): CharacterData {
  const def = classById(spec.classId);
  const profile = creationProfile(spec.classId);
  const background = backgroundById(spec.backgroundId);
  if (!def || !profile || !background) {
    throw new Error(`Premade ${spec.id} is missing class or background data.`);
  }

  const draft = blankSheet();
  draft.charName = spec.name;
  draft.choices = emptyChoices();
  draft.choices.classId = def.id;
  draft.abilities = assignAbilityScores(draft.abilities, spec.baseScores);
  applyBackgroundGrants(draft, background.id, spec.backgroundTool);
  draft.abilities = applySavingThrows(
    bumpedScores(draft.abilities, background, { mode: "split", plusTwo: spec.plusTwo, plusOne: spec.plusOne }),
    profile.saves,
  );
  const choices = readChoices(draft.choices);
  choices.classId = def.id;
  choices.backgroundMode = "split";
  choices.backgroundPlusTwo = spec.plusTwo;
  choices.backgroundPlusOne = spec.plusOne;
  choices.backgroundPackage = "A";
  draft.choices = choices;

  applySpeciesGrants(draft, spec.species, def.name);
  applyClassSkills(draft, spec.classSkills);
  draft.languages = applyLanguages(["Common"], [...profile.languages, ...spec.languages]);
  draft.traits = mergeLevelOneTraits(draft.traits || [], levelOneFeatureNotes(def));
  if (profile.languages.length) draft.languages = applyLanguages(draft.languages, profile.languages);

  const classPack = profile.options.find((option) => option.id === "A");
  const packs: StartingOption[] = [];
  if (classPack) packs.push(classPack);
  packs.push(backgroundOption(background, "A"));
  const gear: CharacterData["gear"] = [];
  const attacks: NonNullable<CharacterData["attacks"]> = [];
  let gold = 0;
  for (const pack of packs) {
    const result = applyStartingPackage(pack, draft.abilities, 2);
    gear.push(...result.gear);
    for (const attack of result.attacks) {
      if (!attacks.some((row) => row.name.toLowerCase() === attack.name.toLowerCase())) attacks.push(attack);
    }
    gold += result.gold;
  }
  draft.gear = gear;
  draft.attacks = attacks;
  draft.vitals.gold = gold;
  for (const rename of spec.gearRenames) renameGear(draft, rename.from, rename.to);

  const saved = readChoices(draft.choices);
  writePicks(saved, def, spec);
  draft.choices = saved;
  for (const name of spec.expertise) {
    const skill = draft.skills.find((row) => row.name.toLowerCase() === name.toLowerCase());
    if (skill) {
      skill.proficient = true;
      skill.expertise = true;
    }
  }

  const proficiency = 2;
  for (const name of spec.cantrips) {
    addSpell(draft.cantrips, name, def.name, 0, draft.abilities, proficiency, def.spellcastingAbility);
  }
  for (const name of spec.prepared) {
    addSpell(draft.prepared, name, def.name, 1, draft.abilities, proficiency, def.spellcastingAbility);
  }
  for (const extra of spec.alwaysPrepared) {
    addSpell(draft.prepared, extra.name, "Always prepared", 1, draft.abilities, proficiency, def.spellcastingAbility, extra.free || 0);
  }
  if (spec.featSpells) {
    const tag = `Magic Initiate (${spec.featSpells.list})`;
    for (const name of spec.featSpells.cantrips) {
      addSpell(draft.cantrips, name, tag, 0, draft.abilities, proficiency, spec.featSpells.ability);
    }
    addSpell(draft.prepared, spec.featSpells.spell, tag, 1, draft.abilities, proficiency, spec.featSpells.ability, 1);
  }

  const hp = levelOneHitPoints(draft, def.id);
  draft.level = 1;
  draft.vitals.level = 1;
  draft.vitals.prof = 2;
  draft.vitals.hpMax = hp;
  draft.vitals.hpCur = hp;
  draft.backstoryHTML = storyHtml(spec.story);
  draft.subtitle = `${premadeSpeciesName(spec)} ${def.name}`;
  refreshSkillValues(draft);
  draft.vitals.acOverride = false;
  applyCreationArmorClass(draft);
  applyDerived(draft);
  return draft;
}

export function editsFromSheet(spec: PremadeSpec, sheet: CharacterData): PremadeEdits {
  const classTag = premadeClassName(spec).toLowerCase();
  const scores = {} as Record<AbilityKey, number>;
  for (const key of ABILITY_KEYS) scores[key] = abilityScore(sheet.abilities, key);
  return {
    charName: sheet.charName,
    scores,
    hpMax: sheet.vitals.hpMax,
    classSkills: spec.classSkills.slice(),
    cantrips: (sheet.cantrips || []).filter((card) => (card.tag || "").trim().toLowerCase() === classTag).map((card) => card.name),
    prepared: (sheet.prepared || []).filter((card) => (card.tag || "").trim().toLowerCase() === classTag).map((card) => card.name),
    languages: (sheet.languages || []).filter((name) => name.toLowerCase() !== "common"),
    story: spec.story,
  };
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 10;
  return Math.min(30, Math.max(1, Math.floor(value)));
}

/** Applies the player's edits onto a freshly built premade. The sheet stays ordinary CharacterData. */
export function applyPremadeEdits(spec: PremadeSpec, edits: PremadeEdits): CharacterData {
  const draft = buildPremadeSheet(spec);
  const def = classById(spec.classId);
  const name = finishedCharacterName(edits.charName) || spec.name;
  draft.charName = name;
  draft.abilities = draft.abilities.map((ability) => ({
    ...ability,
    score: clampScore(edits.scores[ability.key as AbilityKey] ?? ability.score),
  }));
  applyClassSkills(draft, edits.classSkills);
  for (const name of spec.expertise) {
    if (!edits.classSkills.some((skill) => skill.toLowerCase() === name.toLowerCase())
      && !grantSkills(draft).has(name.toLowerCase())) {
      continue;
    }
    const skill = draft.skills.find((row) => row.name.toLowerCase() === name.toLowerCase());
    if (skill?.proficient) skill.expertise = true;
  }
  if (def) replaceClassSpells(draft, def, edits.cantrips, edits.prepared);
  draft.languages = applyLanguages(["Common"], edits.languages);
  draft.backstoryHTML = storyHtml(edits.story);
  const hp = Number.isFinite(edits.hpMax) ? Math.max(1, Math.floor(edits.hpMax)) : levelOneHitPoints(draft, spec.classId);
  draft.vitals.hpMax = hp;
  draft.vitals.hpCur = hp;
  refreshSkillValues(draft);
  draft.vitals.acOverride = false;
  applyCreationArmorClass(draft);
  applyDerived(draft);
  return draft;
}

export function suggestedPremadeHp(spec: PremadeSpec, scores: Record<AbilityKey, number>): number {
  const draft = buildPremadeSheet(spec);
  draft.abilities = draft.abilities.map((ability) => ({
    ...ability,
    score: clampScore(scores[ability.key as AbilityKey] ?? ability.score),
  }));
  return levelOneHitPoints(draft, spec.classId);
}
