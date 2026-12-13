import { loadRules } from './src/reword.js';
import { gameCards } from './src/print.js';
import { useSymbols } from './src/symbols.js';

const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.content || '';
export const REPO = meta('repo');
export const GAME = meta('game');

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const iconUrl = (name) => new URL(`src/icons/${name}.svg`, document.baseURI).href;

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

const files = new Map();
export function getJson(path) {
  if (!files.has(path)) files.set(path, fetch(path).then((r) => { if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`); return r.json(); }));
  return files.get(path);
}
export function getText(path) {
  const key = `text:${path}`;
  if (!files.has(key)) files.set(key, fetch(path).then((r) => { if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`); return r.text(); }));
  return files.get(key);
}

let loaded = null;
export function game() {
  loaded ??= (async () => {
    const [decks, catalog, snapshot, settings, book, en, languages] = await Promise.all(
      ['data/decks.json', 'data/cards.json', 'data/scryfall.json', 'data/settings.json', 'rules/phrasebook.json', 'text/en.json', 'text/languages.json'].map(getJson),
    );
    useSymbols(await getJson('data/symbols.json').catch(() => ({})));
    const rules = loadRules(book, settings, snapshot.types);
    return { decks, catalog, snapshot, settings, book, en, languages, rules, cards: gameCards(catalog, snapshot) };
  })();
  return loaded;
}

export const language = (code) => (code === 'en' ? Promise.resolve(null) : getJson(`text/${code}.json`));

const sizes = new Map();
export function imageSize(url) {
  if (!sizes.has(url)) {
    sizes.set(url, new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
      img.onerror = () => resolve(null);
      img.src = url;
    }));
  }
  return sizes.get(url);
}

export const artUrl = (card) => card.image?.url || '';

export function remember(key, fallback) {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { return { ...fallback }; }
}
export function keep(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

const TABS = {
  print: () => import('./print.js'),
  translate: () => import('./translate.js'),
  card: () => import('./newcard.js'),
  report: () => import('./report.js'),
};

let current = 0;
async function route() {
  const [name, ...rest] = location.hash.slice(1).split('/');
  const tab = TABS[name] ? name : 'print';
  for (const a of document.querySelectorAll('.tabs a')) a.toggleAttribute('aria-current', a.dataset.tab === tab);
  const view = document.getElementById('view');
  const run = ++current;
  view.replaceChildren(el('<p class="loading">Loading…</p>'));
  try {
    const [mod, ctx] = await Promise.all([TABS[tab](), game()]);
    if (run !== current) return;
    view.replaceChildren();
    view.dataset.tab = tab;
    await mod.render(view, ctx, rest.map(decodeURIComponent));
  } catch (e) {
    if (run !== current) return;
    view.replaceChildren(el(`<p class="error">Something went wrong: ${esc(e.message)}</p>`));
    console.error(e);
  }
}

addEventListener('hashchange', route);
route();
