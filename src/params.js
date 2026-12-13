import { isPlural } from './phrasebook.js';
import { Html, format } from './message.js';
import { wordKey, magicWord, isWordKey } from './words.js';

const SLOT = /\{(?:(\w+):(\w+)[+*?]?|(\w+)\|[^|{}]+\|[^|{}]+)\}/g;
const PLAIN = new Set(['number', 'mana', 'pt', 'effect', 'word']);
const LIST = { or: 'disjunction', 'and/or': 'disjunction', and: 'conjunction' };

function slotArgs(text) {
  const out = [];
  for (const m of text.matchAll(SLOT)) {
    if (!m[1]) continue;
    out.push(m[1]);
    if (!PLAIN.has(m[2])) out.push(`${m[1]}_id`, `${m[1]}_plural`, `${m[1]}_gender`);
  }
  return out;
}

export function ruleArgs(rule) {
  const keys = [];
  for (const p of rule.patterns || []) {
    const text = typeof p === 'string' ? p : p.text;
    keys.push(...slotArgs(text));
    if (typeof p !== 'string' && p.params) keys.push(...Object.keys(p.params));
  }
  for (const k of rule.params || []) keys.push(k, ...(k === 'color' ? ['color_id', 'color_plural', 'color_gender'] : []));
  return [...new Set(keys)].sort();
}

export function argsByKey(book) {
  const out = { 'credit.illus': ['artist'], 'frame.activated': ['cost', 'text'], 'frame.mode': ['text'] };
  for (const r of [...(book.abilities || []), ...(book.lands ? [book.lands] : [])]) out[`ability.${r.id}`] = ruleArgs(r);
  for (const r of book.keywords || []) out[`keyword.${r.id}`] = ruleArgs(r);
  for (const r of book.costs || []) out[`cost.${r.id}`] = ruleArgs(r);
  for (const r of book.triggers || []) out[`trigger.${r.id}`] = [...ruleArgs(r), 'text'];
  for (const r of book.frames || []) out[`frame.${r.id}`] = [...ruleArgs(r).filter((k) => k !== 'text'), 'text'];
  for (const [type, rules] of Object.entries(book.types || {})) {
    for (const r of rules) out[`${type}.${r.id}`] = [...new Set([...ruleArgs(r), 'n'])].sort();
  }
  return out;
}

export function allowedArgs(key, book) {
  if (key.endsWith('.gender')) return [];
  if (key.startsWith('color.') || isWordKey(key)) return ['n'];
  if (key === 'ref.any_target_item') return ['kind', 'kind_gender'];
  if (key.startsWith('keyword.') && !(key in argsByKey(book))) return ['n'];
  return argsByKey(book)[key] || [];
}

const formatters = new Map();
export function listFormat(locale, join) {
  const k = `${locale}|${join}`;
  if (!formatters.has(k)) {
    let f;
    try { f = new Intl.ListFormat(locale, { type: LIST[join] || 'conjunction', style: 'long' }); } catch { f = new Intl.ListFormat('en', { type: LIST[join] || 'conjunction' }); }
    formatters.set(k, f);
  }
  return formatters.get(k);
}

const clean = (s) => String(s).replace(/ {2,}/g, ' ').replace(/ ([.,:;!?])/g, '$1').trim();
const wrap = (s, opts) => (opts.html ? new Html(clean(s)) : clean(s));

const WORD_TYPES = { card_type: 'type', subtype: 'subtype' };

const kindOf = (x) => (x.type === 'object' && x.params?.kind?.type === 'card_type' ? x.params.kind.id : x.id);

const countOf = (n, plural) => (typeof n === 'number' ? n : n !== undefined || plural ? undefined : 1);

function headGender(v, own) {
  for (const [k, p] of Object.entries(v.params || {})) {
    if (!p || typeof p !== 'object' || (p.list && p.join === ' ')) continue;
    if (own[`${k}_gender`]) return own[`${k}_gender`];
  }
  return '';
}

function renderValue(v, t, inherited = {}, opts = {}) {
  if (v === null || v === undefined) return { text: '', id: '', plural: false, gender: '' };
  if (typeof v !== 'object') return { text: v, id: String(v), plural: false, gender: '' };
  if (v.type === 'target') opts = { ...opts, inTarget: true };
  if (v.list) {
    const present = v.list.filter((x) => !(opts.absent?.has(kindOf(x)) && (x.type === 'object' || x.type === 'card_type')));
    const shown = present.length ? present : v.list;
    if (shown.length === 1 && v.join !== ' ' && v.type !== 'mana') return renderValue(shown[0], t, inherited, opts);
    const items = v.type === 'mana'
      ? shown.map((x) => ({ text: format('{m, mana}', { m: x }, { locale: t.locale, html: opts.html }) }))
      : shown.map((x) => renderValue(x, t, inherited, opts));
    const texts = items.map((i) => String(i.text)).filter(Boolean);
    const text = v.join === ' ' ? texts.join(' ') : listFormat(t.locale, v.join).format(texts);
    return { text: wrap(text, opts), id: v.list[0]?.id ?? '', plural: isPlural(v), gender: v.join === ' ' ? '' : items[0]?.gender ?? '' };
  }
  const icon = opts.html && (opts.inTarget || v.type === 'self') && opts.icons?.get(`${v.type}.${v.id}`);
  if (v.type === 'self') opts = { ...opts, inTarget: false };
  const plural = isPlural(v) || Boolean(inherited.plural);
  const own = renderParams(v.params || {}, t, { ...inherited, plural }, opts);
  const n = countOf(own.n ?? inherited.n, plural);
  const word = WORD_TYPES[v.type];
  const key = word ? wordKey(word, v.word ?? v.id) : `${v.type}.${v.id}`;
  let text = t.format(key, { ...own, n }, opts);
  if (text === undefined && word) text = magicWord(word, v.word ?? v.id, n);
  if (icon && text) text = `${iconMark(icon)}${clean(text)}`;
  return { text: wrap(text ?? v.id, opts), id: v.id, plural, gender: t(`${key}.gender`) ?? headGender(v, own) };
}

const iconMark = (name) => `<i class="ii" data-icon="${name}"></i>`;

export function inlineIcons(text, html) {
  return html ? String(text).replace(/\[\[([a-z_]+)\]\] ?/g, (_, n) => iconMark(n)) : String(text).replace(/\[\[[a-z_]+\]\] ?/g, '');
}

const isLookup = (v) => (v.list ? v.list.every(isLookup) : !Object.keys(v.params || {}).length);

export function renderParams(params, t, inherited = {}, opts = {}, top = false) {
  const out = {};
  const n = typeof params.n === 'number' ? params.n : inherited.n;
  const child = { ...(n !== undefined ? { n } : {}), ...(inherited.plural && n === undefined ? { plural: true } : {}) };
  for (const [k, v] of Object.entries(params)) {
    if (v && typeof v === 'object') {
      const r = renderValue(v, t, top && !isLookup(v) ? {} : child, opts);
      out[k] = r.text;
      out[`${k}_id`] = r.id;
      out[`${k}_plural`] = r.plural ? 'true' : 'false';
      out[`${k}_gender`] = r.gender || '';
    } else out[k] = v;
  }
  return out;
}
