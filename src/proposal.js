import { checkLanguage, stamp, newLanguage, orderLike } from './lang.js';
import { cardId } from './card.js';
import { languageInfo } from './languages.js';

export const TEMPLATES = { translation: 'translation.yml', card: 'card.yml' };
export const LANGUAGE_CODE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;
const ID = /^[a-z0-9_]{1,60}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_TEXT = 400;
const MAX_NAME = 40;

const isText = (v, max = MAX_TEXT) => typeof v === 'string' && v.length <= max && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => JSON.parse(JSON.stringify(v));

export function changeText(change) {
  return JSON.stringify(change, null, 2);
}

export function readChange(body) {
  const text = String(body || '');
  const blocks = [...text.matchAll(/```[a-zA-Z]*[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```/g)].map((m) => m[1]);
  for (const b of [...blocks, text]) {
    try {
      const v = JSON.parse(b.trim());
      if (isObject(v) && typeof v.kind === 'string') return v;
    } catch {}
  }
  throw new Error('There is no change in this issue. Make one on the Tiny Wizards site and paste it into the Change box.');
}

export function proposalTitle(change, { languages = [] } = {}) {
  if (change.kind === 'translation') {
    const name = languages.find((l) => l.code === change.code)?.name || languageInfo(change.code)?.name || change.code;
    return change.code === 'en' ? 'English wording' : `${name} translation`;
  }
  if (change.kind === 'card') return `New card: ${change.name}`;
  return 'Change';
}

function magicNameIn(oracle, code) {
  return code === 'en' ? oracle?.name : oracle?.printed_names?.[code] ?? oracle?.printed_names?.[code.split('-')[0]];
}

export function applyTranslation(change, { en, base, lang = null, catalog, decks, snapshot, book = null, author = null }) {
  const errors = [];
  const code = change.code;
  if (typeof code !== 'string' || !LANGUAGE_CODE.test(code)) return { errors: [`"${code}" is not a language code. Use one like fr, pt-BR or zh-Hans.`] };
  try { new Intl.PluralRules(code); } catch { return { errors: [`"${code}" is not a language code. Use one like fr, pt-BR or zh-Hans.`] }; }
  const english = code === 'en' ? en : base;
  let next;
  if (lang) {
    next = { ...lang };
  } else if (code === 'en') {
    return { errors: ['English is missing.'] };
  } else {
    const info = languageInfo(code);
    if (!info) return { errors: [`"${code}" is not on the list of languages Magic is printed in (src/languages.js).`] };
    next = newLanguage(code, info.name, info.dir);
  }
  const settings = [];
  if (code !== 'en' && change.subtype_order !== undefined) {
    if (!['last-first', 'first-last'].includes(change.subtype_order)) errors.push('"subtype_order" is last-first or first-last.');
    else {
      const meta = { ...next._meta };
      if (change.subtype_order === 'last-first') meta.subtype_order = 'last-first'; else delete meta.subtype_order;
      if (meta.subtype_order !== next._meta?.subtype_order) settings.push('subtype_order');
      next._meta = meta;
    }
  }
  if (code !== 'en' && change.reviewed === true) {
    next._meta = { ...next._meta, review: { status: 'reviewed', ...(author ? { by: author } : {}) } };
    settings.push('reviewed');
  }
  if (change.text !== undefined && !isObject(change.text)) errors.push('"text" must list sentences by key.');
  const touched = [];
  for (const [key, value] of Object.entries(isObject(change.text) ? change.text : {})) {
    const gender = key.endsWith('.gender') && key.slice(0, -7) in english;
    if (key.startsWith('_') || (!(key in english) && !gender)) { errors.push(`${key}: the game has no sentence with this key.`); continue; }
    if (!isText(value)) { errors.push(`${key}: must be text, at most ${MAX_TEXT} characters.`); continue; }
    if (gender && !/^[a-z]{1,12}$/.test(value)) { errors.push(`${key}: a gender is a short code like m, f or n.`); continue; }
    next[key] = value;
    touched.push(key);
  }
  if (code !== 'en') next = stamp(next, english, touched.filter((k) => k in english));
  next = orderLike(next, english);
  const nextCatalog = clone(catalog);
  const nextDecks = clone(decks);
  const names = [];
  if (change.names !== undefined && !isObject(change.names)) errors.push('"names" must list card names by card id.');
  for (const [id, name] of Object.entries(isObject(change.names) ? change.names : {})) {
    const entry = ID.test(id) && nextCatalog[id];
    if (!entry) { errors.push(`cards.${id}: the game has no card with this id.`); continue; }
    if (code !== 'en' && !entry.name?.en) { errors.push(`cards.${id}: this card has no kid name in English, so it shows its Magic name in every language.`); continue; }
    if (!isText(name, MAX_NAME)) { errors.push(`cards.${id}: a card name is at most ${MAX_NAME} characters.`); continue; }
    const trimmed = name.trim();
    const magic = magicNameIn(snapshot?.oracle?.[entry.oracle_id], code);
    const kid = { ...(entry.name || {}) };
    if (!trimmed || trimmed === magic) delete kid[code]; else kid[code] = trimmed;
    if (Object.keys(kid).length) entry.name = kid; else delete entry.name;
    names.push(id);
  }
  const magicNames = [];
  if (change.magic_names !== undefined && !isObject(change.magic_names)) errors.push('"magic_names" must list card names by card id.');
  for (const [id, name] of Object.entries(isObject(change.magic_names) ? change.magic_names : {})) {
    const entry = ID.test(id) && nextCatalog[id];
    if (!entry) { errors.push(`cards.${id}: the game has no card with this id.`); continue; }
    if (code === 'en') { errors.push(`cards.${id}.magic_name: the English Magic name comes from Scryfall.`); continue; }
    const printed = magicNameIn(snapshot?.oracle?.[entry.oracle_id], code);
    if (printed) { errors.push(`cards.${id}.magic_name: Magic printed this card as "${printed}". That name is used.`); continue; }
    if (!isText(name, MAX_NAME)) { errors.push(`cards.${id}.magic_name: a card name is at most ${MAX_NAME} characters.`); continue; }
    const magic = { ...(entry.magic_name || {}) };
    if (name.trim()) magic[code] = name.trim(); else delete magic[code];
    if (Object.keys(magic).length) entry.magic_name = magic; else delete entry.magic_name;
    magicNames.push(id);
  }
  const deckChanges = [];
  if (change.decks !== undefined && !isObject(change.decks)) errors.push('"decks" must list deck names by deck id.');
  for (const [id, fields] of Object.entries(isObject(change.decks) ? change.decks : {})) {
    const deck = nextDecks.decks.find((d) => d.id === id);
    if (!deck || !isObject(fields)) { errors.push(`decks.${id}: the game has no deck with this id.`); continue; }
    for (const [field, value] of Object.entries(fields)) {
      if (!['name', 'description'].includes(field)) { errors.push(`decks.${id}.${field}: a deck only has a name and a description.`); continue; }
      if (!isText(value, field === 'name' ? MAX_NAME : 200) || !value.trim()) { errors.push(`decks.${id}.${field}: must be text.`); continue; }
      deck[field] = { ...deck[field], [code]: value.trim() };
      deckChanges.push(`${id}.${field}`);
    }
  }
  if (!touched.length && !names.length && !magicNames.length && !deckChanges.length && !settings.length && lang) errors.push('This change does not change anything.');
  const report = checkLanguage(code, next, english, { book });
  const own = new Set(touched);
  for (const e of report.errors) if (own.has(e.key)) errors.push(`${e.key}: ${e.message}`);
  return { code, isNew: !lang, lang: next, catalog: nextCatalog, decks: nextDecks, sentences: touched, names, magicNames, decksChanged: deckChanges, settings, warnings: report.warnings.filter((w) => own.has(w.key)), errors };
}

