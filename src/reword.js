import { compileBook, analyze } from './phrasebook.js';
import { format } from './message.js';
import { renderParams, listFormat, inlineIcons } from './params.js';
import { Html } from './message.js';

export function loadRules(book, settings = {}, words = null) {
  const rules = compileBook(book, words);
  rules.absent = new Set(settings.absent || []);
  return rules;
}

export function reword(card, rules) {
  const parts = analyze(rules, card);
  return {
    keywords: parts.keywords,
    parts,
    abilities: parts.abilities,
    unmatched: parts.unmatched,
  };
}

export function translator(lang, en) {
  const locale = (lang && lang._meta && lang._meta.code) || 'en';
  const t = (key) => (lang && typeof lang[key] === 'string' ? lang[key] : en[key]);
  t.locale = locale;
  t.meta = (lang && lang._meta) || (en && en._meta) || {};
  t.pick = (localized) => {
    if (!localized) return undefined;
    return localized[locale] ?? localized[locale.split('-')[0]] ?? localized.en;
  };
  t.format = (key, params = {}, opts = {}) => {
    const src = t(key);
    return src === undefined ? undefined : format(src, params, { locale, lookup: t, ...opts });
  };
  return t;
}

const tidy = (s) => String(s).replace(/ {2,}/g, ' ').replace(/ ([.,:;!?])/g, '$1').replace(/^ | $/g, '');

function effectText(e, t, opts = {}) {
  if (e.frame) {
    const inner = effectText(e.inner, t, opts);
    const text = t.format(`frame.${e.frame}`, { ...renderParams(e.params, t, {}, opts, true), text: opts.html ? new Html(inner) : inner }, opts);
    return text ?? inner;
  }
  return t.format(`ability.${e.id}`, renderParams(e.params, t, {}, opts, true), opts) ?? e.id;
}

function costText(costs, t, opts = {}) {
  const parts = costs.map((c) => t.format(`cost.${c.id}`, renderParams(c.params, t, {}, opts, true), opts) ?? c.id);
  return listFormat(t.locale, 'and').format(parts);
}

export function abilityText(ab, t, { html = true, icons = null, absent = null } = {}) {
  const opts = { html, icons, absent };
  const w = (s) => (html ? new Html(s) : s);
  const effects = ab.effects || [{ id: ab.id, params: ab.params }];
  let text = tidy(effects.map((e) => effectText(e, t, opts)).join(' '));
  if (ab.costs) text = t.format('frame.activated', { cost: w(costText(ab.costs, t, opts)), text: w(text) }, opts) ?? text;
  if (ab.trigger) text = t.format(`trigger.${ab.trigger.id}`, { ...renderParams(ab.trigger.params || {}, t, {}, opts, true), text: w(text) }, opts) ?? text;
  else if (ab.triggerId) text = t.format(`trigger.${ab.triggerId}`, { text: w(text) }, opts) ?? text;
  if (ab.mode) text = t.format('frame.mode', { text: w(text) }, opts) ?? text;
  return tidy(inlineIcons(text, html));
}

export function keywordText(k, t, { html = true, icons = null, absent = null } = {}) {
  return tidy(inlineIcons(t.format(`keyword.${k.id}`, renderParams(k.params || {}, t, {}, { html, icons, absent }, true), { html }) ?? k.id, html));
}
