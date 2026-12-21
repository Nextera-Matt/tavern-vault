// Imports openly licensed Open5e documents into committed JSON.
// A normal app build does not call Open5e. Re-run this script to refresh.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const NOTICES = JSON.parse(fs.readFileSync(path.join(__dirname, 'open5e-notices.json'), 'utf8'));
const OUT_DIRS = [
  path.join(ROOT, 'public', 'data'),
  path.join(ROOT, 'web', 'public', 'data'),
];
const API = 'https://api.open5e.com/v2';
const PAGE = 100;

const DOCUMENTS = [
  { key: 'srd-2014', kinds: ['spells', 'items', 'monsters'] },
  { key: 'bfrd', kinds: ['spells', 'items', 'monsters'] },
  { key: 'ccdx', kinds: ['spells', 'items', 'monsters'] },
  { key: 'deepm', kinds: ['spells', 'items', 'monsters'] },
  { key: 'deepmx', kinds: ['spells', 'items', 'monsters'] },
  { key: 'kp', kinds: ['spells', 'items', 'monsters'] },
  { key: 'open5e', kinds: ['spells', 'items', 'monsters'] },
  { key: 'open5e-2024', kinds: ['spells', 'items', 'monsters'] },
  { key: 'spells-that-dont-suck', kinds: ['spells', 'items', 'monsters'] },
  { key: 'tob-2023', kinds: ['spells', 'items', 'monsters'] },
  { key: 'tob2', kinds: ['spells', 'items', 'monsters'] },
  { key: 'tob3', kinds: ['spells', 'items', 'monsters'] },
  { key: 'toh', kinds: ['spells', 'items', 'monsters'] },
  { key: 'vom', kinds: ['spells', 'items', 'monsters'] },
  { key: 'wz', kinds: ['spells', 'items', 'monsters'] },
  { key: 'a5e-mm', kinds: ['monsters'] },
  { key: 'a5e-ag', kinds: ['items', 'monsters'] },
  { key: 'a5e-ddg', kinds: ['items', 'monsters'] },
  { key: 'a5e-gpg', kinds: ['items', 'monsters'] },
];

