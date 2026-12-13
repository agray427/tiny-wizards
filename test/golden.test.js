import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, json, cards, rules, en, catalog, cardId, snapshot, words } from './helpers.js';
import { checkCatalog } from '../src/catalog.js';
import { translator } from '../src/reword.js';
import { cardView } from '../src/card.js';
import { cardFromScryfall, title, deckTokens } from '../src/model.js';
import { canonicalLines } from '../src/phrasebook.js';
import { cardList } from '../src/sheets.js';
import { compareMarkdown } from '../src/compare.js';
import { subtypeLine } from '../src/words.js';

function cardText(t) {
  return cards.map((card) => {
    const m = cardView(card, { t, rules });
    const lines = [`${m.title}${m.subtitle ? ` (${m.subtitle})` : ''}`, `  ${m.typeText}`];
    if (m.keywords.length) lines.push(`  ${m.keywords.map((k) => k.label).join(', ')}`);
    for (const a of m.abilities) lines.push(`  ${a.text}`);
    for (const u of m.unmatched) lines.push(`  ! ${u}`);
    if (m.power !== undefined) lines.push(`  ${m.power}/${m.toughness}`);
    return lines.join('\n');
  }).join('\n') + '\n';
}

for (const f of readdirSync(join(ROOT, 'text')).filter((f) => /^[a-z]{2,3}(-[A-Za-z0-9]+)?\.json$/.test(f))) {
  const code = f.replace('.json', '');
  test(`${code} card text matches test/golden/${code}.txt`, () => {
    const lang = code === 'en' ? null : json(`text/${f}`);
    const out = cardText(translator(lang, en));
    const file = join(ROOT, 'test/golden', `${code}.txt`);
    if (process.env.UPDATE_GOLDEN || !existsSync(file)) writeFileSync(file, out);
    assert.equal(out, readFileSync(file, 'utf8'));
  });
  if (code === 'en') continue;
  test(`docs/translations/${code}.md is up to date (npm run lang -- compare ${code})`, () => {
    const md = compareMarkdown({ code, lang: json(`text/${f}`), en, cards, rules, assets: { decks: json('data/decks.json'), cards: catalog } });
    const file = join(ROOT, 'docs/translations', `${code}.md`);
    if (process.env.UPDATE_GOLDEN) writeFileSync(file, md);
    assert.equal(md, existsSync(file) ? readFileSync(file, 'utf8') : '');
  });
}

test('every card in data/cards.json has what it needs', () => {
  assert.deepEqual(checkCatalog(catalog, snapshot, { cardId }), []);
});

test('the catalog check catches mistakes', () => {
  const [id, entry] = Object.entries(catalog)[0];
  const other = Object.values(catalog)[1];
  const bad = {
    [id]: { ...entry, art: { ...entry.art, id: other.art.id } },
    wrong_id: { ...other },
    odd: { oracle_id: entry.oracle_id, name: { en: 'x' }, art: { source: 'somewhere' } },
    renamed: { ...entry, magic_name: { es: 'Otro nombre' } },
  };
  const errors = checkCatalog(bad, snapshot, { cardId }).join('\n');
  assert.match(errors, new RegExp(`${id}: art.id .* is a printing of`));
  assert.match(errors, /wrong_id: the card is/);
  assert.match(errors, /odd: art.source must be scryfall/);
  assert.match(errors, /renamed: magic_name.es is "Otro nombre", but Magic printed this card in es/);

  const oracle = snapshot.oracle[catalog.shock.oracle_id];
  const same = checkCatalog({ shock: { ...catalog.shock, name: { en: oracle.name, es: oracle.printed_names.es } } }, snapshot, { cardId }).join('\n');
  assert.match(same, /shock: name.en is the Magic name "Shock"/);
  assert.match(same, /shock: name.es is the Magic name "Choque"/);
});

