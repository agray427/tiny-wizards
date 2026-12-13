import { NUMBER_WORDS, COLOR_WORDS } from './phrasebook.js';

const SLOT_MARK = { number: '#', mana: '{m}', color: '@color', word: '@word', effect: '@effect' };

export function skeleton(text) {
  return text
    .replace(/\{\w+\|([^|{}]+)\|([^|{}]+)\}/g, '$2')
    .replace(/\{(\w+):(\w+)\}/g, (_, k, type) => ` ${SLOT_MARK[type] || '@'} `)
    .replace(/(?:\{[wubrgcxt0-9/]+\})+/g, ' {m} ')
    .replace(/[+-]?\b\d+\b/g, ' # ')
    .replace(new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join('|')})\\b(?= (?:#|target|card|cards|creature|creatures|life))`, 'g'), ' # ')
    .replace(new RegExp(`\\b(${Object.keys(COLOR_WORDS).join('|')})\\b`, 'g'), ' @color ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function words(text) {
  return skeleton(text).replace(/[.,:;"]/g, ' ').split(/\s+/).filter(Boolean);
}

function trigrams(text) {
  const s = ` ${skeleton(text)} `;
  const out = new Map();
  for (let i = 0; i < s.length - 2; i++) {
    const g = s.slice(i, i + 3);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

function trigramSimilarity(a, b) {
  const x = trigrams(a), y = trigrams(b);
  let shared = 0, total = 0;
  for (const [g, n] of x) { shared += Math.min(n, y.get(g) || 0); total += n; }
  for (const n of y.values()) total += n;
  return total ? (2 * shared) / total : 0;
}

export function wordEdits(a, b) {
  const n = a.length, m = b.length;
  const d = Array.from({ length: n + 1 }, (_, i) => [i, ...new Array(m).fill(0)]);
  for (let j = 1; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  const ops = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && d[i][j] === d[i - 1][j - 1]) { ops.unshift({ op: '=', word: a[i - 1] }); i--; j--; }
    else if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + 1) { ops.unshift({ op: '~', from: a[i - 1], to: b[j - 1] }); i--; j--; }
    else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { ops.unshift({ op: '-', word: a[i - 1] }); i--; }
    else { ops.unshift({ op: '+', word: b[j - 1] }); j--; }
  }
  return { distance: d[n][m], ops };
}

function wordSimilarity(a, b) {
  const x = words(a), y = words(b);
  const len = Math.max(x.length, y.length);
  return len ? 1 - wordEdits(x, y).distance / len : 1;
}

export function similarity(a, b) {
  return (trigramSimilarity(a, b) + wordSimilarity(a, b)) / 2;
}


export class LexicalIndex {
  constructor(docs, { k1 = 1.2, b = 0.75 } = {}) {
    this.docs = docs.map((d) => ({ ...d, words: words(d.text) }));
    this.k1 = k1; this.b = b;
    this.avg = this.docs.reduce((s, d) => s + d.words.length, 0) / (this.docs.length || 1);
    this.df = new Map();
    for (const d of this.docs) for (const w of new Set(d.words)) this.df.set(w, (this.df.get(w) || 0) + 1);
  }

  bm25(query) {
    const q = words(query), N = this.docs.length;
    return this.docs.map((d) => {
      let score = 0;
      for (const w of new Set(q)) {
        const tf = d.words.filter((x) => x === w).length;
        if (!tf) continue;
        const df = this.df.get(w) || 0;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        score += idf * ((tf * (this.k1 + 1)) / (tf + this.k1 * (1 - this.b + (this.b * d.words.length) / this.avg)));
      }
      return score;
    });
  }
}

function ranks(scores) {
  const order = scores.map((_, i) => i).sort((x, y) => scores[y] - scores[x] || x - y);
  const r = new Array(scores.length);
  order.forEach((i, pos) => { r[i] = pos + 1; });
  return r;
}

export function rank(index, query, { k = 60, limit = 5 } = {}) {
  const lists = {
    bm25: index.bm25(query),
    trigram: index.docs.map((d) => trigramSimilarity(query, d.text)),
    words: index.docs.map((d) => wordSimilarity(query, d.text)),
  };
  const rankLists = Object.fromEntries(Object.entries(lists).map(([n, s]) => [n, ranks(s)]));
  const fused = index.docs.map((d, i) => {
    let score = 0;
    for (const n of Object.keys(rankLists)) score += 1 / (k + rankLists[n][i]);
    return {
      ...d,
      score,
      similarity: similarity(query, d.text),
      signals: Object.fromEntries(Object.entries(lists).map(([n, s]) => [n, Math.round(s[i] * 1000) / 1000])),
    };
  });
  fused.sort((x, y) => y.score - x.score || (x.key < y.key ? -1 : 1));
  return fused.slice(0, limit);
}