const OGL_TEXT = `OPEN GAME LICENSE Version 1.0a

The following text is the property of Wizards of the Coast, Inc. and is Copyright 2000 Wizards of the Coast, Inc ("Wizards"). All Rights Reserved.

1. Definitions: (a)"Contributors" means the copyright and/or trademark owners who have contributed Open Game Content; (b)"Derivative Material" means copyrighted material including derivative works and translations (including into other computer languages), potation, modification, correction, addition, extension, upgrade, improvement, compilation, abridgment or other form in which an existing work may be recast, transformed or adapted; (c) "Distribute" means to reproduce, license, rent, lease, sell, broadcast, publicly display, transmit or otherwise distribute; (d)"Open Game Content" means the game mechanic and includes the methods, procedures, processes and routines to the extent such content does not embody the Product Identity and is an enhancement over the prior art and any additional content clearly identified as Open Game Content by the Contributor, and means any work covered by this License, including translations and derivative works under copyright law, but specifically excludes Product Identity. (e) "Product Identity" means product and product line names, logos and identifying marks including trade dress; artifacts; creatures characters; stories, storylines, plots, thematic elements, dialogue, incidents, language, artwork, symbols, designs, depictions, likenesses, formats, poses, concepts, themes and graphic, photographic and other visual or audio representations; names and descriptions of characters, spells, enchantments, personalities, teams, personas, likenesses and special abilities; places, locations, environments, creatures, equipment, magical or supernatural abilities or effects, logos, symbols, or graphic designs; and any other trademark or registered trademark clearly identified as Product identity by the owner of the Product Identity, and which specifically excludes the Open Game Content; (f) "Trademark" means the logos, names, mark, sign, motto, designs that are used by a Contributor to identify itself or its products or the associated products contributed to the Open Game License by the Contributor (g) "Use", "Used" or "Using" means to use, Distribute, copy, edit, format, modify, translate and otherwise create Derivative Material of Open Game Content. (h) "You" or "Your" means the licensee in terms of this agreement.

2. The License: This License applies to any Open Game Content that contains a notice indicating that the Open Game Content may only be Used under and in terms of this License. You must affix such a notice to any Open Game Content that you Use. No terms may be added to or subtracted from this License except as described by the License itself. No other terms or conditions may be applied to any Open Game Content distributed using this License.

3. Offer and Acceptance: By Using the Open Game Content You indicate Your acceptance of the terms of this License.

4. Grant and Consideration: In consideration for agreeing to use this License, the Contributors grant You a perpetual, worldwide, royalty-free, non-exclusive license with the exact terms of this License to Use, the Open Game Content.

5. Representation of Authority to Contribute: If You are contributing original material as Open Game Content, You represent that Your Contributions are Your original creation and/or You have sufficient rights to grant the rights conveyed by this License.

6. Notice of License Copyright: You must update the COPYRIGHT NOTICE portion of this License to include the exact text of the COPYRIGHT NOTICE of any Open Game Content You are copying, modifying or distributing, and You must add the title, the copyright date, and the copyright holder's name to the COPYRIGHT NOTICE of any original Open Game Content you Distribute.

7. Use of Product Identity: You agree not to Use any Product Identity, including as an indication as to compatibility, except as expressly licensed in another, independent Agreement with the owner of each element of that Product Identity. You agree not to indicate compatibility or co-adaptability with any Trademark or Registered Trademark in conjunction with a work containing Open Game Content except as expressly licensed in another, independent Agreement with the owner of such Trademark or Registered Trademark. The use of any Product Identity in Open Game Content does not constitute a challenge to the ownership of that Product Identity. The owner of any Product Identity used in Open Game Content shall retain all rights, title and interest in and to that Product Identity.

8. Identification: If you distribute Open Game Content You must clearly indicate which portions of the work that you are distributing are Open Game Content.

9. Updating the License: Wizards or its designated Agents may publish updated versions of this License. You may use any authorized version of this License to copy, modify and distribute any Open Game Content originally distributed under any version of this License.

10. Copy of this License: You MUST include a copy of this License with every copy of the Open Game Content You Distribute.

11. Use of Contributor Credits: You may not market or advertise the Open Game Content using the name of any Contributor unless You have written permission from the Contributor to do so.

12. Inability to Comply: If it is impossible for You to comply with any of the terms of this License with respect to some or all of the Open Game Content due to statute, judicial order, or governmental regulation then You may not Use any Open Game Material so affected.

13. Termination: This License will terminate automatically if You fail to comply with all terms herein and fail to cure such breach within 30 days of becoming aware of the breach. All sublicenses shall survive the termination of this License.

14. Reformation: If any provision of this License is held to be unenforceable, such provision shall be reformed only to the extent necessary to make it enforceable.

15. COPYRIGHT NOTICE
Open Game License v 1.0a Copyright 2000, Wizards of the Coast, Inc.`;

function clip(value, max) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function whole(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function editionOf(document) {
  const key = document && document.gamesystem && document.gamesystem.key;
  if (key === '5e-2024') return '2024';
  if (key === 'a5e') return 'A5E';
  return '2014';
}

function licenceOf(document) {
  const licences = Array.isArray(document.licenses) ? document.licenses : [];
  return licences.map((item) => item.name || item.key).filter(Boolean).join('; ') || 'Unknown';
}

function sourceOf(document) {
  return {
    key: document.key,
    name: document.display_name || document.name,
    publisher: document.publisher && document.publisher.name ? document.publisher.name : '',
    licence: licenceOf(document),
    edition: editionOf(document),
  };
}

function isOgl(document) {
  return (document.licenses || []).some((item) => item.key === 'ogl-10a');
}

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'CharacterVault/1.0 (open5e import)' } });
  if (!response.ok) throw new Error(`Open5e request failed ${response.status} for ${url}`);
  return response.json();
}

async function listAll(pathname, documentKey) {
  const rows = [];
  let url = `${API}/${pathname}/?document__key=${encodeURIComponent(documentKey)}&limit=${PAGE}`;
  while (url) {
    const page = await getJson(url);
    if (!Array.isArray(page.results)) throw new Error(`Open5e ${pathname} page was missing results.`);
    rows.push(...page.results);
    url = page.next;
  }
  return rows;
}

function componentsOf(spell) {
  const parts = [];
  if (spell.verbal) parts.push('V');
  if (spell.somatic) parts.push('S');
  if (spell.material) {
    parts.push(spell.material_specified ? `M (${spell.material_specified})` : 'M');
  }
  return parts.join(', ');
}

