const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let KNOWN = {};

export function useSymbols(map) {
  KNOWN = map || {};
}

export const SYMBOLS = [
  { syntax: '{T}', meaning: 'Tap: turn this card sideways.' },
  { syntax: '{Q}', meaning: 'Untap: turn this card straight again.' },
  { syntax: '{W} {U} {B} {R} {G}', examples: ['{W}', '{U}', '{B}', '{R}', '{G}'], meaning: 'One mana of that color: white, blue, black, red or green.' },
  { syntax: '{0} to {20}', examples: ['{1}', '{2}', '{3}'], meaning: 'That much mana, any color.' },
  { syntax: '{X}', meaning: 'An amount you choose.' },
];

export const KID_SYMBOLS = ['{T}', '{Q}', '{W}', '{U}', '{B}', '{R}', '{G}', '{1}', '{2}', '{3}', '{X}'];

export function symbolHtml(symbol, { cls = 'sym', style = '' } = {}) {
  const key = symbol.toUpperCase();
  const s = KNOWN[key];
  return s ? `<img class="${cls}" src="${esc(s.svg)}" alt="${esc(key)}" title="${esc(s.english)}"${style ? ` style="${style}"` : ''}>` : null;
}

export function symbolsHtml(text) {
  return String(text).split(/(\{[^{}]+\})/).map((p) => (/^\{[^{}]+\}$/.test(p) ? symbolHtml(p) || esc(p) : esc(p))).join('');
}

export const inlineIcons = (html, iconUrl) => html.replace(/<i class="ii" data-icon="([a-z_]+)"><\/i>/g, (_, n) => `<i class="ii" style="--icon:url('${iconUrl(n)}')"></i>`);
