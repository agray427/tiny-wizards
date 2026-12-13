#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRules, translator } from '../src/reword.js';
import { kidify, patternIndex } from '../src/kidify.js';
import { cardView } from '../src/card.js';
import { cardFromScryfall } from '../src/model.js';
import { cardByName } from './scryfall.mjs';
import { catalogCard } from '../src/catalog.js';
import { usage } from '../src/phrasebook.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `Usage:
  npm run kidify -- --all                         every line on every card in data/cards.json and the rule it matched
  npm run kidify -- "Card Name" [--lang en] [--json]
  npm run kidify -- --text "Rules text" [--name "Card Name"] [--type Instant]`;

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const flag = (k) => args.includes(k);
if (!args.length || flag('--help')) { console.log(HELP); process.exit(0); }

const json = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));
const snapshot = await json('data/scryfall.json');
const rules = loadRules(await json('rules/phrasebook.json'), await json('data/settings.json'), snapshot.types);
const index = patternIndex(rules);
const en = await json('text/en.json');
const code = opt('--lang') || 'en';
const t = translator(code === 'en' ? null : await json(`text/${code}.json`), en);

if (flag('--all')) {
  const catalog = await json('data/cards.json');
  const cards = Object.keys(catalog).map((id) => catalogCard(id, catalog, snapshot));
  const { used } = usage(rules, cards);
  for (const [key, names] of used) console.log(`${key}\n    ${names.join(', ')}`);
  const missing = cards.flatMap((c) => kidify(rules, index, c).unmatched.map((u) => `${c.name}: ${u.line}`));
  console.log(missing.length ? `\nNo rule yet:\n${missing.map((m) => `  ${m}`).join('\n')}` : '\nEvery line on every card has a rule.');
  process.exit(missing.length ? 1 : 0);
}

const raw = opt('--text') !== undefined
  ? { name: opt('--name') || 'This Card', type_line: opt('--type') || 'Instant', oracle_text: opt('--text').replace(/\\n/g, '\n') }
  : await cardByName(args.find((a) => !a.startsWith('--')));
const card = cardFromScryfall(raw, { types: snapshot.types });


const result = kidify(rules, index, card);
if (flag('--json')) { console.log(JSON.stringify(result, null, 2)); process.exit(0); }

const m = cardView(card, { t, rules });
console.log(`\n${m.title}${m.subtitle ? `  (${m.subtitle})` : ''}`);
console.log(`  ${m.typeText}`);
if (m.keywords.length) console.log(`  ${m.keywords.map((k) => k.label).join(', ')}`);
for (const a of m.abilities) console.log(`  ${a.text}`);
if (m.power !== undefined) console.log(`  ${m.power}/${m.toughness}`);
if (!result.unmatched.length) { console.log('\nEvery line has kid wording.'); process.exit(0); }

for (const u of result.unmatched) {
  console.log(`\nNo rule yet for: "${u.line}"`);
  if (u.kind === 'keyword') console.log('  Looks like a keyword. Add it to "keywords" in rules/phrasebook.json with an icon.');
  const close = u.suggestions.filter((s) => s.similarity >= 0.2);
  if (close.length) console.log('  Closest rules:');
  for (const s of close) {
    const diff = s.changes.map((c) => (c.op === '~' ? `${c.from} -> ${c.to}` : `${c.op}${c.word}`)).join(', ');
    console.log(`    ${s.id.padEnd(12)} ${Math.round(s.similarity * 100)}%  "${s.pattern}"${diff ? `\n${' '.repeat(23)}differs: ${diff}` : ''}`);
  }
  console.log(`  Draft pattern: "${u.draft}"`);
}
process.exit(1);
