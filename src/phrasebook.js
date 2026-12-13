import { cardFromScryfall, isCard } from './model.js';

export const NUMBER_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fifteen: 15, twenty: 20 };
export const COLOR_WORDS = { white: 'w', blue: 'u', black: 'b', red: 'r', green: 'g', colorless: 'c' };

const escapeRe = (s) => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
const numberRe = `\\d+|x|${Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|')}`;

const BUILTIN = {
  number: { re: numberRe, read: (s) => (s in NUMBER_WORDS ? NUMBER_WORDS[s] : s === 'x' ? 'X' : Number(s)) },
  pt: { re: '[+-](?:\\d+|x)/[+-](?:\\d+|x)', read: (s) => s.toUpperCase() },
  mana: { re: '(?:\\{(?![tq]\\})[^}]+\\})+', read: (s) => [...s.matchAll(/\{([^}]+)\}/g)].map((m) => m[1].toUpperCase()).join('') },
  color: { re: Object.keys(COLOR_WORDS).join('|'), read: (s) => ({ type: 'color', id: COLOR_WORDS[s] }) },
  word: { re: "[a-z][a-z'-]*", read: (s) => s },
  effect: { re: '.+', read: (s) => s },
};

const SLOT = /\{(?:(\w+):(\w+)([+*?]?)|(\w+)\|([^|{}]+)\|([^|{}]+))\}/g;

export function canonicalLine(line, names) {
  let s = line.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[—−]/g, '-');
  s = s.replace(/\s*\([^)]*\)/g, '');
  for (const name of [names].flat().filter(Boolean)) s = s.replace(new RegExp(`(?<![\\w{])${escapeRe(name.replace(/[‘’]/g, "'"))}(?![\\w}])`, 'g'), '~');
  return s.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function canonicalLines(card) {
  return card.oracleText.split('\n').map((l) => canonicalLine(l, [card.name, card.shortName])).filter(Boolean);
}

const IRREGULAR = { elf: 'elves', dwarf: 'dwarves', wolf: 'wolves', werewolf: 'werewolves', mouse: 'mice', fungus: 'fungi', ox: 'oxen', sheep: 'sheep', fish: 'fish', octopus: 'octopuses', cyclops: 'cyclopes', homunculus: 'homunculi', djinn: 'djinn', efreet: 'efreet', sorcery: 'sorceries' };

export function pluralOf(word) {
  const low = word.toLowerCase();
  if (IRREGULAR[low]) return word[0] + IRREGULAR[low].slice(1);
  if (/(folk|kin)$/.test(low)) return word;
  if (/(s|x|z|ch|sh)$/.test(low)) return `${word}es`;
  if (/[^aeiou]y$/.test(low)) return `${word.slice(0, -1)}ies`;
  return `${word}s`;
}

export const slug = (word) => word.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function wordTypes(words) {
  const make = (type, list) => {
    const forms = new Map();
    for (const w of list) {
      const one = w.toLowerCase();
      if (!forms.has(one)) forms.set(one, { type, id: slug(w), word: w });
      const many = pluralOf(one);
      if (!forms.has(many)) forms.set(many, { type, id: slug(w), word: w, plural: true });
    }
    const multi = [...forms.keys()].filter((k) => k.includes(' ')).sort((a, b) => b.length - a.length).map(escapeRe);
    return { re: `${multi.length ? `${multi.join('|')}|` : ''}[a-z][a-z'-]*`, read: (x) => (forms.has(x) ? { ...forms.get(x) } : null) };
  };
  return { card_type: make('card_type', words.card_types || []), subtype: make('subtype', words.subtypes || []) };
}

const SEPARATORS = [', and/or ', ', and ', ', or ', ' and/or ', ' and ', ' or ', ', '];

class Parse {
  constructor(grammar, text) {
    this.g = grammar;
    this.text = text;
    this.memo = new Map();
  }

  builtinEnd(type, i) {
    const b = this.g.builtin[type];
    if (type === 'effect') return i < this.text.length ? [this.text.length] : [];
    b.sticky ??= new RegExp(`(?:${b.re})(?![a-z0-9'])`, 'y');
    b.sticky.lastIndex = i;
    const m = b.sticky.exec(this.text);
    return m && m[0] && b.read(m[0]) != null ? [i + m[0].length] : [];
  }

