import { cardView } from './card.js';
import { translator } from './reword.js';
import { usedWords, anyTargetKinds, languageBase, typeWord } from './words.js';
import { assetText, phraseKeys } from './lang.js';

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ') || ' ';
const code_ = (s) => (s == null ? ' ' : `\`${String(s).replace(/\|/g, '\\|').replace(/`/g, "'")}\``);
const row = (...cells) => `| ${cells.join(' | ')} |`;

function viewLines(m) {
  const lines = [`**${cell(m.title)}**${m.subtitle ? ` *(${cell(m.subtitle)})*` : ''}`, cell(m.typeText)];
  if (m.keywords.length) lines.push(cell(m.keywords.map((k) => k.label).join(', ')));
  for (const a of m.abilities) lines.push(cell(a.text));
  for (const u of m.unmatched) lines.push(`⚠ ${cell(u)}`);
  if (m.power !== undefined) lines.push(`${m.power}/${m.toughness}`);
  return lines;
}

const EXAMPLES = [
  { what: 'A count of 1 picks the singular word', card: 'attended_knight', line: 'ability', key: 'ability.tokens', word: 'subtype.soldier' },
  { what: 'Any other count picks the plural', card: 'raise_the_alarm', line: 'ability', key: 'ability.tokens', word: 'subtype.soldier' },
  { what: 'Counts in a sentence agree too', card: 'cloudkin_seer', line: 'ability', key: 'ability.draw' },
  { what: '"Life" is counted in some languages', card: 'vampire_sovereign', line: 'ability', key: 'ability.drain' },
  { what: 'An article agrees with a feminine word', card: 'murder', line: 'ability', key: 'target.target', word: 'type.creature' },
  { what: 'An article agrees with a masculine word', card: 'viashino_pyromancer', line: 'ability', key: 'target.target', word: 'object.player' },
  { what: 'Describing words go where the language puts them', card: 'rabid_bite', line: 'ability', key: 'phrase.phrase' },
  { what: '"This" agrees with what it points at', card: 'furnace_whelp', line: 'ability', key: 'self.this', word: 'type.creature' },
  { what: 'Several things, then "they"', card: 'frost_breath', line: 'ability', key: 'ability.freeze' },
  { what: 'A sentence inside a frame', card: 'gravedigger', line: 'ability', key: 'frame.may' },
  { what: 'Type words in the language\'s order', card: 'forest', line: 'type', key: 'type_line.land' },
  { what: 'Subtypes in the language\'s order', card: 'attended_knight', line: 'type', meta: 'subtype_order' },
];

