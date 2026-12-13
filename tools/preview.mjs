#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cachedImage, imageSize } from './scryfall.mjs';
import { loadRules, translator } from '../src/reword.js';
import { useSymbols } from '../src/symbols.js';
import { cardView, cardHtml } from '../src/card.js';
import { gameCards } from '../src/print.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
useSymbols(JSON.parse(await readFile(join(ROOT, 'data/symbols.json'), 'utf8').catch(() => '{}')));
const OUT = join(ROOT, '.proposal');
const FONTS = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@600;700;800&display=swap';
const MAX = 6;
const read = async (p) => (existsSync(p) ? JSON.parse(await readFile(p, 'utf8')) : null);

async function side(dir, code) {
  const catalog = await read(join(dir, 'data/cards.json'));
  const snapshot = await read(join(dir, 'data/scryfall.json'));
  const rules = loadRules(await read(join(ROOT, 'rules/phrasebook.json')), await read(join(dir, 'data/settings.json')), snapshot.types);
  const en = await read(join(dir, 'text/en.json'));
  const lang = code === 'en' ? null : await read(join(dir, `text/${code}.json`));
  return { cards: gameCards(catalog, snapshot), t: translator(lang, en), rules, exists: code === 'en' || !!lang };
}

const signature = (v) => JSON.stringify([v.title, v.subtitle, v.typeText, v.keywords.map((k) => k.label), v.abilities.map((a) => a.text), v.unmatched, v.artUrl, v.focus, v.zoom]);

async function view(s, id, kidLines = null) {
  const card = kidLines ? { ...s.cards[id], kidLines } : s.cards[id];
  if (!card) return null;
  const file = await cachedImage(card.image, join(ROOT, '.cache'));
  return cardView(card, { t: s.t, rules: s.rules, artUrl: pathToFileURL(file).href, size: await imageSize(file) });
}

const result = await read(join(OUT, 'result.json'));
if (!result?.ok || !result.previews) process.exit(0);
const code = result.previews.lang;
const before = await side(join(OUT, 'before'), code);
const after = await side(ROOT, code);
let ids = result.previews.cards;
if (!ids) {
  ids = [];
  for (const id of Object.keys(after.cards)) {
    const a = await view(after, id), b = before.exists ? await view(before, id) : null;
    if (!b || signature(a) !== signature(b)) ids.push(id);
    if (ids.length >= MAX) break;
  }
}
if (!ids.length) process.exit(0);

const iconUrl = (n) => pathToFileURL(join(ROOT, 'src/icons', `${n}.svg`)).href;
const css = await readFile(join(ROOT, 'src/card.css'), 'utf8');
const { default: puppeteer } = await import('puppeteer');
const browser = await puppeteer.launch({ args: ['--allow-file-access-from-files', ...(process.env.CI ? ['--no-sandbox'] : [])] });
const shots = [];
await mkdir(join(OUT, 'previews'), { recursive: true });
try {
  const tab = await browser.newPage();
  await tab.setViewport({ width: 900, height: 700, deviceScaleFactor: 2 });
  for (const id of ids) {
    const b = before.exists ? await view(before, id) : null;
    const a = await view(after, id, result.kind === 'card' ? Object.fromEntries((result.lines || []).filter((l) => l.kid).map((l) => [l.line, l.kid])) : null);
    const col = (label, v) => `<figure><figcaption>${label}</figcaption>${v ? cardHtml(v, { iconUrl }) : '<div class="none">New</div>'}</figure>`;
    const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>${css}
      body { margin: 0; background: #f6f4f9; font: 600 15px 'Nunito', sans-serif; color: #333; }
      main { display: inline-flex; gap: 24px; padding: 20px; }
      figure { margin: 0; width: 63mm; } figcaption { margin-bottom: 8px; }
      .none { width: 63mm; aspect-ratio: 63/88; border: 2px dashed #ccc; border-radius: 12px; display: flex; align-items: center; justify-content: center; color: #999; }
    </style><main>${col('Before', b)}${col('After', a)}</main>`;
    const file = join(OUT, 'previews', `${id}.html`);
    await writeFile(file, html);
    await tab.goto(pathToFileURL(file).href, { waitUntil: 'networkidle0' });
    await tab.evaluate(() => document.fonts.ready);
    const box = await tab.$('main');
    const png = join(OUT, 'previews', `${id}.png`);
    await box.screenshot({ path: png });
    shots.push({ id, name: after.cards[id].name, png });
  }
} finally {
  await browser.close();
}

const repo = process.env.GITHUB_REPOSITORY;
if (!repo) {
  console.log(`Wrote ${shots.length} previews to ${join(OUT, 'previews')}`);
  process.exit(0);
}
const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8' });
const branch = 'previews';
try { gh('api', `repos/${repo}/git/ref/heads/${branch}`); } catch {
  const sha = JSON.parse(gh('api', `repos/${repo}/git/ref/heads/main`)).object.sha;
  gh('api', '-X', 'POST', `repos/${repo}/git/refs`, '-f', `ref=refs/heads/${branch}`, '-f', `sha=${sha}`);
}
const folder = `proposal-${result.issue}/${process.env.GITHUB_RUN_ID || Date.now()}`;
const lines = ['**Before and after**', ''];
for (const s of shots) {
  const path = `${folder}/${s.id}.png`;
  const body = JSON.stringify({ message: `Preview for #${result.issue}`, branch, content: (await readFile(s.png)).toString('base64') });
  await writeFile(join(OUT, 'upload.json'), body);
  gh('api', '-X', 'PUT', `repos/${repo}/contents/${path}`, '--input', join(OUT, 'upload.json'));
  lines.push(`![${s.name}, before and after](https://github.com/${repo}/raw/${branch}/${path})`);
}
await writeFile(join(OUT, 'previews.md'), lines.join('\n') + '\n');
console.log(`Uploaded ${shots.length} previews to the ${branch} branch.`);