  ends(type, i) {
    const key = `${type}|${i}`;
    if (this.memo.has(key)) return this.memo.get(key);
    this.memo.set(key, []);
    let out;
    if (this.g.builtin[type]) out = this.builtinEnd(type, i);
    else {
      const set = new Set();
      for (const alt of this.g.type(type).alts) for (const e of this.seqEnds(alt.parts, 0, i)) set.add(e);
      out = [...set].sort((a, b) => b - a);
    }
    this.memo.set(key, out);
    return out;
  }

  slotEnds(slot, i) {
    if (slot.mode === '') return this.ends(slot.type, i);
    const seen = new Set();
    const out = new Set();
    const items = (p) => this.ends(slot.type, p);
    if (slot.mode === '+') {
      const queue = [...items(i)];
      while (queue.length) {
        const e = queue.pop();
        if (seen.has(e)) continue;
        seen.add(e); out.add(e);
        for (const sep of SEPARATORS) if (this.text.startsWith(sep, e)) queue.push(...items(e + sep.length));
      }
    } else {
      out.add(i);
      const step = (p) => {
        if (slot.space === 'before') return this.text[p] === ' ' ? items(p + 1) : [];
        if (slot.space === 'after') return items(p).filter((e) => this.text[e] === ' ').map((e) => e + 1);
        return items(p);
      };
      const queue = [i];
      while (queue.length) {
        const p = queue.pop();
        if (seen.has(p)) continue;
        seen.add(p);
        for (const e of step(p)) { out.add(e); if (slot.mode === '*') queue.push(e); }
      }
    }
    return [...out].sort((a, b) => b - a);
  }

  partEnds(part, i) {
    if (part.lit !== undefined) return this.text.startsWith(part.lit, i) ? [i + part.lit.length] : [];
    if (part.agree) {
      const out = [];
      for (const w of [part.agree.one, part.agree.many]) if (this.text.startsWith(w, i)) out.push(i + w.length);
      return out;
    }
    return this.slotEnds(part.slot, i);
  }

  seqEnds(parts, k, i) {
    let positions = [i];
    for (let x = k; x < parts.length && positions.length; x++) {
      const next = new Set();
      for (const p of positions) for (const e of this.partEnds(parts[x], p)) next.add(e);
      positions = [...next];
    }
    return positions;
  }

  reaches(parts, k, i, j) {
    const key = `r|${parts.id}|${k}|${i}|${j}`;
    if (this.memo.has(key)) return this.memo.get(key);
    const ok = this.seqEnds(parts, k, i).includes(j);
    this.memo.set(key, ok);
    return ok;
  }

  derive(type, i, j) {
    if (this.g.builtin[type]) return this.builtinEnd(type, i).includes(j) ? this.g.builtin[type].read(this.text.slice(i, j)) : null;
    for (const alt of this.g.type(type).alts) {
      const params = this.deriveSeq(alt, i, j);
      if (!params) continue;
      const value = { type, id: alt.rule.id, params };
      const only = alt.parts.length === 1 && alt.parts[0].slot;
      if ((alt.plural ?? alt.rule.plural) || (only && isPlural(params[only.key]))) value.plural = true;
      return value;
    }
    return null;
  }

  deriveSeq(alt, i, j) {
    if (!this.reaches(alt.parts, 0, i, j)) return null;
    const params = { ...alt.fixed };
    const go = (k, p) => {
      if (k === alt.parts.length) return p === j;
      const part = alt.parts[k];
      for (const e of this.partEnds(part, p)) {
        if (!this.reaches(alt.parts, k + 1, e, j)) continue;
        if (part.agree) {
          const v = params[part.agree.key];
          const many = typeof v === 'number' ? v !== 1 : v && typeof v === 'object' ? isPlural(v) : null;
          const word = this.text.slice(p, e);
          if (many !== null && word !== (many ? part.agree.many : part.agree.one)) continue;
          if (go(k + 1, e)) return true;
          continue;
        }
        if (part.lit !== undefined) { if (go(k + 1, e)) return true; continue; }
        const value = this.deriveSlot(part.slot, p, e);
        if (value === null || value === undefined) continue;
        const had = params[part.slot.key];
        params[part.slot.key] = value;
        if (go(k + 1, e)) return true;
        params[part.slot.key] = had;
      }
      return false;
    };
    return go(0, i) ? params : null;
  }

