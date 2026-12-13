#!/usr/bin/env node
import { createReadStream, createWriteStream } from 'node:fs';
import { readFile, writeFile, mkdir, access, readdir, rm } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchJson } from './scryfall.mjs';
import { loadRules } from '../src/reword.js';
import { analyze, canonicalLines, usage } from '../src/phrasebook.js';
import { cardFromScryfall } from '../src/model.js';
import { shapeOf } from '../src/corpus.js';
import { readPoolCsv } from '../src/pool.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, '.cache', 'scryfall', 'bulk');
const UA = 'TinyWizards/1.0 (+https://github.com/agray427/tiny-wizards)';
const exists = (p) => access(p).then(() => true, () => false);

async function bulkFile({ refresh = false } = {}) {
  await mkdir(DIR, { recursive: true });
  const have = (await readdir(DIR)).filter((f) => f.endsWith('.jsonl.gz')).sort();
  if (have.length && !refresh) return join(DIR, have.at(-1));
  const meta = await fetchJson('https://api.scryfall.com/bulk-data/oracle-cards');
  const name = meta.jsonl_download_uri.split('/').pop();
  const file = join(DIR, name);
  if (!(await exists(file))) {
    console.log(`Downloading ${name} (${Math.round(meta.compressed_size / 1e6)} MB, once)...`);
    const res = await fetch(meta.jsonl_download_uri, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`Could not download ${meta.jsonl_download_uri}`);
    await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
    for (const old of have) await rm(join(DIR, old));
  }
  return file;
}

async function* bulkCards(file) {
  const lines = createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const line of lines) if (line.trim()) yield JSON.parse(line);
}

export async function loadPool(opts) {
  const file = await bulkFile(opts);
  const allowed = new Set(readPoolCsv(await readFile(join(ROOT, 'data/pool.csv'), 'utf8')).map((c) => c.oracle_id));
  const pool = [];
  for await (const c of bulkCards(file)) if (allowed.has(c.oracle_id)) pool.push(c);
  pool.sort((a, b) => (a.name < b.name ? -1 : 1));
  return { file, pool };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const { file, pool } = await loadPool({ refresh: args.includes('--refresh') });
  const snapshot = JSON.parse(await readFile(join(ROOT, 'data/scryfall.json'), 'utf8'));
  const rules = loadRules(JSON.parse(await readFile(join(ROOT, 'rules/phrasebook.json'), 'utf8')), {}, snapshot.types);
  let lines = 0, matched = 0, full = 0;
  const shapes = new Map();
  for (const raw of pool) {
    const card = cardFromScryfall(raw, { types: snapshot.types });
    const parts = analyze(rules, card);
    const n = canonicalLines(card).length;
    lines += n; matched += n - parts.unmatched.length;
    if (!parts.unmatched.length) full++;
    for (const u of parts.unmatched) {
      const s = shapeOf(u.line, rules.book);
      if (!shapes.has(s)) shapes.set(s, []);
      shapes.get(s).push(card.name);
    }
  }
  const top = [...shapes].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
  const { used } = usage(rules, pool);
  const report = {
    phrasebook: rules.fingerprint,
    source: file.split('/').pop(),
    pool: { cards: pool.length, lines },
    covered: { cards: full, lines: matched },
    rules: Object.fromEntries([...used].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, names]) => [k, names.length])),
    next: top.slice(0, 200).map(([shape, names]) => ({ shape, cards: names.length, examples: names.slice(0, 3) })),
  };
  await writeFile(join(ROOT, 'rules/coverage.json'), JSON.stringify(report, null, 1) + '\n');
  console.log(`${file.split('/').pop()}: ${pool.length} cards in data/pool.csv, ${lines} lines`);
  console.log(`cards fully covered: ${full} (${((100 * full) / pool.length).toFixed(1)}%), lines covered: ${matched} (${((100 * matched) / lines).toFixed(1)}%)`);
  const n = Number(args[args.indexOf('--top') + 1]) || 40;
  for (const [s, names] of top.slice(0, n)) console.log(`${String(names.length).padStart(5)}  ${s}`);
}
