#!/usr/bin/env node
import { readFile, writeFile, access } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchSymbology, fetchCollection, fetchPrinting, cardByName, oracleOf, printingOf, tokenPrintings, fetchTypeCatalogs, fetchPrintedNames } from './scryfall.mjs';
import { checkCatalog } from '../src/catalog.js';
import { cardId } from '../src/card.js';
import { LANGUAGES } from '../src/languages.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `Usage:
  npm run cards -- add "Magic Name" [printing]     add a card (art from that printing, or Scryfall's default)
  npm run cards -- art <id> <printing>             use the art from another printing
                                                   (a printing is set/number, like m10/9, or a Scryfall card id)
  npm run cards -- sync [--refresh] [--slow]       fetch anything data/scryfall.json is missing,
                                                   including each card's Magic name in every language Magic is printed in
  npm run cards -- check                           make sure every card has what it needs`;

const load = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));
const sorted = (o, by) => Object.fromEntries(Object.entries(o).sort(by));
const pretty = (o) => JSON.stringify(o, null, 2).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]') + '\n';
const exists = (p) => access(join(ROOT, p)).then(() => true, () => false);

const [cmd, ...args] = process.argv.slice(2);
const catalog = await load('data/cards.json');
const snapshot = await load('data/scryfall.json');

const languages = LANGUAGES.map((l) => l.code).filter((c) => c !== 'en');

async function syncPrintedNames({ refresh = false, pause = 0 } = {}) {
  let fetched = 0;
  for (const code of languages) {
    const ids = Object.keys(snapshot.oracle).filter((o) => refresh || !(code in (snapshot.oracle[o].printed_names || {})));
    if (!ids.length) continue;
    const names = await fetchPrintedNames(ids, code, { pause });
    for (const o of ids) snapshot.oracle[o].printed_names = { ...snapshot.oracle[o].printed_names, [code]: names.get(o) ?? null };
    fetched += ids.length;
  }
  return fetched;
}

function remember(c) {
  snapshot.oracle[c.oracle_id] = { ...oracleOf(c), ...pickNames(snapshot.oracle[c.oracle_id]) };
  snapshot.printings[c.id] = printingOf(c);
}
const pickNames = (o) => (o?.printed_names ? { printed_names: o.printed_names } : {});

async function linkTokens(found) {
  const wanted = [...new Set(found.flatMap(tokenPrintings))];
  const tokens = new Map((wanted.length ? await fetchCollection(wanted.map((id) => ({ id }))) : []).map((t) => [t.id, t]));
  for (const c of found) {
    const ids = [...new Set(tokenPrintings(c).map((p) => tokens.get(p)?.oracle_id).filter((o) => o && o !== c.oracle_id))];
    if (ids.length) snapshot.oracle[c.oracle_id].tokens = ids;
    else delete snapshot.oracle[c.oracle_id].tokens;
  }
  for (const t of tokens.values()) {
    if (Object.values(catalog).some((e) => e.oracle_id === t.oracle_id)) continue;
    const id = cardId(t.name);
    if (catalog[id]) { console.error(`A card makes a "${t.name}" token (${t.set}/${t.collector_number}) whose id "${id}" is taken by another card. Add it by hand under another id.`); process.exitCode = 1; continue; }
    remember(t);
    catalog[id] = { oracle_id: t.oracle_id, art: { source: 'scryfall', id: t.id, focus: [50, 50], zoom: 1 } };
    console.log(`Added the "${t.name}" token as "${id}".`);
  }
}

async function save() {
  const usedOracle = new Set(Object.values(catalog).map((e) => e.oracle_id));
  const usedPrintings = new Set(Object.values(catalog).map((e) => e.art.id));
  const oracle = Object.fromEntries(Object.entries(snapshot.oracle).filter(([k]) => usedOracle.has(k)));
  const printings = Object.fromEntries(Object.entries(snapshot.printings).filter(([k]) => usedPrintings.has(k)));
  const byName = ([ka, a], [kb, b]) => a.name.localeCompare(b.name) || ka.localeCompare(kb);
  await writeFile(join(ROOT, 'data/scryfall.json'), pretty({ types: snapshot.types, oracle: sorted(oracle, byName), printings: sorted(printings, byName) }));
  await writeFile(join(ROOT, 'data/cards.json'), pretty(sorted(catalog, ([a], [b]) => a.localeCompare(b))));
}


if (cmd === 'add') {
  const [name, printing] = args;
  if (!name) { console.log(HELP); process.exit(1); }
  const c = printing ? await fetchPrinting(printing) : await cardByName(name);
  const id = cardId(c.name);
  if (catalog[id]) { console.error(`"${id}" is already in data/cards.json. To change its art: npm run cards -- art ${id} <set/number>`); process.exit(1); }
  if (printing && cardId(name) !== id) { console.error(`${printing} is "${c.name}", not "${name}".`); process.exit(1); }
  remember(c);
  catalog[id] = { oracle_id: c.oracle_id, art: { source: 'scryfall', id: c.id, focus: [50, 50], zoom: 1 } };
  await linkTokens([c]);
  await syncPrintedNames();
  await save();
  console.log(`Added "${id}" (${c.name}, art from ${c.set}/${c.collector_number} by ${c.artist}).`);
  const printed = Object.entries(snapshot.oracle[c.oracle_id].printed_names || {}).map(([k, v]) => `${k}: ${v ?? '(never printed)'}`);
  if (printed.length) console.log(`Magic names: ${printed.join(', ')}.`);
  console.log(`If it needs a kid name, add "name": { "en": "..." } in data/cards.json. Then add { "id": "${id}", "count": 4 } to a deck in data/decks.json.`);
} else if (cmd === 'art') {
  const [id, printing] = args;
  if (!catalog[id] || !printing) { console.log(HELP); process.exit(1); }
  const c = await fetchPrinting(printing);
  if (c.oracle_id !== catalog[id].oracle_id) { console.error(`${printing} is "${c.name}", a different card.`); process.exit(1); }
  remember(c);
  catalog[id].art = { source: 'scryfall', id: c.id, focus: [50, 50], zoom: 1 };
  await save();
  console.log(`"${id}" now uses the art from ${c.set}/${c.collector_number} by ${c.artist}. Its framing was reset to the centre.`);
} else if (cmd === 'sync') {
  const refresh = args.includes('--refresh');
  const pause = args.includes('--slow') ? 5000 : 0;
  const wanted = [];
  for (const e of Object.values(catalog)) {
    if (refresh || !snapshot.printings[e.art.id] || !snapshot.oracle[e.oracle_id]) wanted.push({ id: e.art.id });
  }
  const unique = [...new Map(wanted.map((w) => [JSON.stringify(w), w])).values()];
  const types = refresh || !snapshot.types;
  if (types) snapshot.types = await fetchTypeCatalogs();
  const found = unique.length ? await fetchCollection(unique, { pause }) : [];
  for (const c of found) {
    snapshot.oracle[c.oracle_id] = { ...oracleOf(c), ...pickNames(snapshot.oracle[c.oracle_id]) };
    if (unique.some((w) => w.id === c.id)) snapshot.printings[c.id] = printingOf(c);
  }
  if (found.length) await linkTokens(found);
  const named = await syncPrintedNames({ refresh, pause });
  const symbolsFile = join(ROOT, 'data/symbols.json');
  let symbols = false;
  if (refresh || !(await exists('data/symbols.json'))) {
    const fresh = JSON.stringify(await fetchSymbology(), null, 2) + '\n';
    const old = await readFile(symbolsFile, 'utf8').catch(() => '');
    if (fresh !== old) { await writeFile(symbolsFile, fresh); symbols = true; }
  }
  await save();
  const did = [types && 'the type lists', found.length && `${found.length} card(s)`, named && `${named} card name(s) in ${languages.join(', ')}`, symbols && 'the card symbols'].filter(Boolean);
  console.log(did.length ? `Fetched ${did.join(', ')}.` : 'data/scryfall.json already has everything. Nothing was fetched.');
} else if (cmd === 'check') {
  const errors = checkCatalog(catalog, snapshot, { cardId });
  for (const e of errors) console.log(e);
  console.log(errors.length ? `${errors.length} problem(s).` : 'Every card has what it needs.');
  if (errors.length) process.exitCode = 1;
} else {
  console.log(HELP);
}
