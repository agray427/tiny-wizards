import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rules } from './helpers.js';
import { kidify, patternIndex, draftPattern } from '../src/kidify.js';

const index = patternIndex(rules);
const card = (oracle_text, name = 'Test Card') => ({ name, type_line: 'Instant', oracle_text });
const top3 = (text) => kidify(rules, index, card(text)).unmatched[0].suggestions.map((s) => s.id);

test('close wording points to the right rule', () => {
  assert.ok(top3('Target creature gets +2/+2 until end of turn for each Aura attached to it.').includes('pump'));
  assert.ok(top3('Destroy target creature unless its controller pays 3 life.').includes('destroy'));
  assert.ok(top3('Draw a card for each creature you control.').includes('draw'));
});

test('each rule is suggested once', () => {
  const ids = top3('Destroy target creature unless its controller pays 3 life.');
  assert.equal(new Set(ids).size, ids.length);
});

test('lines that look like a new keyword are flagged', () => {
  assert.equal(kidify(rules, index, card('Gift a card')).unmatched[0].kind, 'keyword');
  assert.equal(kidify(rules, index, card('Destroy target creature unless its controller pays 3 life.')).unmatched[0].kind, 'ability');
});

test('suggestions never change between runs', () => {
  const a = JSON.stringify(kidify(rules, index, card('Destroy target creature unless its controller pays 3 life.')));
  const b = JSON.stringify(kidify(rules, index, card('Destroy target creature unless its controller pays 3 life.')));
  assert.equal(a, b);
});

test('a draft pattern turns numbers, mana, colors and known phrases into slots', () => {
  assert.equal(draftPattern('{g}: this creature gets +2/+2 until end of turn unless you pay 2 life.', rules), '{mana:mana}: this creature gets {mod:pt} {dur:duration} unless you pay {n:number} life.');
  assert.equal(draftPattern('~ deals 4 damage to target creature and 2 damage to you.', rules), '~ deals {n:number} damage to {target:target} and {m:number} damage to you.');
  assert.equal(draftPattern('create a 2/2 green wolf creature token.'), 'create a {n:number}/{m:number} {color:color} wolf creature token.');
  assert.equal(draftPattern('target player draws two cards.'), 'target player draws {n:number} {n|card|cards}.');
});

test('matched cards report no suggestions', () => {
  const r = kidify(rules, index, card('Draw two cards.'));
  assert.deepEqual(r.unmatched, []);
  assert.equal(r.abilities[0].effects[0].id, 'draw');
});
