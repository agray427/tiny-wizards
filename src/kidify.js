import { analyze, canonicalLines } from './phrasebook.js';
import { cardFromScryfall, isCard } from './model.js';
import { LexicalIndex, rank, skeleton, words, wordEdits } from './similar.js';

const SAMPLE = { number: '2', mana: '{r}', color: 'white', card_type: 'creature', subtype: 'soldier', word: 'oil', pt: '+1/+1', effect: 'draw a card.' };
const SLOT = /\{(?:(\w+):(\w+)([+*?]?)|(\w+)\|([^|{}]+)\|([^|{}]+))\}/g;

function exampleOf(text, book, { full = true, depth = 0 } = {}) {
  const types = {};
  for (const m of text.matchAll(SLOT)) if (m[1]) types[m[1]] = m[2];
  return text.replace(SLOT, (_, key, type, mode, agree, one, many) => {
    if (agree) return types[agree] === 'number' ? many : one;
    if (!full && (mode === '*' || mode === '?')) return '';
    if (SAMPLE[type]) return SAMPLE[type];
    const rule = book.types?.[type]?.[0] ?? (type === 'keyword' ? { patterns: ['flying'] } : type === 'cost' ? book.costs?.[0] : null);
    if (!rule || depth > 6) return '';
    const p = rule.patterns[0];
    return exampleOf(typeof p === 'string' ? p : p.text, book, { full, depth: depth + 1 });
  }).replace(/ {2,}/g, ' ').replace(/ ([.,])/g, '$1').trim();
}

export function patternIndex(rules) {
  const docs = [];
  for (const a of rules.book.abilities) {
    a.patterns.forEach((p, i) => docs.push({ key: `${a.id}#${i}`, id: a.id, icon: a.icon, pattern: typeof p === 'string' ? p : p.text, text: exampleOf(typeof p === 'string' ? p : p.text, rules.book) }));
  }
  return new LexicalIndex(docs);
}

const DRAFT_TYPES = [['target', 'target'], ['duration', 'dur']];

function markTypes(body, grammar) {
  const marks = [];
  if (!grammar) return { body, marks };
  for (const [type, key] of DRAFT_TYPES) {
    if (!grammar.has(type)) continue;
    const words = body.split(' ');
    const out = [];
    for (let i = 0; i < words.length;) {
      let hit = 0;
      for (let j = words.length; j > i; j--) {
        const span = words.slice(i, j).join(' ');
        const tail = /[.,:;]+$/.exec(span)?.[0] || '';
        if (grammar.matchesType(type, span.slice(0, span.length - tail.length))) {
          marks.push(`{${key}:${type}}`);
          out.push(`${String.fromCharCode(0xe000 + marks.length - 1)}${tail}`);
          hit = j;
          break;
        }
      }
      if (hit) i = hit; else out.push(words[i++]);
    }
    body = out.join(' ');
  }
  return { body, marks };
}

export function draftPattern(body, rules = null) {
  const names = ['n', 'm', 'k'];
  let i = 0;
  const next = () => (names[i] ? names[i++] : `n${i++}`);
  const marked = markTypes(body, rules?.grammar);
  return marked.body
    .replace(/(?:\{[wubrgcxs0-9/]+\})+/g, '{mana:mana}')
    .replace(/[+-](?:\d+|x)\/[+-](?:\d+|x)/g, '{mod:pt}')
    .replace(/\b(white|blue|black|red|green|colorless)\b/g, '{color:color}')
    .replace(/\b(?:\d+|a|an|one|two|three|four|five)\b(?= (?:target |more )?(?:cards?|creatures?|tokens?|counters?)\b)|\b\d+\b/g, () => `{${next()}:number}`)
    .replace(/\{(\w+):number\}((?: target| more)?) (card|creature|token|counter)s?\b/g, '{$1:number}$2 {$1|$3|$3s}')
    .replace(/[\ue000-\ue0ff]/g, (c) => marked.marks[c.charCodeAt(0) - 0xe000]);
}

function looksLikeKeyword(body) {
  return !/[.:]/.test(body) && body.split(/,\s*/).every((w) => w.trim().split(' ').length <= 3);
}

function suggest(index, body, { limit = 3 } = {}) {
  const seen = new Set();
  return rank(index, body, { limit: index.docs.length }).filter((r) => !seen.has(r.id) && seen.add(r.id)).slice(0, limit).map((r) => ({
    id: r.id,
    pattern: r.pattern ?? r.text,
    example: r.text,
    score: Math.round(r.score * 10000) / 10000,
    similarity: Math.round(r.similarity * 100) / 100,
    signals: r.signals,
    changes: wordEdits(words(r.text), words(body)).ops.filter((o) => o.op !== '='),
  }));
}

export function kidify(rules, index, card) {
  if (!isCard(card)) card = cardFromScryfall(card, { types: rules.words || undefined });
  const parts = analyze(rules, card);
  return {
    name: card.name,
    lines: canonicalLines(card),
    keywords: parts.keywords.map((k) => k.id),
    abilities: parts.abilities,
    unmatched: parts.unmatched.map((u) => ({
      ...u,
      skeleton: skeleton(u.body),
      kind: looksLikeKeyword(u.body) ? 'keyword' : 'ability',
      draft: draftPattern(u.body, rules),
      suggestions: suggest(index, u.body),
    })),
  };
}