  deriveSlot(slot, i, j) {
    if (slot.mode === '') return this.derive(slot.type, i, j);
    if (slot.mode === '+') {
      const split = (p, words) => {
        for (const e of this.ends(slot.type, p)) {
          if (e > j) continue;
          if (e === j) { const v = this.derive(slot.type, p, e); if (v) return { items: [v], words }; continue; }
          for (const sep of SEPARATORS) {
            if (!this.text.startsWith(sep, e)) continue;
            const rest = split(e + sep.length, [...words, sep.trim().replace(/^,\s*/, '') || ',']);
            if (!rest) continue;
            const v = this.derive(slot.type, p, e);
            if (v) return { items: [v, ...rest.items], words: rest.words };
          }
        }
        return null;
      };
      const r = split(i, []);
      if (!r) return null;
      if (r.items.length === 1 && slot.type !== 'mana') return r.items[0];
      const word = r.words.find((w) => w !== ',');
      return { type: slot.type, list: r.items, join: word === 'or' ? 'or' : word === 'and/or' ? 'and/or' : 'and' };
    }
    const body = this.text.slice(i, j).trim();
    if (!body) return { type: slot.type, list: [], join: ' ' };
    const start = i + this.text.slice(i, j).indexOf(body);
    const end = start + body.length;
    if (slot.mode === '?') return this.derive(slot.type, start, end);
    const run = (p) => {
      for (const e of this.ends(slot.type, p)) {
        if (e > end) continue;
        if (e === end) { const v = this.derive(slot.type, p, e); if (v) return [v]; continue; }
        if (this.text[e] !== ' ') continue;
        const rest = run(e + 1);
        if (!rest) continue;
        const v = this.derive(slot.type, p, e);
        if (v) return [v, ...rest];
      }
      return null;
    };
    const items = run(start);
    return items ? { type: slot.type, list: items, join: ' ' } : null;
  }

  full(alt) {
    return this.deriveSeq(alt, 0, this.text.length);
  }
}

let seqId = 0;