const focusOk = (f) => Array.isArray(f) && f.length === 2 && f.every((n) => typeof n === 'number' && n >= 0 && n <= 100);
const zoomOk = (z) => typeof z === 'number' && z >= 1 && z <= 4;
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function applyCard(change, { catalog, pool }) {
  const errors = [];
  const row = UUID.test(String(change.oracle_id)) && pool.find((c) => c.oracle_id === change.oracle_id);
  if (!row) return { errors: ['This card is not in the Tiny Wizards card pool (data/pool.csv).'] };
  const id = cardId(row.name);
  if (Object.values(catalog).some((e) => e.oracle_id === row.oracle_id)) errors.push(`${row.name} is already in the game.`);
  const kidName = change.kid_name === undefined || change.kid_name === '' ? null : change.kid_name;
  if (kidName !== null && (!isText(kidName, MAX_NAME) || !kidName.trim())) errors.push(`The kid name is at most ${MAX_NAME} characters.`);
  if (change.printing !== undefined && !UUID.test(String(change.printing))) errors.push('"printing" must be a Scryfall card id.');
  if (change.focus !== undefined && !focusOk(change.focus)) errors.push('"focus" must be two numbers from 0 to 100.');
  if (change.zoom !== undefined && !zoomOk(change.zoom)) errors.push('"zoom" must be a number from 1 to 4.');
  const lines = [];
  for (const l of Array.isArray(change.lines) ? change.lines : []) {
    if (!isObject(l) || !isText(l.line) || (l.kid !== undefined && !isText(l.kid))) { errors.push('Each line needs the Magic text and, if you have one, a kid wording.'); continue; }
    lines.push({ line: l.line, kid: (l.kid || '').trim() });
  }
  if (change.note !== undefined && !isText(change.note, 1000)) errors.push('The note is at most 1000 characters.');
  return {
    id, name: row.name, oracle_id: row.oracle_id, kidName: kidName && kidName.trim() !== row.name ? kidName.trim() : null,
    printing: change.printing || null, focus: (change.focus || [50, 50]).map((n) => round(n)), zoom: round(change.zoom || 1, 2), lines, note: (change.note || '').trim(), errors,
  };
}
