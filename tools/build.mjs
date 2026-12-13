#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cachedImage, imageSize } from './scryfall.mjs';
import { translator, loadRules } from '../src/reword.js';
import { useSymbols } from '../src/symbols.js';
import { cardView } from '../src/card.js';
import { gameCards, printList, printItems, unmatchedWarnings } from '../src/print.js';
import { PAPERS, sheetCss, pagesHtml } from '../src/sheets.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
useSymbols(JSON.parse(await readFile(join(ROOT, 'data/symbols.json'), 'utf8').catch(() => '{}')));
const FONTS = 'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@600;700;800&display=swap';

function parseArgs(argv) {
  const a = { decks: null, lang: 'en', paper: 'letter', copies: 'deck', marks: true, tokens: true, reference: true, out: 'out', bleed: 1 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => argv[++i];
    if (k === '--decks') a.decks = next().split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (k === '--lang') a.lang = next();
    else if (k === '--paper') a.paper = next();
    else if (k === '--copies') a.copies = next();
    else if (k === '--out') a.out = next();
    else if (k === '--bleed') a.bleed = Number(next());
    else if (k === '--no-marks') a.marks = false;
    else if (k === '--no-tokens') a.tokens = false;
    else if (k === '--no-reference') a.reference = false;
    else if (k === '--help' || k === '-h') { console.log(readFileSyncHelp()); process.exit(0); }
    else throw new Error(`Unknown option ${k} (try --help)`);
  }
  if (!PAPERS[a.paper] && a.paper !== 'png') throw new Error(`Unknown paper "${a.paper}". Use letter, a4, card or png.`);
  return a;
}
function readFileSyncHelp() {
  return 'Usage: node tools/build.mjs [--decks w1,u1,b1,r1,g1] [--lang en] [--paper letter|a4|card|png] [--copies deck|one] [--bleed 1] [--no-marks] [--no-tokens] [--no-reference] [--out out]';
}

async function loadJson(p) { return JSON.parse(await readFile(join(ROOT, p), 'utf8')); }

export async function build(opts) {
  const decks = await loadJson('data/decks.json');
  const catalog = await loadJson('data/cards.json');
  const snapshot = await loadJson('data/scryfall.json');
  const en = await loadJson('text/en.json');
  const lang = opts.lang === 'en' ? null : await loadJson(`text/${opts.lang}.json`).catch(() => { throw new Error(`No text/${opts.lang}.json yet. Copy text/en.json to start one.`); });
  const t = translator(lang, en);
  const book = await loadJson('rules/phrasebook.json');
  const settings = await loadJson('data/settings.json');
  const rules = loadRules(book, settings, snapshot.types);
  const known = decks.decks.map((d) => d.id);
  for (const d of opts.decks || []) if (!known.includes(d)) throw new Error(`Unknown deck "${d}". Decks: ${known.join(', ')}`);

  const cards = gameCards(catalog, snapshot);
  const list = printList(decks, cards, settings, { decks: opts.decks, copies: opts.copies, tokens: opts.tokens });
  const cache = join(ROOT, '.cache');
  const ids = [...new Set(list.map((e) => e.id))];
  const downloads = ids.filter((id) => cards[id].image.url).length;
  if (downloads) console.log(`Getting ${downloads} pictures (downloaded once, then kept in .cache/art)...`);
  const views = {};
  for (const id of ids) {
    const file = await cachedImage(cards[id].image, cache);
    views[id] = cardView(cards[id], { t, rules, artUrl: pathToFileURL(file).href, size: await imageSize(file) });
  }
  const iconUrl = (n) => pathToFileURL(join(ROOT, 'src/icons', `${n}.svg`)).href;
  const items = printItems({ list, views, decks, book, t, rules, iconUrl, copies: opts.copies, reference: opts.reference });
  for (const w of unmatchedWarnings(cards, views)) console.warn('warning:', w);
  const html = items.map((i) => i.html);

  const paper = opts.paper === 'png' ? 'card' : opts.paper;
  const page = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}">
    <style>${await readFile(join(ROOT, 'src/card.css'), 'utf8')}${sheetCss(paper, { bleed: opts.bleed })}</style></head>
    <body>${pagesHtml(html, paper, { marks: opts.marks, bleed: opts.bleed })}</body></html>`;
  await mkdir(join(cache, 'build'), { recursive: true });
  const htmlPath = join(cache, 'build', 'cards.html');
  await writeFile(htmlPath, page);

  const { default: puppeteer } = await import('puppeteer');
  const browser = await puppeteer.launch({ args: ['--allow-file-access-from-files', ...(process.env.CI ? ['--no-sandbox'] : [])] });
  try {
    const tab = await browser.newPage();
    const scale = opts.paper === 'png' ? 300 / 96 : 1;
    await tab.setViewport({ width: 1200, height: 1200, deviceScaleFactor: scale });
    await tab.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle0' });
    await tab.evaluate(() => document.fonts.ready);
    const outDir = resolve(opts.out);
    await mkdir(outDir, { recursive: true });
    const name = `tiny-wizards-${opts.lang}-${(opts.decks || ['all']).join('-')}`;
    if (opts.paper === 'png') {
      const pages = await tab.$$('.tw-page');
      const dir = join(outDir, `${name}-png`);
      await mkdir(dir, { recursive: true });
      for (let i = 0; i < pages.length; i++) {
        const e = items[i];
        await pages[i].screenshot({ path: join(dir, `${String(i + 1).padStart(3, '0')}-${e.deck}-${e.name.replace(/[^a-z0-9]+/gi, '-')}.png`) });
      }
      console.log(`Wrote ${pages.length} PNGs to ${dir}`);
    } else {
      const file = join(outDir, `${name}-${opts.paper}.pdf`);
      await tab.pdf({ path: file, preferCSSPageSize: true, printBackground: true });
      console.log(`Wrote ${file} (${items.length} cards)`);
    }
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  build(parseArgs(process.argv.slice(2))).catch((e) => { console.error(e.message); process.exit(1); });
}