function mapSpell(spell, source) {
  const description = [spell.desc, spell.higher_level].filter(Boolean).join('\n\n');
  return {
    name: clip(spell.name, 120),
    level: whole(spell.level, 0, 9, 0),
    school: clip(spell.school && spell.school.name, 40),
    castingTime: clip(spell.casting_time, 80),
    range: clip(spell.range_text, 80),
    components: clip(componentsOf(spell), 200),
    duration: clip(spell.duration, 80),
    classes: Array.isArray(spell.classes) ? spell.classes.map((item) => clip(item.name, 40)).filter(Boolean) : [],
    description: String(description || '').trim(),
    source,
  };
}

function mapItem(item, source) {
  return {
    name: clip(item.name, 120),
    type: clip(item.category && item.category.name, 80),
    rarity: clip(item.rarity && item.rarity.name, 40),
    requiresAttunement: Boolean(item.requires_attunement),
    description: String(item.desc || '').trim(),
    source,
  };
}

function crLabel(value) {
  const n = Number(value);
  if (n === 0.125) return '1/8';
  if (n === 0.25) return '1/4';
  if (n === 0.5) return '1/2';
  if (!Number.isFinite(n)) return '';
  return String(n).replace(/\.0$/, '').slice(0, 8);
}

function speedText(creature) {
  const speed = creature.speed_all || creature.speed || {};
  const unit = speed.unit === 'feet' || !speed.unit ? 'ft.' : speed.unit;
  const parts = [];
  if (speed.walk) parts.push(`${speed.walk} ${unit}`);
  for (const key of ['burrow', 'climb', 'fly', 'swim', 'crawl']) {
    if (speed[key]) parts.push(`${key[0].toUpperCase()}${key.slice(1)} ${speed[key]} ${unit}`);
  }
  if (speed.hover) parts.push('hover');
  return clip(parts.join(', '), 120);
}

function sensesText(creature) {
  const parts = [];
  if (creature.darkvision_range) parts.push(`Darkvision ${creature.darkvision_range} ft.`);
  if (creature.blindsight_range) parts.push(`Blindsight ${creature.blindsight_range} ft.`);
  if (creature.tremorsense_range) parts.push(`Tremorsense ${creature.tremorsense_range} ft.`);
  if (creature.truesight_range) parts.push(`Truesight ${creature.truesight_range} ft.`);
  if (creature.passive_perception != null) parts.push(`Passive Perception ${creature.passive_perception}`);
  return clip(parts.join('; '), 200);
}

function skillsText(creature) {
  const skills = creature.skill_bonuses && typeof creature.skill_bonuses === 'object' ? creature.skill_bonuses : {};
  return clip(
    Object.entries(skills)
      .map(([name, bonus]) => `${name.replace(/_/g, ' ')} ${bonus >= 0 ? '+' : ''}${bonus}`)
      .join(', '),
    200,
  );
}

function abilityRecord(scores) {
  const source = scores && typeof scores === 'object' ? scores : {};
  return {
    str: whole(source.strength, 1, 30, 10),
    dex: whole(source.dexterity, 1, 30, 10),
    con: whole(source.constitution, 1, 30, 10),
    int: whole(source.intelligence, 1, 30, 10),
    wis: whole(source.wisdom, 1, 30, 10),
    cha: whole(source.charisma, 1, 30, 10),
  };
}

function saveRecord(saves) {
  if (!saves || typeof saves !== 'object') return null;
  const keys = Object.keys(saves);
  if (keys.length === 0) return null;
  return {
    str: whole(saves.strength, -10, 30, 0),
    dex: whole(saves.dexterity, -10, 30, 0),
    con: whole(saves.constitution, -10, 30, 0),
    int: whole(saves.intelligence, -10, 30, 0),
    wis: whole(saves.wisdom, -10, 30, 0),
    cha: whole(saves.charisma, -10, 30, 0),
  };
}

function attackBits(action) {
  const attack = Array.isArray(action.attacks) ? action.attacks[0] : null;
  const entry = {};
  if (attack && Number.isInteger(attack.to_hit_mod)) entry.toHit = attack.to_hit_mod;
  if (attack && attack.damage_die_count && attack.damage_die_type) {
    const die = String(attack.damage_die_type).toLowerCase();
    const bonus = attack.damage_bonus ? (attack.damage_bonus > 0 ? `+${attack.damage_bonus}` : String(attack.damage_bonus)) : '';
    entry.damage = `${attack.damage_die_count}${die}${bonus}`.replace(/\s+/g, '');
    entry.damageType = clip(attack.damage_type && attack.damage_type.name, 20);
  }
  return entry;
}

