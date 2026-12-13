import { reword, abilityText, keywordText } from './reword.js';
import { termsOf, canonicalLine } from './phrasebook.js';
import { title } from './model.js';
import { typeWord, subtypeLine } from './words.js';
import { symbolsHtml, symbolHtml, inlineIcons } from './symbols.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function gemPips(colored) {
  const top = colored.slice(0, 3), rest = colored.slice(3);
  const angles = { 1: [90], 2: [67, 113], 3: [44, 90, 136] }[top.length] || [];
  const pip = (c, x, y) => symbolHtml(`{${c}}`, { cls: 'pip', style: `left:${x}%;top:${y}%` }) || `<i class="pip p${c}" style="left:${x}%;top:${y}%"></i>`;
  const out = top.map((c, i) => {
    const a = (angles[i] * Math.PI) / 180;
    return pip(c, (50 + 49 * Math.cos(a)).toFixed(1), (50 + 49 * Math.sin(a)).toFixed(1));
  });
  rest.forEach((c, i) => out.push(pip(c, 50 + (i - (rest.length - 1) / 2) * 38, rest.length === 1 ? 137 : 132)));
  return out.join('');
}

function typeLine(card, t) {
  const word = (kind, w) => typeWord(t, kind, w, 1).text;
  const supers = card.supertypes.map((w) => word('supertype', w));
  const types = card.types.map((w) => word('type', w));
  if (card.isLand) return t.format('type_line.land', { supertypes: supers.join(' '), types: types.join(' ') }).replace(/ {2,}/g, ' ').trim();
  const subs = subtypeLine(t, card.subtypes);
  return [...supers, ...types].map((w) => upperFirst(w, t.locale)).concat(subs ? [subs] : []).join(' · ');
}

const upperFirst = (s, locale) => (s ? s[0].toLocaleUpperCase(locale) + s.slice(1) : s);

const inLanguage = (byCode, locale) => byCode?.[locale] ?? byCode?.[locale.split('-')[0]];

function magicName(card, t) {
  const english = t.locale.split('-')[0] === 'en';
  return inLanguage(card.printedNames, t.locale) || (card.isToken && !english ? null : card.name);
}

export function displayName(card, t) {
  return inLanguage(card.displayName, t.locale) || (card.isToken ? subtypeLine(t, card.subtypes) : null);
}

export function cardTitle(card, t) {
  if (card.isToken) return title(magicName(card, t), displayName(card, t));
  const official = inLanguage(card.printedNames, t.locale);
  const kid = inLanguage(card.displayName, t.locale);
  if (kid) return title(official || card.name, kid);
  if (official) return { title: official, subtitle: null };
  return title(card.name, card.displayName?.en);
}

export const cardId = (name) => name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f']/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

const iconOnly = (k) => k.icon && !Object.keys(k.params || {}).length;

export function printedLines(card) {
  return new Map(card.oracleText.split('\n').map((l) => [canonicalLine(l, [card.name, card.shortName]), l.replace(/\s*\([^)]*\)/g, '').trim()]));
}

export function cardView(card, { t, rules, artUrl, size }) {
  const parts = reword(card, rules);
  const { title: name, subtitle } = cardTitle(card, t);
  const icons = Object.entries(rules.book.type_icons || {});
  const art = card.art || {};
  const opts = { icons: rules.typeIcons, absent: rules.absent };
  return {
    id: card.id,
    title: name,
    subtitle,
    isLand: card.isLand,
    isToken: card.isToken,
    color: ((card.colors.length === 1 ? card.colors[0] : card.producedMana[0]) || card.colorIdentity[0] || '').toLowerCase(),
    mv: card.manaValue,
    colored: [...card.manaCost.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]).filter((c) => !/^(\d+|X)$/.test(c)),
    hasCost: !!card.manaCost,
    typeText: typeLine(card, t),
    typeIcon: (icons.find(([type]) => card.types.some((w) => w.toLowerCase() === type)) || [, 'creature'])[1],
    keywords: parts.keywords.filter(iconOnly).map((k) => ({ icon: k.icon, label: keywordText(k, t, { html: false, absent: rules.absent }) })),
    abilities: [
      ...parts.keywords.filter((k) => !iconOnly(k)).map((k) => ({ icon: k.icon, html: keywordText(k, t, opts), text: keywordText(k, t, { html: false, absent: rules.absent }) })),
      ...parts.abilities.map((a) => ({ icon: a.icon, html: abilityText(a, t, opts), text: abilityText(a, t, { html: false, absent: rules.absent }) })),
      ...parts.unmatched.filter((u) => card.kidLines?.[u.line]).map((u) => ({ icon: null, proposed: true, html: symbolsHtml(card.kidLines[u.line]), text: card.kidLines[u.line] })),
    ],
    unmatched: parts.unmatched.filter((u) => !card.kidLines?.[u.line]).map((u) => printedLines(card).get(u.line) || u.line),
    terms: [...termsOf(parts.parts)],
    power: card.power, toughness: card.toughness,
    artUrl, focus: art.focus || [50, 50], zoom: art.zoom || 1, size,
    artist: art.artist || '',
    credit: t.format('credit.illus', { artist: art.artist || '' }), creditLegal: t('credit.legal'),
  };
}

