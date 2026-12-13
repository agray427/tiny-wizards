import { parse, argumentsOf, pluralNodes } from './message.js';
import { similarity } from './similar.js';
import { allowedArgs } from './params.js';

const META = '_meta';
const SOURCE = '_source';

export function phraseKeys(obj) {
  return Object.keys(obj).filter((k) => !k.startsWith('_')).sort();
}

const oracleOf = (assets, id) => assets?.snapshot?.oracle?.[assets.cards?.[id]?.oracle_id];

function printedName(assets, id, code) {
  const names = oracleOf(assets, id)?.printed_names || {};
  return names[code] ?? names[code.split('-')[0]] ?? null;
}

function needsMagicName(assets, id, code) {
  const oracle = oracleOf(assets, id);
  return code !== 'en' && !!oracle && !/\bToken\b/.test(oracle.type_line || '') && !printedName(assets, id, code);
}

export function assetText(assets, code) {
  const out = {};
  for (const d of assets?.decks?.decks || []) {
    for (const f of ['name', 'description']) if (typeof d[f]?.[code] === 'string') out[`decks.${d.id}.${f}`] = d[f][code];
  }
  for (const [id, c] of Object.entries(assets?.cards || {})) {
    if (typeof c.name?.[code] === 'string') out[`cards.${id}.name`] = c.name[code];
    const magic = code === 'en' ? oracleOf(assets, id)?.name : c.magic_name?.[code];
    if (typeof magic === 'string') out[`cards.${id}.magic_name`] = magic;
  }
  return out;
}

export function assetKeys(assets, code = 'en') {
  const keys = [];
  for (const d of assets?.decks?.decks || []) keys.push(`decks.${d.id}.name`, `decks.${d.id}.description`);
  for (const [id, c] of Object.entries(assets?.cards || {})) {
    if (needsMagicName(assets, id, code)) keys.push(`cards.${id}.magic_name`);
    if (c.name?.en) keys.push(`cards.${id}.name`);
  }
  return keys;
}

export function checkAssets(code, assets) {
  const report = { missing: [], errors: [], done: 0, total: 0 };
  const en = assetText(assets, 'en'), have = assetText(assets, code);
  for (const key of assetKeys(assets, code)) {
    report.total++;
    if (!(key in en)) report.errors.push({ key, message: 'needs an "en" value' });
    if (key in have) report.done++; else report.missing.push(key);
  }
  return report;
}

export function checkLanguage(code, lang, en, { book = null, assets = null } = {}) {
  const requiredIds = book ? book.abilities.map((a) => a.id) : [];
  const report = { code, missing: [], stale: [], extra: [], errors: [], warnings: [], done: 0, total: 0 };
  const keys = phraseKeys(en);
  report.total = keys.length;
  const source = lang[SOURCE] || {};
  let categories = ['other'];
  try { categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories; } catch { report.errors.push({ key: META, message: `"${code}" is not a language code this browser knows` }); }
  for (const id of requiredIds) if (!(`ability.${id}` in en)) report.errors.push({ key: `ability.${id}`, message: 'English wording missing for a rule in rules/phrasebook.json' });
  for (const tg of book?.targets || []) if (!(`target.${tg.id}` in en)) report.errors.push({ key: `target.${tg.id}`, message: 'English wording missing for a target in rules/phrasebook.json' });
  for (const key of keys) {
    if (typeof lang[key] !== 'string') { report.missing.push(key); continue; }
    if (code !== 'en' && source[key] !== en[key]) report.stale.push({ key, was: source[key] ?? null, now: en[key] });
    try {
      parse(lang[key]);
    } catch (e) {
      report.errors.push({ key, message: e.message });
      continue;
    }
    const want = argumentsOf(en[key]), have = argumentsOf(lang[key]);
    for (const a of want.keys()) if (!have.has(a)) report.errors.push({ key, message: `needs {${a}}` });
    const allowed = book ? new Set([...allowedArgs(key, book), ...want.keys()]) : new Set(want.keys());
    for (const a of have.keys()) if (!allowed.has(a)) report.errors.push({ key, message: `{${a}} is not available here${allowed.size ? ` (use ${[...allowed].sort().map((x) => `{${x}}`).join(', ')})` : ''}` });
    for (const node of pluralNodes(lang[key])) {
      const rules = new Intl.PluralRules(code);
      const covered = (c) => { for (let i = 0; i <= 200; i++) if (rules.select(i) === c && !node.options[`=${i}`]) return false; return true; };
      const missingCats = categories.filter((c) => !node.options[c] && c !== 'other' && !covered(c));
      if (missingCats.length) report.warnings.push({ key, message: `{${node.arg}, plural} has no ${missingCats.join(', ')} form` });
    }
    report.done++;
  }
  for (const key of phraseKeys(lang)) if (!(key in en) && !(key.endsWith('.gender') && key.slice(0, -7) in en)) report.extra.push(key);
  if (assets) {
    const a = checkAssets(code, assets);
    report.missing.push(...a.missing);
    report.errors.push(...a.errors);
    report.done += a.done;
    report.total += a.total;
  }
  return report;
}

export function suggestTranslations(key, lang, en, { limit = 3, min = 0.35 } = {}) {
  const target = en[key];
  const source = lang[SOURCE] || {};
  const out = [];
  if (typeof lang[key] === 'string' && source[key] && source[key] !== target) {
    out.push({ from: key, english: source[key], text: lang[key], score: similarity(source[key], target), reason: 'previous' });
  }
  for (const k of phraseKeys(lang)) {
    if (k === key || typeof lang[k] !== 'string' || !(k in en)) continue;
    if (source[k] !== undefined && source[k] !== en[k]) continue;
    const score = similarity(en[k], target);
    if (score >= min) out.push({ from: k, english: en[k], text: lang[k], score, reason: 'similar' });
  }
  out.sort((a, b) => b.score - a.score || (a.from < b.from ? -1 : 1));
  return out.slice(0, limit).map((s) => ({ ...s, score: Math.round(s.score * 100) / 100 }));
}

export function stamp(lang, en, keys = phraseKeys(lang)) {
  const source = { ...(lang[SOURCE] || {}) };
  for (const k of keys) if (k in en && typeof lang[k] === 'string') source[k] = en[k];
  const sorted = Object.fromEntries(Object.keys(source).sort().map((k) => [k, source[k]]));
  return { ...lang, [SOURCE]: sorted };
}

export function newLanguage(code, name, dir = 'ltr') {
  return { [META]: { name, code, dir, base: 'en' }, [SOURCE]: {} };
}

export function orderLike(lang, en) {
  const out = {};
  if (lang[META]) out[META] = lang[META];
  for (const k of Object.keys(en)) {
    if (!k.startsWith('_') && k in lang) out[k] = lang[k];
    if (`${k}.gender` in lang) out[`${k}.gender`] = lang[`${k}.gender`];
  }
  for (const k of Object.keys(lang)) if (!k.startsWith('_') && !(k in out)) out[k] = lang[k];
  if (lang[SOURCE]) out[SOURCE] = lang[SOURCE];
  return out;
}
