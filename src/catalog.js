import { cardFromScryfall } from './model.js';

export function catalogCard(id, catalog, snapshot) {
  const entry = catalog[id];
  if (!entry) throw new Error(`"${id}" is not in data/cards.json`);
  const oracle = snapshot.oracle[entry.oracle_id];
  if (!oracle) throw new Error(`data/scryfall.json has no rules text for "${id}". Run: npm run cards -- sync`);
  const byOracle = new Map(Object.entries(catalog).map(([k, e]) => [e.oracle_id, k]));
  const card = { ...cardFromScryfall({ ...oracle, oracle_id: entry.oracle_id }, { types: snapshot.types }), id, displayName: entry.name || null };
  card.printedNames = { ...(entry.magic_name || {}), ...card.printedNames };
  card.tokens = (oracle.tokens || []).map((o) => byOracle.get(o)).filter(Boolean);
  const art = entry.art || {};
  if (art.source !== 'scryfall') throw new Error(`"${id}" has art source "${art.source}". Use scryfall.`);
  const printing = snapshot.printings[art.id];
  if (!printing) throw new Error(`data/scryfall.json has no art for "${id}". Run: npm run cards -- sync`);
  card.art = { source: 'scryfall', artist: printing.artist, focus: art.focus || [50, 50], zoom: art.zoom || 1 };
  card.image = { key: `${id}/${art.id}-${(printing.art_crop.match(/\?(\d+)/) || [, 0])[1]}`, url: printing.art_crop };
  return card;
}

export function checkCatalog(catalog, snapshot, { cardId } = {}) {
  const errors = [];
  for (const [id, e] of Object.entries(catalog)) {
    const oracle = snapshot.oracle[e.oracle_id];
    if (!oracle) { errors.push(`${id}: oracle_id ${e.oracle_id} is not in data/scryfall.json`); continue; }
    if (cardId && cardId(oracle.name) !== id) errors.push(`${id}: the card is "${oracle.name}", so its id should be "${cardId(oracle.name)}"`);
    for (const [code, name] of Object.entries(e.name || {})) {
      const magic = code === 'en' ? oracle.name : oracle.printed_names?.[code];
      if (name === magic) errors.push(`${id}: name.${code} is the Magic name "${magic}". Leave it out: a card without a kid name shows its Magic name.`);
    }
    for (const [code, name] of Object.entries(e.magic_name || {})) {
      if (code === 'en') errors.push(`${id}: magic_name.en is not needed. The English Magic name comes from Scryfall.`);
      else if (oracle.printed_names?.[code]) errors.push(`${id}: magic_name.${code} is "${name}", but Magic printed this card in ${code} as "${oracle.printed_names[code]}". Remove magic_name.${code}.`);
    }
    const a = e.art || {};
    if (a.source !== 'scryfall') { errors.push(`${id}: art.source must be scryfall`); continue; }
    const p = snapshot.printings[a.id];
    if (!p) errors.push(`${id}: art.id ${a.id} is not in data/scryfall.json`);
    else if (p.oracle_id !== e.oracle_id) errors.push(`${id}: art.id ${a.id} is a printing of "${p.name}", not "${oracle.name}"`);
    for (const t of oracle.tokens || []) {
      if (!Object.values(catalog).some((x) => x.oracle_id === t)) errors.push(`${id}: makes a token (${t}) that is not in data/cards.json. Run: npm run cards -- sync`);
    }
  }
  return errors;
}