export function compareMarkdown({ code, lang, en, cards, rules, assets }) {
  const tEn = translator(null, en), t = translator(lang, en);
  const base = languageBase(en, cards, rules);
  const name = lang._meta?.name || code;
  const review = lang._meta?.review || {};
  const views = cards.map((c) => [c, cardView(c, { t: tEn, rules }), cardView(c, { t, rules })]);
  const byId = Object.fromEntries(views.map(([c, a, b]) => [c.id, [a, b]]));
  const out = [];

  out.push(`# ${name}: side by side with English`, '');
  out.push(`> **${review.status === 'reviewed' ? `Reviewed by ${review.by || 'a native speaker'}` : 'Needs review by a native speaker.'}**`);
  if (review.status !== 'reviewed') out.push('> No one who speaks this language has checked it yet. The engine handles counts, gender and word order, but every word needs a person who speaks it to check it. See [How to review](#how-to-review).');
  out.push('', `Made by \`npm run lang -- compare ${code}\` from \`text/${code}.json\`, \`data/cards.json\` and \`data/decks.json\`. Don't edit this page: change those files and run the command again. \`npm test\` fails when this page is out of date.`, '');

  out.push('## How the sentences agree', '');
  out.push('Each language file says how its own words change. The engine passes each sentence the count and the gender of the words in it, and the language decides what to do with them. Every example below is a real line from a card in the game.', '');
  out.push(row('What it shows', 'English', name, `How \`text/${code}.json\` says it`), row('---', '---', '---', '---'));
  for (const ex of EXAMPLES) {
    const [a, b] = byId[ex.card] || [];
    if (!a) continue;
    const pick = (m) => (ex.line === 'type' ? m.typeText : m.abilities[0]?.text);
    const how = [ex.key && code_(lang[ex.key] ?? en[ex.key]), ex.word && `${code_(ex.word)} is ${code_(t.format(ex.word, { n: 1 }))}${t(`${ex.word}.gender`) ? `, gender ${code_(t(`${ex.word}.gender`))}` : ''}`, ex.meta && `${code_(`_meta.${ex.meta}`)} is ${code_(lang._meta?.[ex.meta] ?? 'not set')}`].filter(Boolean).join('<br>');
    out.push(row(ex.what, cell(pick(a)), cell(pick(b)), how));
  }
  const plural = new Intl.PluralRules(code), counts = [0, 1, 2, 5];
  out.push('', `Which counts are singular is the language's own rule: in ${name}, ${counts.map((n) => `${n} is \`${plural.select(n)}\``).join(', ')}. A word with no count (a phrase like "creatures you control") is plural.`, '');

  out.push('## Cards', '');
  out.push(row('English', name), row('---', '---'));
  for (const [, a, b] of views) {
    const left = viewLines(a), right = viewLines(b);
    for (let i = 0; i < Math.max(left.length, right.length); i++) out.push(row(left[i] ?? ' ', right[i] ?? ' '));
  }
  out.push('');

  const decks = assets?.decks?.decks || [];
  if (decks.length) {
    const enText = assetText(assets, 'en'), text = assetText(assets, code);
    out.push('## Decks', '', row('English', name), row('---', '---'));
    for (const d of decks) out.push(row(`**${cell(enText[`decks.${d.id}.name`])}** ${cell(enText[`decks.${d.id}.description`])}`, `**${cell(text[`decks.${d.id}.name`])}** ${cell(text[`decks.${d.id}.description`])}`));
    out.push('');
  }

  out.push('## Type words', '');
  out.push(`The Magic words on the cards, and the ${name} for each. Types keep their Magic meaning; a subtype may be renamed to something a child knows.`, '');
  out.push(row('Magic', 'English (1 / more)', `${name} (1 / more)`, 'Gender'), row('---', '---', '---', '---'));
  const used = usedWords(cards, rules, { anyTarget: anyTargetKinds(rules) });
  const words = [...used].map(([key, w]) => [key, w, key.split('.')[0]]);
  for (const k of ['card', 'player', 'opponent']) words.push([`object.${k}`, k, 'object']);
  for (const [key, w, kind] of words) {
    const form = (tt, n) => (kind === 'object' ? tt.format(key, { n }) : typeWord(tt, kind, w, n).text);
    out.push(row(cell(w), `${cell(form(tEn, 1))} / ${cell(form(tEn, 2))}`, `${cell(form(t, 1))} / ${cell(form(t, 2))}`, code_(t(`${key}.gender`) ?? null)));
  }
  out.push('');

  out.push('## Every line', '');
  out.push(`Each line of \`text/${code}.json\` next to the English it translates. The \`{...}\` parts are filled in by the game: keep them, and use the forms your language needs.`, '');
  out.push(row('Key', 'English', name), row('---', '---', '---'));
  for (const key of phraseKeys(base)) out.push(row(code_(key), code_(base[key]), lang[key] === undefined ? '*missing*' : code_(lang[key])));
  out.push('');

  out.push('## How to review', '');
  out.push(`1. Read the [Cards](#cards). Would a parent read this to a three-year-old? Is it correct ${name}?`);
  out.push(`2. To change a line, find its key under [Every line](#every-line) and edit it in \`text/${code}.json\`. A card or deck name is in \`data/cards.json\` or \`data/decks.json\`, next to \`"en"\`.`);
  out.push(`3. Run \`npm run lang -- stamp ${code}\`, \`npm run lang -- compare ${code}\` and \`npm run golden\`, then \`npm test\`.`);
  out.push(`4. When it all reads well, set \`"review": { "status": "reviewed", "by": "your name" }\` in the \`_meta\` of \`text/${code}.json\`.`);
  if (review.questions?.length) {
    out.push('', 'Questions for the reviewer:', '');
    for (const q of review.questions) out.push(`- ${q}`);
  }
  return out.join('\n') + '\n';
}
