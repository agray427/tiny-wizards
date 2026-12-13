import { pluralOf, slug, analyze, termsOf } from './phrasebook.js';

export const wordKey = (kind, word) => `${kind}.${slug(word)}`;
export const isWordKey = (key) => /^(supertype|type|subtype)\.[a-z0-9_]+$/.test(key);

export function magicWord(kind, word, n) {
  const one = kind === 'subtype' ? word : word.toLowerCase();
  return n === 1 ? one : pluralOf(one);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function typeWord(t, kind, word, n, { html = false } = {}) {
  const key = wordKey(kind, word);
  const text = t.format(key, { n }, { html }) ?? (html ? esc(magicWord(kind, word, n)) : magicWord(kind, word, n));
  return { text, gender: t(`${key}.gender`) ?? '' };
}

export function subtypeLine(t, subtypes) {
  const words = subtypes.map((w) => typeWord(t, 'subtype', w, 1).text);
  if (t.meta?.subtype_order !== 'last-first' || words.length < 2) return words.join(' ');
  const [head, ...rest] = words.reverse();
  return [head, ...rest.map((w) => w.toLocaleLowerCase(t.locale))].join(' ');
}

export function usedWords(cards, rules, { anyTarget = [] } = {}) {
  const out = new Map();
  const add = (kind, w) => out.set(wordKey(kind, w), w);
  const byId = (list) => new Map((list || []).map((w) => [slug(w), w]));
  const types = byId(rules.words?.card_types), subtypes = byId(rules.words?.subtypes);
  for (const c of cards) {
    c.supertypes.forEach((w) => add('supertype', w));
    c.types.forEach((w) => add('type', w));
    if (!c.isLand) c.subtypes.forEach((w) => add('subtype', w));
    for (const term of termsOf(analyze(rules, c))) {
      const [type, id] = term.split(': ');
      if (type === 'card_type' && types.has(id) && !rules.absent?.has(id)) add('type', types.get(id));
      if (type === 'subtype' && subtypes.has(id)) add('subtype', subtypes.get(id));
    }
  }
  for (const k of anyTarget) if (types.has(k)) add('type', types.get(k));
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

function wordDefaults(used) {
  return Object.fromEntries([...used].map(([key, w]) => {
    const kind = key.split('.')[0];
    return [key, `{n, plural, one {${magicWord(kind, w, 1)}} other {${magicWord(kind, w)}}}`];
  }));
}

export function anyTargetKinds(rules) {
  const rule = (rules.book.types?.target || []).find((r) => r.id === 'any_target');
  return (rule?.covers || []).filter((k) => !rules.absent?.has(k));
}

export function languageBase(en, cards, rules) {
  return { ...wordDefaults(usedWords(cards, rules, { anyTarget: anyTargetKinds(rules) })), ...en };
}
