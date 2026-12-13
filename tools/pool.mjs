#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchJson } from './scryfall.mjs';
import { textLength, poolCsv, readPoolCsv, keywordCheck } from '../src/pool.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `Usage:
  npm run pool -- sync [--slow]   run the query in data/pool.json on Scryfall and rewrite data/pool.csv
  npm run pool -- check           make sure removals and deck cards line up with the pool`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const [cmd, ...args] = process.argv.slice(2);
const config = JSON.parse(await readFile(join(ROOT, 'data/pool.json'), 'utf8'));
const csvPath = join(ROOT, 'data/pool.csv');

if (cmd === 'sync') {
  const pause = args.includes('--slow') ? 1000 : 150;
  const found = [];
  let url = `https://api.scryfall.com/cards/search?unique=cards&order=name&q=${encodeURIComponent(config.query)}`;
  for (let page = 1; url; page++) {
    const res = await fetchJson(url);
    if (res.object === 'error') throw new Error(res.details);
    found.push(...res.data);
    if (page % 20 === 0 || !res.has_more) console.log(`Page ${page}: ${found.length} of ${res.total_cards} cards`);
    url = res.has_more ? res.next_page : null;
    if (url) await wait(pause);
  }
  const abilities = (await fetchJson('https://api.scryfall.com/catalog/keyword-abilities')).data;
  const offList = keywordCheck(config.keywords, abilities);
  const anyKeyword = keywordCheck([], abilities);
  const removed = new Map(config.remove.map((r) => [r.name.toLowerCase(), r]));
  const cut = new Map();
  const used = new Set();
  const plain = found.filter((c) => {
    const off = offList(c);
    for (const k of off) cut.set(k, (cut.get(k) || 0) + 1);
    for (const k of anyKeyword(c)) used.add(k.toLowerCase());
    return !off.length;
  });
  const short = plain.filter((c) => textLength(c) <= config.max_text_length);
  const kept = short.filter((c) => !removed.has(c.name.toLowerCase()));
  const before = new Set(readPoolCsv(await readFile(csvPath, 'utf8').catch(() => '')).map((c) => c.oracle_id));
  const after = new Set(kept.map((c) => c.oracle_id));
  await writeFile(csvPath, poolCsv(kept));
  console.log(`${found.length} match the query, ${found.length - plain.length} use keywords not on the list, ${plain.length - short.length} have more than ${config.max_text_length} characters of rules text, ${short.length - kept.length} are removed by hand.`);
  console.log(`data/pool.csv: ${kept.length} cards (${[...after].filter((x) => !before.has(x)).length} new, ${[...before].filter((x) => !after.has(x)).length} gone).`);
  const top = [...cut].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 15);
  if (top.length) console.log(`Keywords that kept the most cards out: ${top.map(([k, n]) => `${k} ${n}`).join(', ')}`);
  for (const k of config.keywords) if (!used.has(k.toLowerCase())) console.warn(`warning: "${k}" in keywords is not used by any card from the query`);
  for (const r of config.remove) if (!found.some((c) => c.name.toLowerCase() === r.name.toLowerCase())) console.warn(`warning: "${r.name}" in remove does not match any card from the query`);
} else if (cmd === 'check') {
  const pool = readPoolCsv(await readFile(csvPath, 'utf8'));
  const ids = new Set(pool.map((c) => c.oracle_id));
  const catalog = JSON.parse(await readFile(join(ROOT, 'data/cards.json'), 'utf8'));
  const snapshot = JSON.parse(await readFile(join(ROOT, 'data/scryfall.json'), 'utf8'));
  let problems = 0;
  for (const [id, e] of Object.entries(catalog)) {
    const o = snapshot.oracle[e.oracle_id];
    if (/\b(Basic|Token)\b/.test(o?.type_line || '')) continue;
    if (!ids.has(e.oracle_id)) { console.log(`${id} (${o?.name}) is in a deck but not in data/pool.csv`); problems++; }
  }
  console.log(problems ? `${problems} problem(s).` : `Every deck card is in the pool of ${pool.length} cards.`);
  if (problems) process.exitCode = 1;
} else {
  console.log(HELP);
}
