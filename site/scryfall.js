const GAP = 150;
let next = 0;
const memo = new Map();

export function scryfall(path) {
  if (memo.has(path)) return memo.get(path);
  const p = (async () => {
    const now = Date.now();
    const wait = Math.max(0, next - now);
    next = Math.max(now, next) + GAP;
    if (wait) await new Promise((r) => setTimeout(r, wait));
    const res = await fetch(`https://api.scryfall.com${path}`, { headers: { Accept: 'application/json' } });
    const body = await res.json();
    if (body.object === 'error') throw new Error(body.details || 'Scryfall could not find that.');
    return body;
  })();
  memo.set(path, p);
  p.catch(() => memo.delete(path));
  return p;
}

export function scryfallPath(input) {
  const s = input.trim();
  const card = s.match(/scryfall\.com\/card\/([a-z0-9]+)\/([^/?#]+)/i);
  if (card) return `/cards/${card[1].toLowerCase()}/${encodeURIComponent(decodeURIComponent(card[2]))}`;
  const id = s.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  if (id && /scryfall|^[0-9a-f-]+$/i.test(s)) return `/cards/${id[0].toLowerCase()}`;
  return null;
}

export const artCrop = (c) => (c.image_uris || c.card_faces?.[0]?.image_uris || {}).art_crop;

const ART_FILTER = '-is:promo -is:boosterfun -is:universesbeyond -is:digital -set:plst -set:ana';
const ART_SETS = new Set(['core', 'expansion', 'masters', 'draft_innovation', 'commander', 'starter', 'duel_deck', 'premium_deck', 'from_the_vault', 'spellbook', 'planechase', 'archenemy', 'eternal']);

export async function uniqueArt(oracleId) {
  const out = [];
  let path = `/cards/search?q=${encodeURIComponent(`oracleid:${oracleId} ${ART_FILTER}`)}&unique=art&order=released&dir=desc`;
  for (let page = 0; path && page < 3; page++) {
    const res = await scryfall(path);
    out.push(...res.data.filter((c) => artCrop(c) && ART_SETS.has(c.set_type)));
    path = res.has_more ? res.next_page.replace('https://api.scryfall.com', '') : null;
  }
  return out;
}