test('one subtype word names a creature on type lines, in rules text and on its token', () => {
  const t = translator({ _meta: { code: 'en' }, 'subtype.soldier': '{n, plural, one {Helper} other {Helpers}}' }, en);
  const view = (id) => cardView(cards.find((c) => c.id === id), { t, rules });
  assert.deepEqual([view('soldier').title, view('soldier').subtitle, view('soldier').typeText], ['Helper', 'Soldier', 'Token · Creature · Helper']);
  assert.equal(view('raise_the_alarm').abilities[0].text, 'Make 2 Helpers (1/1).');
  assert.equal(view('attended_knight').abilities[0].text, 'Enters: make 1 Helper (1/1).');
  assert.equal(view('loxodon_line_breaker').typeText, 'Creature · Elephant Helper');
});

test('a subtype no language renames is the Magic word', () => {
  const card = cardFromScryfall({ name: 'X', type_line: 'Legendary Creature — Goblin Time Lord', oracle_text: '' }, { types: words });
  assert.deepEqual([card.supertypes, card.types, card.subtypes, card.isLegendary], [['Legendary'], ['Creature'], ['Goblin', 'Time Lord'], true]);
  assert.equal(cardView(card, { t: translator(null, en), rules }).typeText, 'Legendary · Creature · Goblin Time Lord');
});

test('a language can put the main subtype first', () => {
  const es = translator({ _meta: { code: 'es', subtype_order: 'last-first' }, 'subtype.human': '{n, plural, one {Humano} other {Humanos}}', 'subtype.soldier': '{n, plural, one {Soldado} other {Soldados}}' }, en);
  assert.equal(subtypeLine(es, ['Human', 'Soldier']), 'Soldado humano');
  assert.equal(subtypeLine(es, ['Soldier']), 'Soldado');
  assert.equal(subtypeLine(translator(null, en), ['Human', 'Soldier']), 'Human Soldier');
});

test('the card model keeps the names Magic printed in other languages', () => {
  const card = cardFromScryfall({ name: 'Shock', type_line: 'Instant', oracle_text: '', printed_names: { es: 'Choque', ja: null } }, { types: words });
  assert.deepEqual(card.printedNames, { es: 'Choque' });
});

test('a card shows its Magic name under its kid name only when they differ', () => {
  assert.deepEqual(title('Air Elemental', 'Big Wind Spirit'), { title: 'Big Wind Spirit', subtitle: 'Air Elemental' });
  assert.deepEqual(title('Hill Giant', null), { title: 'Hill Giant', subtitle: null });
  assert.deepEqual(title('Hill Giant', 'Hill Giant'), { title: 'Hill Giant', subtitle: null });
});

test("a legendary card's short name is the card itself", () => {
  const card = cardFromScryfall({ name: 'Ragavan, Nimble Pilferer', type_line: 'Legendary Creature — Monkey Pirate', oracle_text: 'When Ragavan enters, draw a card.' }, { types: words });
  assert.equal(card.shortName, 'Ragavan');
  assert.deepEqual(canonicalLines(card), ['when ~ enters, draw a card.']);
});

test("a deck's tokens are the ones its cards make", () => {
  const byId = Object.fromEntries(cards.map((c) => [c.id, c]));
  assert.deepEqual(byId.raise_the_alarm.tokens, ['soldier']);
  const tokens = Object.fromEntries(json('data/decks.json').decks.map((d) => [d.id, deckTokens(d, byId)]));
  assert.deepEqual(tokens, { w1: ['soldier'], u1: [], b1: [], r1: [], g1: [] });
  const list = cardList(json('data/decks.json'), ['w1'], { tokensOf: (d) => deckTokens(d, byId), tokenCopies: 10 });
  assert.equal(list.filter((e) => e.id === 'soldier').length, 10);
});

test('the catalog check catches a token missing from the catalog', () => {
  const { soldier, ...rest } = catalog;
  assert.match(checkCatalog(rest, snapshot, { cardId }).join('\n'), /attended_knight: makes a token .* not in data\/cards.json/);
});
