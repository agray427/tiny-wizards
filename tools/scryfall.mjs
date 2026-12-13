import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { scryfallLang } from '../src/languages.js';

const UA = 'TinyWizards/1.0 (+https://github.com/agray427/tiny-wizards)';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (p) => access(p).then(() => true, () => false);

export async function fetchJson(url, body) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { 'User-Agent': UA, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    await wait(120);
    if (res.status === 429) { await wait(1500 * (attempt + 1)); continue; }
    if (!res.ok && res.status !== 404) throw new Error(`Scryfall ${res.status} for ${url}`);
    return res.json();
  }
  throw new Error(`Scryfall kept rate-limiting ${url}`);
}

function parsePrinting(printing) {
  const [set, collector_number] = String(printing).split('/');
  if (!set || !collector_number) throw new Error(`"${printing}" should look like set/number, for example m10/9`);
  return { set: set.toLowerCase(), collector_number };
}

const ORACLE_FIELDS = ['name', 'mana_cost', 'cmc', 'type_line', 'oracle_text', 'power', 'toughness', 'colors', 'color_identity', 'produced_mana', 'keywords'];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

export function oracleOf(c) {
  const o = pick(c, ORACLE_FIELDS);
  if (c.card_faces) o.card_faces = c.card_faces.map((f) => pick(f, ORACLE_FIELDS));
  return o;
}

export const tokenPrintings = (c) => (c.all_parts || []).filter((p) => p.component === 'token').map((p) => p.id);

export async function fetchTypeCatalogs() {
  const get = async (name) => (await fetchJson(`https://api.scryfall.com/catalog/${name}`)).data;
  const subtypes = [];
  for (const name of ['creature-types', 'land-types', 'artifact-types', 'enchantment-types', 'spell-types']) subtypes.push(...(await get(name)));
  return { supertypes: await get('supertypes'), card_types: await get('card-types'), subtypes: [...new Set(subtypes)].sort() };
}


export async function fetchPrintedNames(oracleIds, code, { pause = 0 } = {}) {
  const out = new Map();
  if (!scryfallLang(code)) return out;
  for (let i = 0; i < oracleIds.length; i += 15) {
    if (i && pause) await wait(pause);
    const batch = oracleIds.slice(i, i + 15);
    const q = `lang:${scryfallLang(code)} (${batch.map((id) => `oracleid:${id}`).join(' or ')})`;
    let url = `https://api.scryfall.com/cards/search?q=${encodeURIComponent(q)}&unique=prints&order=released&dir=desc&include_extras=true`;
    while (url) {
      const page = await fetchJson(url);
      for (const c of page.data || []) {
        const name = c.printed_name ?? c.card_faces?.map((f) => f.printed_name).filter(Boolean).join(' // ');
        if (name && !out.has(c.oracle_id)) out.set(c.oracle_id, name);
      }
      url = page.has_more && !batch.every((id) => out.has(id)) ? page.next_page : null;
    }
  }
  return out;
}

export function printingOf(c) {
  return {
    oracle_id: c.oracle_id, name: c.name, set: c.set, collector_number: c.collector_number,
    artist: c.artist, illustration_id: c.illustration_id,
    art_crop: (c.image_uris || c.card_faces?.[0]?.image_uris || {}).art_crop,
  };
}

export async function fetchCollection(identifiers, { pause = 0 } = {}) {
  const out = [];
  for (let i = 0; i < identifiers.length; i += 75) {
    if (i && pause) await wait(pause);
    const res = await fetchJson('https://api.scryfall.com/cards/collection', { identifiers: identifiers.slice(i, i + 75) });
    if (res.not_found?.length) throw new Error(`Scryfall could not find ${JSON.stringify(res.not_found)}`);
    out.push(...(res.data || []));
  }
  return out;
}

export async function fetchPrinting(printing) {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(printing)) {
    const c = await fetchJson(`https://api.scryfall.com/cards/${printing}`);
    if (c.object === 'error') throw new Error(`Scryfall has no card ${printing}`);
    return c;
  }
  const { set, collector_number } = parsePrinting(printing);
  const c = await fetchJson(`https://api.scryfall.com/cards/${set}/${encodeURIComponent(collector_number)}`);
  if (c.object === 'error') throw new Error(`Scryfall has no card ${set}/${collector_number}`);
  return c;
}

export async function cachedImage(image, cacheDir) {
  const f = join(cacheDir, 'art', `${image.key}.jpg`);
  await mkdir(dirname(f), { recursive: true });
  if (!(await exists(f))) {
    const res = await fetch(image.url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`Could not download ${image.url}`);
    await writeFile(f, Buffer.from(await res.arrayBuffer()));
    await wait(100);
  }
  return f;
}

export async function cardByName(name) {
  const c = await fetchJson(`https://api.scryfall.com/cards/named?exact=${encodeURIComponent(name)}`);
  if (c.object === 'error') throw new Error(`Scryfall has no card named "${name}"`);
  return c;
}

export async function imageSize(file) {
  const b = await readFile(file);
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) { i++; continue; }
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`Could not read the size of ${file}`);
}

export async function fetchSymbology() {
  const res = await fetchJson('https://api.scryfall.com/symbology');
  return Object.fromEntries(res.data.filter((x) => /^\{(\d+|[WUBRGTQX])\}$/.test(x.symbol)).map((x) => [x.symbol, { svg: x.svg_uri, english: x.english }]));
}
