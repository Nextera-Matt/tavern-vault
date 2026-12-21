// Validates a campaign library entry. Text uses the same HTML allowlist as
// character fields. Monster entries reuse the NPC stat-block validator.
const sanitizeHtml = require('sanitize-html');
const { plainText } = require('./character-data');
const { sanitizeStatBlock } = require('./npc-data');

const KINDS = ['spell', 'item', 'monster', 'subclass', 'feature'];
const NAME_MAX = 80;
const TEXT_MAX = 8000;
const SHORT_MAX = 120;
const CLASS_MAX = 40;
const MAX_FEATURES = 20;
const MAX_STORED_BYTES = 24_000;
const MAX_ENTRIES_PER_SESSION = 200;

const SANITIZE_OPTS = {
  allowedTags: ['p', 'br', 'b', 'i', 'strong', 'em'],
  allowedAttributes: {},
};

function cleanText(value, maxLen) {
  if (typeof value !== 'string') return '';
  return sanitizeHtml(value, SANITIZE_OPTS).trim().slice(0, maxLen);
}

function cleanShort(value, maxLen) {
  return plainText(value, maxLen);
}

function wholeNumber(value, min, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

function fail(error) {
  return { ok: false, error };
}

function storedSize(data) {
  return JSON.stringify(data).length;
}

function sanitizeSpell(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const level = wholeNumber(source.level, 0, 9);
  if (level === null) return fail('Spell level must be a whole number from 0 to 9.');
  const description = cleanText(source.description, TEXT_MAX);
  if (!description) return fail('A spell needs a description.');
  const classes = Array.isArray(source.classes)
    ? source.classes.map((name) => cleanShort(name, CLASS_MAX)).filter(Boolean).slice(0, 12)
    : [];
  return {
    ok: true,
    data: {
      level,
      school: cleanShort(source.school, SHORT_MAX),
      castingTime: cleanShort(source.castingTime, SHORT_MAX),
      range: cleanShort(source.range, SHORT_MAX),
      components: cleanShort(source.components, SHORT_MAX),
      duration: cleanShort(source.duration, SHORT_MAX),
      classes,
      description,
    },
  };
}

function sanitizeItem(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const description = cleanText(source.description, TEXT_MAX);
  if (!description) return fail('An item needs a description.');
  return {
    ok: true,
    data: {
      type: cleanShort(source.type, SHORT_MAX),
      rarity: cleanShort(source.rarity, SHORT_MAX),
      requiresAttunement: source.requiresAttunement === true,
      description,
    },
  };
}

function sanitizeMonster(raw, name) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? { ...raw, name } : { name };
  const result = sanitizeStatBlock(source);
  if (!result.ok) return result;
  return { ok: true, data: result.block };
}

function sanitizeFeatureList(raw) {
  if (!Array.isArray(raw)) return [];
  const features = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const level = wholeNumber(item.level, 1, 20);
    const name = cleanShort(item.name, NAME_MAX);
    const description = cleanText(item.description, TEXT_MAX);
    if (level === null || !name || !description) continue;
    features.push({ level, name, description });
    if (features.length >= MAX_FEATURES) break;
  }
  return features;
}

function sanitizeSubclass(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const description = cleanText(source.description, TEXT_MAX);
  const features = sanitizeFeatureList(source.features);
  if (!description && features.length === 0) return fail('A subclass needs a description or at least one feature.');
  return {
    ok: true,
    data: {
      className: cleanShort(source.className, CLASS_MAX),
      description,
      features,
    },
  };
}

function sanitizeFeature(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const description = cleanText(source.description, TEXT_MAX);
  if (!description) return fail('A feature needs a description.');
  const level = source.level == null || source.level === '' ? null : wholeNumber(source.level, 1, 20);
  if (source.level != null && source.level !== '' && level === null) {
    return fail('Feature level must be a whole number from 1 to 20.');
  }
  return {
    ok: true,
    data: {
      className: cleanShort(source.className, CLASS_MAX),
      level,
      description,
    },
  };
}

function sanitizeLibraryEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fail('Send the library entry as an object.');
  }
  const kind = typeof raw.kind === 'string' ? raw.kind : '';
  if (!KINDS.includes(kind)) return fail('Choose spell, item, monster, subclass, or feature.');
  const name = cleanShort(raw.name, NAME_MAX);
  if (!name) return fail('A library entry needs a name.');

  let cleaned;
  if (kind === 'spell') cleaned = sanitizeSpell(raw.data);
  else if (kind === 'item') cleaned = sanitizeItem(raw.data);
  else if (kind === 'monster') cleaned = sanitizeMonster(raw.data, name);
  else if (kind === 'subclass') cleaned = sanitizeSubclass(raw.data);
  else cleaned = sanitizeFeature(raw.data);
  if (!cleaned.ok) return cleaned;
  if (storedSize(cleaned.data) > MAX_STORED_BYTES) return fail('That library entry is too long.');
  return { ok: true, entry: { kind, name, data: cleaned.data } };
}

module.exports = {
  KINDS,
  MAX_ENTRIES_PER_SESSION,
  sanitizeLibraryEntry,
};