class Grammar {
  constructor(book, words = null) {
    this.book = book;
    this.builtin = words ? { ...BUILTIN, ...wordTypes(words) } : BUILTIN;
    this.types = new Map();
    this.compiling = new Set();
    for (const [name, rules] of Object.entries(book.types || {})) this.types.set(name, { name, rules, compiled: null });
    if (!this.types.has('keyword') && book.keywords) {
      const plain = book.keywords.filter((k) => !k.sentence).map((k) => ({ id: k.id, patterns: k.patterns.filter((p) => !/\{/.test(typeof p === 'string' ? p : p.text)) })).filter((k) => k.patterns.length);
      this.types.set('keyword', { name: 'keyword', rules: plain, compiled: null, derived: true });
    }
    if (!this.types.has('cost') && book.costs) this.types.set('cost', { name: 'cost', rules: book.costs, compiled: null, derived: true });
  }

  has(type) {
    return Boolean(this.builtin[type] || this.types.has(type));
  }

  type(name) {
    const t = this.types.get(name);
    if (!t) return null;
    if (!t.compiled) {
      if (this.compiling.has(name)) throw new Error(`Type "${name}" refers to itself`);
      this.compiling.add(name);
      const alts = [];
      for (const r of t.rules) for (const p of r.patterns) alts.push({ rule: r, ...this.pattern(p) });
      alts.sort((a, b) => b.literal - a.literal);
      t.compiled = { alts };
      this.compiling.delete(name);
    }
    return t.compiled;
  }

  pattern(pattern) {
    const text = typeof pattern === 'string' ? pattern : pattern.text;
    const fixed = typeof pattern === 'string' ? {} : pattern.params || {};
    const plural = typeof pattern === 'string' ? undefined : pattern.plural;
    const parts = [];
    const declared = new Set();
    let last = 0;
    for (const m of text.matchAll(SLOT)) {
      parts.push({ lit: text.slice(last, m.index) });
      if (m[1]) declared.add(m[1]);
      if (m[4]) {
        if (!declared.has(m[4])) throw new Error(`{${m[4]}|...} needs a {${m[4]}:number} slot before it in pattern: ${text}`);
        parts.push({ agree: { key: m[4], one: m[5], many: m[6] } });
      } else {
        if (!this.has(m[2])) throw new Error(`Unknown slot type "${m[2]}" in pattern: ${text}`);
        if (this.types.has(m[2])) this.type(m[2]);
        parts.push({ slot: { key: m[1], type: m[2], mode: m[3] || '' } });
      }
      last = m.index + m[0].length;
    }
    parts.push({ lit: text.slice(last) });
    const untyped = /\{(?![wubrgcxyztqsep]\}|\d+\}|[wubrgc2]\/[wubrgcp]\})(\w+)\}/.exec(text.replace(SLOT, ''));
    if (untyped) throw new Error(`{${untyped[1]}} needs a type, like {${untyped[1]}:number}, in pattern: ${text}`);
    for (let i = 0; i < parts.length; i++) {
      const s = parts[i].slot;
      if (!s || (s.mode !== '*' && s.mode !== '?')) continue;
      const before = parts[i - 1], after = parts[i + 1];
      if (before?.lit?.endsWith(' ')) { before.lit = before.lit.slice(0, -1); s.space = 'before'; }
      else if (after?.lit?.startsWith(' ')) { after.lit = after.lit.slice(1); s.space = 'after'; }
    }
    const seq = parts.filter((x) => x.lit !== '');
    seq.id = ++seqId;
    const literal = seq.reduce((n, x) => n + (x.lit !== undefined ? x.lit.replace(/\s/g, '').length : x.agree ? Math.min(x.agree.one.length, x.agree.many.length) : 0), 0);
    const words = [...new Set(seq.filter((x) => x.lit).flatMap((x) => x.lit.split(/[^a-z']+/)).filter((w) => w.length > 2))];
    const slots = seq.filter((x) => x.slot || x.agree).map((x) => (x.slot ? { key: x.slot.key, type: x.slot.type, mode: x.slot.mode } : { key: x.agree.key, agree: x.agree }));
    return { text, fixed, plural, parts: seq, slots, literal, words };
  }

  parser(text) {
    this._parsers ??= new Map();
    let p = this._parsers.get(text);
    if (!p) {
      if (this._parsers.size > 5000) this._parsers.clear();
      p = new Parse(this, text);
      this._parsers.set(text, p);
    }
    return p;
  }

  parse(type, text) {
    return this.parser(text).derive(type, 0, text.length);
  }

  matchesType(type, text) {
    return this.parser(text).ends(type, 0).includes(text.length) && this.parse(type, text) !== null;
  }

  match(alt, text) {
    return this.parser(text).full(alt);
  }
}

export function isPlural(v) {
  if (typeof v.params?.n === 'number' && v.params.n !== 1) return true;
  if (v.list) return v.join === 'and' ? v.list.length > 1 : v.list.some(isPlural);
  return Boolean(v.plural);
}

export function compilePattern(pattern, book = {}, words = null) {
  return new Grammar(book, words).pattern(pattern);
}

function compileList(grammar, rules, extra = {}) {
  const out = [];
  for (const r of rules || []) for (const p of r.patterns || []) out.push({ id: r.id, icon: r.icon ?? null, rule: r, ...extra, ...grammar.pattern(p) });
  out.sort((x, y) => y.literal - x.literal || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0) || (x.text < y.text ? -1 : 1));
  return out;
}

export function fingerprint(value) {
  let h = 0x811c9dc5;
  const s = JSON.stringify(value);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

export function compileBook(book, words = null) {
  const grammar = new Grammar(book, words);
  const compiled = {
    book, grammar, words,
    fingerprint: fingerprint(book),
    entries: compileList(grammar, book.abilities),
    keywords: compileList(grammar, book.keywords),
    keywordOrder: new Map((book.keywords || []).map((k, i) => [k.id, i])),
    triggers: compileList(grammar, book.triggers),
    costs: compileList(grammar, book.costs),
    frames: compileList(grammar, book.frames),
    abilityWords: new Set(book.ability_words || []),
    lands: book.lands,
    typeIcons: new Map([
      ...Object.entries(book.type_icons || {}).map(([id, icon]) => [`card_type.${id}`, icon]),
      ...Object.entries(book.types || {}).flatMap(([type, rules]) => rules.filter((r) => r.icon).map((r) => [`${type}.${r.id}`, r.icon])),
    ]),
  };
  for (const t of grammar.types.keys()) grammar.type(t);
  return compiled;
}

const hasWords = (e, text) => e.words.every((w) => text.includes(w));

function best(list, text, grammar) {
  for (const e of list) {
    if (!hasWords(e, text)) continue;
    const params = grammar.match(e, text);
    if (params) return { entry: e, params };
  }
  return null;
}

export function matchLine(compiled, line) {
  const hits = [];
  for (const e of compiled.entries) {
    if (!hasWords(e, line)) continue;
    const params = compiled.grammar.match(e, line);
    if (params) hits.push({ entry: e, params });
  }
  return hits;
}

export function keywordLine(compiled, line) {
  const items = line.replace(/\.$/, '').split(/[,;] /);
  const found = [];
  for (const item of items) {
    const hit = best(compiled.keywords, item.trim(), compiled.grammar);
    if (!hit) return null;
    found.push({ id: hit.entry.id, icon: hit.entry.icon, params: hit.params, pattern: hit.entry.text, order: compiled.keywordOrder.get(hit.entry.id) });
  }
  return found;
}

function splitSentences(body) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '"') depth = depth ? 0 : 1;
    if (!depth && body[i] === '.' && body[i + 1] === ' ') { out.push(body.slice(start, i + 1)); start = i + 2; }
  }
  if (start < body.length) out.push(body.slice(start));
  return out;
}

