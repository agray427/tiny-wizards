import { symbolHtml } from './symbols.js';
export class MessageError extends Error {}

export class Html {
  constructor(html) { this.html = String(html); }
  toString() { return this.html; }
}

function parseBody(src, pos, inPlural, depth) {
  const nodes = [];
  let text = '';
  const flush = () => { if (text) { nodes.push(text); text = ''; } };
  while (pos < src.length) {
    const c = src[pos];
    if (c === "'") {
      const next = src[pos + 1];
      if (next === "'") { text += "'"; pos += 2; continue; }
      if (next === '{' || next === '}' || (inPlural && next === '#')) {
        const end = src.indexOf("'", pos + 1);
        if (end < 0) throw new MessageError(`Unclosed quote at ${pos}`);
        text += src.slice(pos + 1, end); pos = end + 1; continue;
      }
      text += c; pos++; continue;
    }
    if (c === '}') {
      if (depth === 0) throw new MessageError(`Unexpected } at ${pos}`);
      flush();
      return { nodes, pos };
    }
    if (c === '#' && inPlural) { flush(); nodes.push({ pound: true }); pos++; continue; }
    if (c === '{') {
      flush();
      const r = parseArg(src, pos + 1, inPlural, depth + 1);
      nodes.push(r.node); pos = r.pos; continue;
    }
    text += c; pos++;
  }
  if (depth > 0) throw new MessageError('Missing }');
  flush();
  return { nodes, pos };
}

function readWord(src, pos) {
  while (/\s/.test(src[pos] || '')) pos++;
  const start = pos;
  while (pos < src.length && /[\w=.-]/.test(src[pos])) pos++;
  return { word: src.slice(start, pos), pos };
}

function skipSpace(src, pos) {
  while (/\s/.test(src[pos] || '')) pos++;
  return pos;
}

function parseArg(src, pos, inPlural, depth) {
  const name = readWord(src, pos);
  if (!name.word) throw new MessageError(`Missing argument name at ${pos}`);
  pos = skipSpace(src, name.pos);
  if (src[pos] === '}') return { node: { arg: name.word }, pos: pos + 1 };
  if (src[pos] !== ',') throw new MessageError(`Expected , or } after {${name.word}`);
  const type = readWord(src, pos + 1);
  pos = skipSpace(src, type.pos);
  if (src[pos] === '}') return { node: { arg: name.word, type: type.word }, pos: pos + 1 };
  if (src[pos] !== ',') throw new MessageError(`Expected , after {${name.word}, ${type.word}`);
  if (type.word !== 'plural' && type.word !== 'select') throw new MessageError(`"${type.word}" takes no options`);
  pos++;
  const options = {};
  for (;;) {
    pos = skipSpace(src, pos);
    if (src[pos] === '}') break;
    const key = readWord(src, pos);
    if (!key.word) throw new MessageError(`Expected an option name in {${name.word}}`);
    pos = skipSpace(src, key.pos);
    if (src[pos] !== '{') throw new MessageError(`Expected { after option "${key.word}"`);
    const body = parseBody(src, pos + 1, type.word === 'plural' || inPlural, depth + 1);
    options[key.word] = body.nodes;
    pos = body.pos + 1;
  }
  if (!options.other) throw new MessageError(`{${name.word}, ${type.word}} needs an "other" option`);
  return { node: { arg: name.word, type: type.word, options }, pos: pos + 1 };
}

const cache = new Map();

export function parse(src) {
  if (cache.has(src)) return cache.get(src);
  const { nodes } = parseBody(String(src), 0, false, 0);
  cache.set(src, nodes);
  return nodes;
}

export function argumentsOf(src) {
  const out = new Map();
  const walk = (nodes) => {
    for (const n of nodes) {
      if (typeof n !== 'object' || n.pound) continue;
      if (!out.has(n.arg)) out.set(n.arg, new Set());
      out.get(n.arg).add(n.type || 'text');
      if (n.options) Object.values(n.options).forEach(walk);
    }
  };
  walk(parse(src));
  return out;
}

export function pluralNodes(src) {
  const out = [];
  const walk = (nodes) => {
    for (const n of nodes) {
      if (typeof n !== 'object' || n.pound) continue;
      if (n.type === 'plural') out.push(n);
      if (n.options) Object.values(n.options).forEach(walk);
    }
  };
  walk(parse(src));
  return out;
}

const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const pluralRules = new Map();
function pluralCategory(locale, n) {
  if (!pluralRules.has(locale)) pluralRules.set(locale, new Intl.PluralRules(locale));
  return pluralRules.get(locale).select(n);
}

const FORMATTERS = {
  text: (v) => ({ text: v }),
  mana: (v) => ({
    html: (String(v).match(/\d+|./g) || []).map((c) => symbolHtml(`{${c}}`) || `<i class="pip p${escHtml(c)}"></i>`).join(''),
    text: String(v).split('').map((c) => `{${c}}`).join(''),
  }),
  lowerfirst: (v, ctx) => ({ raw: true, text: lowerFirst(v, ctx.locale) }),
  upperfirst: (v, ctx) => ({ text: upperFirst(v, ctx.locale) }),
  indefinite: (v, ctx) => ({ text: indefinite(v, ctx.locale) }),
  raw: (v) => ({ raw: true, text: v }),
};

function indefinite(v, locale) {
  const s = String(v ?? '');
  if (!/^en\b/i.test(locale) || !s) return s;
  const word = s.replace(/^(?:<[^>]*>|\[\[[a-z_]+\]\] ?)*/, '');
  return `${/^(?:[aeiou]|x-|hour|honest)/i.test(word) && !/^(?:one|uni|use|eu)/i.test(word) ? 'an' : 'a'} ${s}`;
}

function upperFirst(v, locale) {
  const s = String(v ?? '');
  const m = /^((?:<[^>]*>|\[\[[a-z_]+\]\] ?)*)(.)/su.exec(s);
  if (!m) return s;
  return m[1] + m[2].toLocaleUpperCase(locale) + s.slice(m[0].length);
}

function lowerFirst(v, locale) {
  const s = String(v ?? '');
  const m = /^((?:<[^>]*>|\[\[[a-z_]+\]\] ?)*)(.)/su.exec(s);
  if (!m) return s;
  return m[1] + m[2].toLocaleLowerCase(locale) + s.slice(m[0].length);
}

function render(nodes, params, ctx, pound) {
  let out = '';
  for (const n of nodes) {
    if (typeof n === 'string') { out += ctx.html ? escHtml(n) : n; continue; }
    if (n.pound) { out += String(pound); continue; }
    const v = params[n.arg];
    if (n.type === 'plural') {
      const num = Number(v);
      const exact = n.options[`=${num}`];
      const branch = exact || n.options[pluralCategory(ctx.locale, num)] || n.options.other;
      out += render(branch, params, ctx, num);
      continue;
    }
    if (n.type === 'select') {
      out += render(n.options[String(v)] || n.options.other, params, ctx, pound);
      continue;
    }
    const f = FORMATTERS[n.type || 'text'];
    if (!f) throw new MessageError(`Unknown format "${n.type}"`);
    const isHtml = v instanceof Html;
    const r = f(isHtml ? v.html : v ?? '', ctx);
    if (r.raw || (isHtml && ctx.html && r.html === undefined)) out += String(r.text);
    else if (ctx.html && r.html !== undefined) out += r.html;
    else out += ctx.html ? escHtml(r.text) : r.text;
  }
  return out;
}

export function format(src, params = {}, { locale = 'en', html = false, lookup = () => undefined } = {}) {
  return render(parse(src), params, { locale, html, lookup }, '');
}
