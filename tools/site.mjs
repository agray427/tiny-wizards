#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm, cp, readdir, stat } from 'node:fs/promises';
import { join, dirname, resolve, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HELP = `Usage:
  npm run site                       serve the site at http://localhost:5173 while you work on it
  npm run site -- build <dir>        copy the site and the files it reads into <dir>
  npm run site -- pdfs <dir>         build ready-made PDFs for every finished language into <dir>/pdf`;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.csv': 'text/csv; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf' };
const SHARED = ['src', 'data', 'text', 'rules'];

function resolvePath(url) {
  const path = normalize(decodeURIComponent(new URL(url, 'http://x').pathname)).replace(/^\/+/, '');
  if (path.includes('..')) return null;
  const top = path.split('/')[0];
  if (top === 'pdf') return join(ROOT, '.cache', 'site', path);
  return SHARED.includes(top) ? join(ROOT, path) : join(ROOT, 'site', path || 'index.html');
}

async function serve(port) {
  createServer(async (req, res) => {
    const file = resolvePath(req.url);
    try {
      const s = file && (await stat(file));
      const target = s?.isDirectory() ? join(file, 'index.html') : file;
      const body = await readFile(target);
      res.writeHead(200, { 'Content-Type': TYPES[extname(target)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      res.end(body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    }
  }).listen(port, () => console.log(`Tiny Wizards site at http://localhost:${port}`));
}

async function build(dir) {
  const out = resolve(dir);
  await rm(out, { recursive: true, force: true });
  await cp(join(ROOT, 'site'), out, { recursive: true });
  await cp(join(ROOT, 'src'), join(out, 'src'), { recursive: true });
  await mkdir(join(out, 'data'), { recursive: true });
  for (const f of ['cards.json', 'decks.json', 'scryfall.json', 'settings.json', 'symbols.json', 'pool.json', 'pool.csv']) await cp(join(ROOT, 'data', f), join(out, 'data', f));
  await cp(join(ROOT, 'text'), join(out, 'text'), { recursive: true });
  await mkdir(join(out, 'rules'), { recursive: true });
  await cp(join(ROOT, 'rules/phrasebook.json'), join(out, 'rules/phrasebook.json'));
  await writeFile(join(out, '.nojekyll'), '');
  console.log(`Wrote the site to ${out}`);
}

async function pdfs(dir) {
  const { build: buildPdf } = await import('./build.mjs');
  const out = join(resolve(dir), 'pdf');
  await mkdir(out, { recursive: true });
  const languages = JSON.parse(await readFile(join(ROOT, 'text/languages.json'), 'utf8')).filter((l) => l.done === l.total);
  const list = [];
  for (const l of languages) {
    for (const paper of ['letter', 'a4']) {
      await buildPdf({ decks: null, lang: l.code, paper, copies: 'deck', marks: true, tokens: true, reference: true, out, bleed: 1 });
      const file = `tiny-wizards-${l.code}-all-${paper}.pdf`;
      list.push({ lang: l.code, paper, file, size: (await stat(join(out, file))).size });
    }
  }
  for (const f of await readdir(out)) if (/\.(svg|dxf)$/.test(f)) await rm(join(out, f));
  await writeFile(join(out, 'index.json'), JSON.stringify(list, null, 2) + '\n');
  console.log(`Wrote ${list.length} PDFs to ${out}`);
}

const [cmd, arg] = process.argv.slice(2);
if (!cmd || cmd === 'serve') await serve(Number(arg) || 5173);
else if (cmd === 'build' && arg) await build(arg);
else if (cmd === 'pdfs' && arg) await pdfs(arg);
else console.log(HELP);