export function sentence(compiled, text, depth = 0) {
  compiled.memo ??= new Map();
  if (compiled.memo.has(text)) return compiled.memo.get(text);
  const out = findSentence(compiled, text, depth);
  compiled.memo.set(text, out);
  return out;
}

function findSentence(compiled, text, depth) {
  const hit = best(compiled.entries, text, compiled.grammar);
  if (hit) return { id: hit.entry.id, icon: hit.entry.icon, pattern: hit.entry.text, params: hit.params };
  if (depth > 3) return null;
  for (const f of compiled.frames) {
    if (!hasWords(f, text)) continue;
    const params = compiled.grammar.match(f, text);
    if (!params) continue;
    const inner = sentence(compiled, params.text, depth + 1);
    if (!inner) continue;
    delete params.text;
    return { frame: f.id, pattern: f.text, params, inner, icon: inner.icon };
  }
  return null;
}

function costList(compiled, text) {
  const items = text.split(', ');
  const out = [];
  for (const item of items) {
    const hit = best(compiled.costs, item, compiled.grammar);
    if (!hit) return null;
    out.push({ id: hit.entry.id, pattern: hit.entry.text, params: hit.params });
  }
  return out;
}

export function splitTrigger(compiled, line) {
  const parse = compiled.grammar.parser(line);
  for (const tr of compiled.triggers) {
    if (!hasWords(tr, line)) continue;
    for (const e of parse.seqEnds(tr.parts, 0, 0).sort((a, b) => b - a)) {
      const sep = line.startsWith(', ', e) ? 2 : line.startsWith(' - ', e) ? 3 : 0;
      if (!sep || e + sep >= line.length) continue;
      const params = parse.deriveSeq(tr, 0, e);
      if (params) return { trigger: tr.id, triggerPattern: tr.text, triggerParams: params, body: line.slice(e + sep) };
    }
  }
  return { trigger: null, body: line };
}

