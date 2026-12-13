import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translator } from '../src/reword.js';
import { kidDraft } from '../src/draft.js';
import { en, json } from './helpers.js';

const t = translator(null, en);
const draft = (line, names = []) => kidDraft(line, t, { names });

test('a line the game already has words for is drafted with them, and symbols stay symbols', () => {
  assert.equal(draft('{T}: Add {G}.'), '{T}: get {G}.');
  assert.equal(draft('When this creature enters, draw a card.'), 'Enters: draw a card.');
  assert.equal(draft('Shock deals 2 damage to any target.', ['Shock']), 'Zap any target for 2.');
  assert.equal(draft("Return target creature to its owner's hand."), "Send a creature back to its owner's hand.");
});

test('other lines get simpler words, so a reviewer can start from them', () => {
  assert.equal(draft('Tap target creature.'), 'Turn a creature sideways.');
  assert.equal(draft('{2}{R}, {T}: This creature deals 2 damage to any target.'), '{2}{R}, {T}: zap any target for 2.');
  assert.equal(draft('Target creature you control gets +1/+1 until end of turn.'), 'A creature you control gets +1/+1 this turn.');
  assert.equal(draft('At the beginning of your upkeep, you lose 1 life.'), 'At the start of your turn: you lose 1 life.');
});

test("every symbol Scryfall defines draws as Magic's own symbol, in text and in a card's cost", async () => {
  const { symbolHtml, symbolsHtml } = await import('../src/symbols.js');
  const { cardView, cardHtml } = await import('../src/card.js');
  const { cards, rules } = await import('./helpers.js');
  for (const x of Object.keys(json('data/symbols.json'))) assert.ok(symbolHtml(x), x);
  assert.match(symbolsHtml('{T}: get {G}.'), /T\.svg.*: get .*G\.svg/);
  assert.equal(symbolsHtml('{2/W} {C} {S}'), '{2/W} {C} {S}');
  assert.equal(symbolsHtml('{NOPE} <b>'), '{NOPE} &lt;b&gt;');
  const shock = cards.find((c) => c.id === 'shock');
  assert.match(cardHtml(cardView(shock, { t, rules })), /<div class="gempips"><img class="pip" src="[^"]*R\.svg"/);
});