function mapAction(action) {
  const name = clip(action.name, 80);
  const text = clip(action.desc, 1200);
  if (!name && !text) return null;
  return { name, text, ...attackBits(action) };
}

function mapTrait(trait) {
  const name = clip(trait.name, 80);
  const text = clip(trait.desc, 1200);
  if (!name && !text) return null;
  return { name, text };
}

function bucketActions(creature) {
  const buckets = { actions: [], bonusActions: [], reactions: [], legendary: [] };
  for (const action of Array.isArray(creature.actions) ? creature.actions : []) {
    const mapped = mapAction(action);
    if (!mapped) continue;
    const kind = action.action_type;
    if (kind === 'BONUS_ACTION') buckets.bonusActions.push(mapped);
    else if (kind === 'REACTION') buckets.reactions.push(mapped);
    else if (kind === 'LEGENDARY_ACTION') buckets.legendary.push(mapped);
    else buckets.actions.push(mapped);
  }
  for (const key of Object.keys(buckets)) buckets[key] = buckets[key].slice(0, 30);
  return buckets;
}

function mapCreature(creature, source) {
  const size = creature.size && creature.size.name ? creature.size.name : '';
  const type = creature.type && creature.type.name ? creature.type.name : '';
  const alignment = creature.alignment || '';
  const buckets = bucketActions(creature);
  const block = {
    name: clip(creature.name, 80),
    meta: clip([size, type, alignment].filter(Boolean).join(', '), 120),
    ac: whole(creature.armor_class, 0, 40, 10),
    hp: Math.max(1, whole(creature.hit_points, 1, 9999, 1)),
    hpDice: clip(String(creature.hit_dice || '').replace(/\s+/g, ''), 40),
    speed: speedText(creature),
    initiative: whole(creature.initiative_bonus, -10, 30, 0),
    abilities: abilityRecord(creature.ability_scores),
    saves: saveRecord(creature.saving_throws),
    skills: skillsText(creature),
    senses: sensesText(creature),
    darkvision: whole(creature.darkvision_range, 0, 600, 0),
    languages: clip(creature.languages && creature.languages.as_string, 200),
    cr: crLabel(creature.challenge_rating),
    traits: (Array.isArray(creature.traits) ? creature.traits : []).map(mapTrait).filter(Boolean).slice(0, 30),
    ...buckets,
    source,
  };
  if (!/^[0-9d+-]*$/i.test(block.hpDice)) block.hpDice = '';
  return block;
}

function writeJson(name, data) {
  const text = `${JSON.stringify(data)}\n`;
  for (const dir of OUT_DIRS) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
}

async function importDocument(spec, documentsByKey) {
  const document = documentsByKey.get(spec.key);
  if (!document) throw new Error(`Open5e has no document ${spec.key}.`);
  if (isOgl(document) && !NOTICES[spec.key]) {
    throw new Error(`OGL document ${spec.key} has no Section 15 notice.`);
  }
  const source = sourceOf(document);
  const spells = spec.kinds.includes('spells') ? (await listAll('spells', spec.key)).map((row) => mapSpell(row, source)) : [];
  const items = spec.kinds.includes('items') ? (await listAll('magicitems', spec.key)).map((row) => mapItem(row, source)) : [];
  const monsters = spec.kinds.includes('monsters') ? (await listAll('creatures', spec.key)).map((row) => mapCreature(row, source)) : [];
  const payload = {
    source,
    notice: NOTICES[spec.key] || null,
    spells: spells.filter((row) => row.name),
    items: items.filter((row) => row.name),
    monsters: monsters.filter((row) => row.name),
  };
  writeJson(`open5e-${spec.key}.json`, payload);
  console.log(`Imported ${spec.key}: spells=${payload.spells.length} items=${payload.items.length} monsters=${payload.monsters.length}`);
  return {
    ...source,
    notice: payload.notice,
    counts: { spells: payload.spells.length, items: payload.items.length, monsters: payload.monsters.length },
  };
}

async function main() {
  const listed = await getJson(`${API}/documents/?limit=50`);
  const documentsByKey = new Map((listed.results || []).map((row) => [row.key, row]));
  const sources = [];
  for (const spec of DOCUMENTS) {
    sources.push(await importDocument(spec, documentsByKey));
  }
  writeJson('open5e-index.json', {
    sources,
    ogl: OGL_TEXT,
  });
  console.log(`Wrote ${sources.length} Open5e documents.`);
}

main().catch((err) => {
  console.error('Open5e import failed', { message: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