export function analyzeLine(compiled, line) {
  let body = line;
  const ability = { line, mode: false, trigger: null, costs: null, effects: [] };
  const whole = best(compiled.entries, line, compiled.grammar);
  if (whole) {
    ability.effects.push({ id: whole.entry.id, icon: whole.entry.icon, pattern: whole.entry.text, params: whole.params });
    ability.icon = whole.entry.icon;
    return ability;
  }
  if (body.startsWith('• ')) { ability.mode = true; body = body.slice(2); }
  const word = /^([a-z' ]+) - (.+)$/.exec(body);
  if (word && compiled.abilityWords.has(word[1])) { ability.abilityWord = word[1]; body = word[2]; }
  const tr = splitTrigger(compiled, body);
  if (tr.trigger) {
    ability.trigger = { id: tr.trigger, pattern: tr.triggerPattern, params: tr.triggerParams };
    body = tr.body;
  } else {
    const colon = body.indexOf(': ');
    if (colon > 0 && !body.slice(0, colon).includes('"')) {
      const costs = costList(compiled, body.slice(0, colon));
      if (costs) { ability.costs = costs; body = body.slice(colon + 2); }
    }
  }
  let missing;
  for (const s of splitSentences(body)) {
    const e = sentence(compiled, s);
    if (e) ability.effects.push(e);
    else missing ??= s;
  }
  if (missing !== undefined) return { ...ability, unmatched: missing };
  ability.icon = ability.effects.find((e) => e.icon)?.icon ?? null;
  return ability;
}

export function analyze(compiled, card) {
  if (!isCard(card)) card = cardFromScryfall(card, { types: compiled.words || undefined });
  const parts = { keywords: [], abilities: [], unmatched: [] };
  if (card.isLand && card.isBasic) {
    const mana = card.producedMana[0];
    if (mana && compiled.lands) parts.abilities.push({ id: compiled.lands.id, icon: compiled.lands.icon, line: null, mode: false, trigger: null, costs: null, effects: [{ id: compiled.lands.id, icon: compiled.lands.icon, pattern: null, params: { n: 1, mana, color: { type: 'color', id: mana.toLowerCase() } } }] });
    return parts;
  }
  for (const line of canonicalLines(card)) {
    const kws = keywordLine(compiled, line);
    if (kws) { parts.keywords.push(...kws); continue; }
    const a = analyzeLine(compiled, line);
    if (a.unmatched !== undefined) { parts.unmatched.push({ line, body: a.unmatched, trigger: a.trigger?.id ?? null, partial: a }); continue; }
    parts.abilities.push(a);
  }
  parts.keywords.sort((a, b) => a.order - b.order);
  return parts;
}

export function ambiguities(compiled, lines) {
  const out = [];
  for (const line of lines) {
    const hits = matchLine(compiled, line);
    if (hits.length > 1 && hits[0].entry.literal === hits[1].entry.literal && hits[0].entry.id !== hits[1].entry.id) {
      out.push({ line, ids: hits.filter((h) => h.entry.literal === hits[0].entry.literal).map((h) => h.entry.id) });
    }
  }
  return out;
}

function walkValue(v, visit) {
  if (!v || typeof v !== 'object') return;
  if (v.list) { v.list.forEach((x) => walkValue(x, visit)); return; }
  if (v.type && v.id) visit(`${v.type}: ${v.id}`);
  for (const p of Object.values(v.params || {})) walkValue(p, visit);
}

const walkParams = (params, visit) => Object.values(params || {}).forEach((p) => walkValue(p, visit));

function walkEffect(e, visit) {
  visit(e.frame ? `frame: ${e.pattern}` : e.pattern ? `ability: ${e.pattern}` : `lands: ${e.id}`);
  walkParams(e.params, visit);
  if (e.frame) walkEffect(e.inner, visit);
}

function walkAbility(a, visit) {
  if (a.trigger) { visit(`trigger: ${a.trigger.pattern}`); walkParams(a.trigger.params, visit); }
  for (const c of a.costs || []) { visit(`cost: ${c.pattern}`); walkParams(c.params, visit); }
  for (const e of a.effects) walkEffect(e, visit);
}

function walkParts(parts, visit, { partial = false } = {}) {
  for (const k of parts.keywords) { visit(`keyword: ${k.pattern}`); walkParams(k.params, visit); }
  for (const a of parts.abilities) walkAbility(a, visit);
  if (partial) for (const u of parts.unmatched) if (u.partial) walkAbility(u.partial, visit);
}

const RULE_KINDS = /^(keyword|trigger|cost|frame|ability|lands): /;

export function termsOf(parts) {
  const out = new Set();
  walkParts(parts, (k) => { if (!RULE_KINDS.test(k)) out.add(k); });
  return out;
}

export function usage(compiled, cards) {
  const used = new Map();
  for (const card of cards) {
    walkParts(analyze(compiled, card), (key) => {
      if (!used.has(key)) used.set(key, []);
      const l = used.get(key);
      if (l.at(-1) !== card.name) l.push(card.name);
    }, { partial: true });
  }
  const all = [
    ...compiled.keywords.map((k) => `keyword: ${k.text}`),
    ...compiled.triggers.map((t) => `trigger: ${t.text}`),
    ...compiled.costs.map((c) => `cost: ${c.text}`),
    ...compiled.frames.map((f) => `frame: ${f.text}`),
    ...compiled.entries.map((e) => `ability: ${e.text}`),
    ...[...compiled.grammar.types.values()].filter((t) => !t.derived).flatMap((t) => t.rules.map((r) => `${t.name}: ${r.id}`)),
  ];
  return { used, unused: [...new Set(all)].filter((k) => !used.has(k)) };
}