const ART_BOX = { card: 50 / 86.8, land: 133.3 / 93.6 };

function artWidthPercent(size, boxRatio, zoom = 1) {
  const [w, h] = size || [626, 457];
  return Math.max(1, boxRatio * (w / h)) * zoom * 100;
}

function artImg(m) {
  const width = artWidthPercent(m.size, m.isLand ? ART_BOX.land : ART_BOX.card, m.zoom);
  const [x, y] = m.focus;
  return `<img class="art-img" alt="" src="${esc(m.artUrl)}" style="width:${width.toFixed(2)}%;left:${x}%;top:${y}%;transform:translate(-${x}%,-${y}%)">`;
}

export function cardHtml(m, { iconUrl = (n) => `icons/${n}.svg`, square = false } = {}) {
  const ic = (n) => `<i style="--icon:url('${iconUrl(n)}')"></i>`;
  const fit = !m.isLand && m.power !== undefined && m.credit.length > 22 ? ` style="font-size:${(22 / m.credit.length).toFixed(3)}em"` : '';
  const credit = `<div class="foot"><span${fit}>${esc(m.credit)}</span><span>${esc(m.creditLegal)}</span></div>`;
  const cls = `tw-card c-${m.color}${square ? ' square' : ''}`;
  if (m.isLand) {
    const line = m.abilities[0] ? m.abilities[0].text : '';
    return `<div class="${cls} land"><div class="frame">${artImg(m)}
      <div class="plate"><div class="gem pip-orb" style="background:radial-gradient(circle at 36% 30%,rgba(255,255,255,.9),var(--rim) 42%,var(--dark))"></div>
      <div class="name"><b>${esc(m.title)}</b><small${(m.typeText.length + line.length) > 30 ? ` style="font-size:${((3.4 * 33) / (m.typeText.length + line.length + 3)).toFixed(2)}cqw"` : ''}>${esc(m.typeText)} · ${esc(line)}</small></div></div>${credit}</div></div>`;
  }
  const gem = m.hasCost ? `<div class="gem"><b>${m.mv}</b></div><div class="gempips">${gemPips(m.colored)}</div>` : '';
  const sub = m.subtitle ? `<div class="sub">${esc(m.subtitle)}</div>` : '';
  const kws = m.keywords.length ? `<div class="kws">${m.keywords.map((k) => `<i class="kw" title="${esc(k.label)}">${ic(k.icon)}</i>`).join('')}</div>` : '';
  const inline = (html) => inlineIcons(html, iconUrl);
  const abs = m.abilities.map((a) => `<p class="ab${a.proposed ? ' proposed' : ''}"><i class="abi">${a.icon ? ic(a.icon) : ''}</i><span>${inline(a.html)}</span></p>`).join('')
    + m.unmatched.map((u) => `<p class="ab raw"><span>${symbolsHtml(u)}</span></p>`).join('');
  const pt = m.power !== undefined ? `<div class="pt">${esc(m.power)}/${esc(m.toughness)}</div>` : '';
  return `<div class="${cls}${m.hasCost ? '' : ' no-gem'}"><div class="frame">
    <div class="header">${gem}<div class="name"><b>${esc(m.title)}</b></div>${sub}</div>
    <div class="art">${artImg(m)}</div>
    <div class="type"><i class="ti">${ic(m.typeIcon)}</i><span>${esc(m.typeText)}</span></div>
    <div class="box">${kws}<div class="abs">${abs}</div>${credit}</div>${pt}
  </div></div>`;
}
