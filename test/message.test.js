import { test } from 'node:test';
import assert from 'node:assert/strict';
import { format, parse, argumentsOf, MessageError } from '../src/message.js';
import { json } from './helpers.js';
import { useSymbols } from '../src/symbols.js';

useSymbols(json('data/symbols.json'));

test('plain arguments', () => {
  assert.equal(format('Illus. {artist}', { artist: 'Sam Burley' }), 'Illus. Sam Burley');
});

test('plural forms follow each language', () => {
  const en = '{n, plural, one {# card} other {# cards}}';
  assert.equal(format(en, { n: 1 }), '1 card');
  assert.equal(format(en, { n: 2 }), '2 cards');
  const pl = '{n, plural, one {# karta} few {# karty} many {# kart} other {# karty}}';
  assert.equal(format(pl, { n: 1 }, { locale: 'pl' }), '1 karta');
  assert.equal(format(pl, { n: 3 }, { locale: 'pl' }), '3 karty');
  assert.equal(format(pl, { n: 5 }, { locale: 'pl' }), '5 kart');
  const exact = '{n, plural, =1 {a card} other {# cards}}';
  assert.equal(format(exact, { n: 1 }), 'a card');
});

test('select picks a branch', () => {
  const s = '{g, select, f {la} m {le} other {les}}';
  assert.equal(format(s, { g: 'f' }), 'la');
  assert.equal(format(s, { g: 'x' }), 'les');
});

test('a word is plural unless its count is singular in that language', () => {
  const word = '{n, plural, one {card} other {cards}}';
  assert.deepEqual([format(word, {}), format(word, { n: 1 }), format(word, { n: 2 }), format(word, { n: 0 })], ['cards', 'card', 'cards', 'cards']);
  assert.equal(format(word, { n: 0 }, { locale: 'fr' }), 'card');
});

test("mana symbols render as Magic's symbols in HTML and as symbols in text", () => {
  assert.equal(format('Pay {m, mana}', { m: 'R' }, { html: true }), 'Pay <img class="sym" src="https://svgs.scryfall.io/card-symbols/R.svg" alt="{R}" title="one red mana">');
  assert.match(format('Pay {m, mana}', { m: '12G' }, { html: true }), /12\.svg.*G\.svg/);
  assert.equal(format('Pay {m, mana}', { m: 'R' }), 'Pay {R}');
});

test('translated text is escaped in HTML', () => {
  assert.equal(format('<b>{x}</b>', { x: '<i>' }, { html: true }), '&lt;b&gt;&lt;i&gt;&lt;/b&gt;');
});

test('apostrophes are plain text unless they quote a brace', () => {
  assert.equal(format("Can't block."), "Can't block.");
  assert.equal(format("Use '{braces}' and ''"), 'Use {braces} and \'');
});

test('lowerfirst lowers the first letter only', () => {
  assert.equal(format('Enters: {t, lowerfirst}', { t: 'Draw a card.' }), 'Enters: draw a card.');
  assert.equal(format('Enters: {t, lowerfirst}', { t: 'İyi' }, { locale: 'tr' }), 'Enters: iyi');
});

test('broken templates are reported', () => {
  assert.throws(() => parse('Draw {n'), MessageError);
  assert.throws(() => parse('{n, plural, one {x}}'), /other/);
  assert.throws(() => parse('a } b'), MessageError);
});

test('arguments are listed with their formats', () => {
  const args = argumentsOf('Make {n, spellout} {power}/{toughness} {n, plural, one {x} other {y}}');
  assert.deepEqual([...args.keys()].sort(), ['n', 'power', 'toughness']);
  assert.deepEqual([...args.get('n')].sort(), ['plural', 'spellout']);
});
