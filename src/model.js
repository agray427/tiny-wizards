const SUPERTYPES = ['Basic', 'Elite', 'Legendary', 'Ongoing', 'Snow', 'Token', 'World'];

function splitTypeLine(typeLine = '', types = {}) {
  const [main, sub = ''] = typeLine.split(' — ');
  const supers = new Set(types.supertypes || SUPERTYPES);
  const words = main.split(' ').filter(Boolean);
  const multi = (types.subtypes || []).filter((w) => w.includes(' ')).sort((a, b) => b.length - a.length);
  const subtypes = [];
  let rest = sub.trim();
  while (rest) {
    const long = multi.find((w) => rest === w || rest.startsWith(`${w} `));
    const w = long || rest.split(' ')[0];
    subtypes.push(w);
    rest = rest.slice(w.length).trim();
  }
  return { supertypes: words.filter((w) => supers.has(w)), types: words.filter((w) => !supers.has(w)), subtypes };
}

const manaValueOf = (cost = '') => [...cost.matchAll(/\{([^}]+)\}/g)].reduce((n, m) => n + (/^\d+$/.test(m[1]) ? +m[1] : m[1] === 'X' ? 0 : 1), 0);

export function cardFromScryfall(raw, { types } = {}) {
  const face = raw.card_faces && raw.oracle_text === undefined ? { ...raw, ...raw.card_faces[0] } : raw;
  const line = splitTypeLine(face.type_line, types);
  const isLegendary = line.supertypes.includes('Legendary');
  return {
    oracleId: raw.oracle_id ?? null,
    name: face.name,
    shortName: isLegendary && face.name.includes(', ') ? face.name.split(', ')[0] : null,
    printedNames: Object.fromEntries(Object.entries(raw.printed_names || {}).filter(([, v]) => v)),
    ...line,
    isLegendary,
    isToken: line.supertypes.includes('Token'),
    isLand: line.types.includes('Land'),
    isBasic: line.supertypes.includes('Basic'),
    manaCost: face.mana_cost || '',
    manaValue: raw.cmc ?? manaValueOf(face.mana_cost),
    colors: raw.colors || face.colors || [],
    colorIdentity: raw.color_identity || [],
    producedMana: raw.produced_mana || [],
    power: face.power,
    toughness: face.toughness,
    oracleText: face.oracle_text || '',
    keywords: raw.keywords || [],
    tokens: [],
  };
}

export const isCard = (c) => c && typeof c.oracleText === 'string' && Array.isArray(c.subtypes);

export function title(name, altName) {
  return altName && altName !== name ? { title: altName, subtitle: name } : { title: name, subtitle: null };
}

export function deckTokens(deck, cardsById) {
  return [...new Set(deck.cards.flatMap((e) => cardsById[e.id]?.tokens || []))];
}
