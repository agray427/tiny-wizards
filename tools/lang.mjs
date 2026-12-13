#!/usr/bin/env node
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLanguage, suggestTranslations, stamp, newLanguage, orderLike, phraseKeys, assetText } from '../src/lang.js';
import { loadRules } from '../src/reword.js';
import { catalogCard } from '../src/catalog.js';
import { languageBase } from '../src/words.js';
import { compareMarkdown } from '../src/compare.js';
import { LANGUAGES, languageInfo } from '../src/languages.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `Usage:
  npm run lang -- status [code]          how complete each language is
  npm run lang -- new <code>             start text/<code>.json for a language in src/languages.js
  npm run lang -- todo <code>            missing and changed lines, with suggestions
  npm run lang -- stamp <code> [key...]  mark lines as translated from the current English
  npm run lang -- compare <code>         write docs/translations/<code>.md: every card side by side with English
  npm run lang -- index                  rebuild text/languages.json`;

const [cmd, code, ...rest] = process.argv.slice(2);
const file = (c) => join(ROOT, 'text', `${c}.json`);
const load = async (c) => JSON.parse(await readFile(file(c), 'utf8'));
const save = async (c, d) => writeFile(file(c), JSON.stringify(d, null, 2) + '\n');
const codes = async () => (await readdir(join(ROOT, 'text'))).filter((f) => /^[a-z]{2,3}(-[A-Za-z0-9]+)?\.json$/.test(f)).map((f) => f.slice(0, -5)).sort();
const book = JSON.parse(await readFile(join(ROOT, 'rules/phrasebook.json'), 'utf8'));
const en = await load('en');
const assets = {
  decks: JSON.parse(await readFile(join(ROOT, 'data/decks.json'), 'utf8')),
  cards: JSON.parse(await readFile(join(ROOT, 'data/cards.json'), 'utf8')),
};
const snapshot = JSON.parse(await readFile(join(ROOT, 'data/scryfall.json'), 'utf8'));
assets.snapshot = snapshot;
const enAssets = assetText(assets, 'en');
const settings = JSON.parse(await readFile(join(ROOT, 'data/settings.json'), 'utf8'));
const rules = loadRules(book, settings, snapshot.types);
const cards = Object.keys(assets.cards).map((id) => catalogCard(id, assets.cards, snapshot));
const base = languageBase(en, cards, rules);
const english = (c) => (c === 'en' ? en : base);
const where = (key) => (key.startsWith('decks.') ? 'data/decks.json' : 'data/cards.json');

async function index() {
  const out = [];
  for (const c of await codes()) {
    const lang = await load(c);
    const r = checkLanguage(c, lang, english(c), { book, assets });
    out.push({ code: c, name: lang._meta.name, dir: lang._meta.dir || 'ltr', done: r.done - r.stale.length, total: r.total });
  }
  await writeFile(join(ROOT, 'text/languages.json'), JSON.stringify(out, null, 2) + '\n');
  return out;
}

if (cmd === 'status' || !cmd) {
  for (const c of code ? [code] : await codes()) {
    const r = checkLanguage(c, await load(c), english(c), { book, assets });
    const pct = Math.round(((r.done - r.stale.length) / r.total) * 100);
    console.log(`${c.padEnd(6)} ${String(pct).padStart(3)}%  ${r.missing.length} missing, ${r.stale.length} changed in English, ${r.errors.length} errors, ${r.warnings.length} warnings`);
    for (const e of r.errors) console.log(`  error   ${e.key}: ${e.message}`);
    for (const w of r.warnings) console.log(`  warning ${w.key}: ${w.message}`);
    for (const x of r.extra) console.log(`  unknown ${x} (not in English)`);
    if (r.errors.length) process.exitCode = 1;
  }
} else if (cmd === 'new') {
  if (!code) { console.log(HELP); process.exit(1); }
  if ((await codes()).includes(code)) { console.error(`text/${code}.json already exists.`); process.exit(1); }
  const info = languageInfo(code);
  if (!info) { console.error(`"${code}" is not a language Magic is printed in. Use one of: ${LANGUAGES.map((l) => l.code).join(', ')}`); process.exit(1); }
  await save(code, newLanguage(code, info.name, info.dir));
  await index();
  console.log(`Created text/${code}.json. Next: npm run lang -- todo ${code}`);
} else if (cmd === 'todo') {
  const lang = await load(code);
  const r = checkLanguage(code, lang, english(code), { assets });
  const keys = [...r.missing, ...r.stale.map((s) => s.key)];
  for (const key of keys) {
    if (key in enAssets) {
      console.log(`\n${key}  (add "${code}" next to "en" in ${where(key)})`);
      console.log(`  en:  ${enAssets[key]}`);
      continue;
    }
    const stale = r.stale.find((s) => s.key === key);
    console.log(`\n${key}${stale ? '  (English changed)' : ''}`);
    if (stale && stale.was) console.log(`  was: ${stale.was}`);
    console.log(`  en:  ${english(code)[key]}`);
    for (const s of suggestTranslations(key, lang, english(code))) console.log(`  ${Math.round(s.score * 100)}% ${s.reason === 'previous' ? 'current' : s.from}: ${s.text}`);
  }
  console.log(`\n${keys.length} to do.`);
} else if (cmd === 'stamp') {
  const lang = await load(code);
  await save(code, orderLike(stamp(lang, english(code), rest.length ? rest : phraseKeys(lang)), english(code)));
  await index();
  console.log(`Stamped ${rest.length || 'all'} line(s) in text/${code}.json.`);
} else if (cmd === 'compare') {
  if (!code || code === 'en') { console.log(HELP); process.exit(1); }
  const md = compareMarkdown({ code, lang: await load(code), en, cards, rules, assets });
  await mkdir(join(ROOT, 'docs/translations'), { recursive: true });
  await writeFile(join(ROOT, 'docs/translations', `${code}.md`), md);
  console.log(`Wrote docs/translations/${code}.md`);
} else if (cmd === 'index') {
  console.log((await index()).map((l) => `${l.code} ${l.done}/${l.total}`).join('\n'));
} else {
  console.log(HELP);
}
