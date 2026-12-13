const SELF = '(?:this creature|this spell|this permanent|this artifact|this enchantment|it|~)';

const lowerFirst = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s);
const upperFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const sentence = (s) => upperFirst(s.trim().replace(/\s+/g, ' ').replace(/([^.!?])$/, '$1.'));

function words(text, t) {
  return text
    .replace(/\badd ((?:\{[^}]+\})+)/gi, 'get $1')
    .replace(new RegExp(`\\b${SELF} deals (\\d+|X) damage to (.+?)(?=\\.|$)`, 'gi'), (_, n, to) => `zap ${to} for ${n}`)
    .replace(/\bdeals (\d+|X) damage to\b/gi, 'zaps for $1:')
    .replace(/\breturn (.+?) to (its|their) owners?'?s? hands?/gi, (_, what, whose) => `send ${what} back to ${whose === 'their' ? "their owners' hands" : "its owner's hand"}`)
    .replace(/\btap target (.+?)(?=\.|$)/gi, 'turn a $1 sideways')
    .replace(/\bat the beginning of your upkeep\b/gi, 'at the start of your turn')
    .replace(/\bany target\b/gi, '\u0001')
    .replace(/\buntil end of turn\b/gi, t('duration.until_end_of_turn') || 'this turn')
    .replace(/\bgains? (\d+|X) life\b/gi, (all, n) => `${/gains/i.test(all) ? 'gets' : 'get'} ${n} life`)
    .replace(/\btarget (?=[aeiou])/gi, 'an ')
    .replace(/\btarget\b/gi, 'a')
    .replace(/\u0001/g, 'any target');
}

function cost(text, t) {
  const parts = text.split(/,\s*/).map((p) => {
    if (/^(\{[^}]+\})+$/.test(p)) return p;
    return words(lowerFirst(p), t);
  });
  return parts.join(', ');
}

export function kidDraft(line, t, { names = [] } = {}) {
  let text = line.replace(/\s*\([^)]*\)/g, '').trim();
  for (const name of names.filter(Boolean)) text = text.split(name).join('this creature');
  const enters = text.match(new RegExp(`^When ${SELF} enters(?: the battlefield)?, (.+)$`, 'i'));
  if (enters && t('trigger.enters')) return t.format('trigger.enters', { text: sentence(words(enters[1], t)) });
  const when = text.match(/^(When|Whenever|At) ([^,]+), (.+)$/i);
  if (when) return `${upperFirst(words(when[1] === 'At' ? `at ${when[2]}` : `when ${when[2].replace(new RegExp(`^${SELF}\\b`, 'i'), 'this creature')}`, t))}: ${lowerFirst(sentence(words(when[3], t)))}`;
  const activated = text.match(/^([^:"]+): (.+)$/);
  if (activated && /\{/.test(activated[1])) return `${cost(activated[1], t)}: ${lowerFirst(sentence(words(activated[2], t)))}`;
  return sentence(words(text, t));
}
