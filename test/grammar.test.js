import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileBook, compilePattern, analyzeLine, keywordLine, matchLine, ambiguities } from '../src/phrasebook.js';

const book = {
  ability_words: ['landfall'],
  keywords: [
    { id: 'flying', patterns: ['flying'] },
    { id: 'ward', patterns: ['ward {mana:mana}'] },
    { id: 'cant_block', sentence: true, patterns: ["this creature can't block"] },
  ],
  types: {
    object: [
      { id: 'creature', patterns: ['creature', { text: 'creatures', plural: true }] },
      { id: 'artifact', patterns: ['artifact', { text: 'artifacts', plural: true }] },
      { id: 'land', patterns: ['land', { text: 'lands', plural: true }] },
    ],
    adjective: [{ id: 'color', patterns: ['{color:color}'] }, { id: 'tapped', patterns: ['tapped'] }],
    filter: [{ id: 'you_control', patterns: ['you control'] }],
    phrase: [{ id: 'phrase', patterns: ['{pre:adjective*} {what:object+} {post:filter*}'] }],
    target: [{ id: 'target', patterns: ['target {thing:phrase}'] }, { id: 'up_to', patterns: ['up to {n:number} target {thing:phrase}'] }],
    who: [{ id: 'target', patterns: ['{who:target}'] }, { id: 'you', plural: true, patterns: ['you'] }],
    duration: [{ id: 'until_end_of_turn', patterns: ['until end of turn'] }],
  },
  triggers: [{ id: 'enters', patterns: ['when this creature enters'] }],
  costs: [{ id: 'mana', patterns: ['{mana:mana}'] }, { id: 'tap', patterns: ['{t}'] }],
  frames: [{ id: 'may', patterns: ['you may {text:effect}'] }],
  abilities: [
    { id: 'destroy', patterns: ['destroy {who:who}.'] },
    { id: 'destroy_own', patterns: ['destroy target creature you control.'] },
    { id: 'pump', patterns: ['{who:who} {who|gets|get} {mod:pt} {dur:duration?}.'] },
    { id: 'draw', patterns: ['draw {n:number} {n|card|cards}.'] },
    { id: 'gain_life', patterns: ['{who:who} {who|gains|gain} {n:number} life.', { text: 'gain {n:number} life.', params: { who: 'you' } }] },
    { id: 'bounce', patterns: ["return {who:who} to {who|its owner's hand|their owners' hands}."] },
    { id: 'tokens', patterns: ['create {n:number} {power:number}/{toughness:number} {color:color} {token:subtype} creature {n|token|tokens}.'] },
    { id: 'fire_breath', patterns: ['{mana:mana}: this creature gets +{n:number}/+0 until end of turn.'] },
  ],
};
const words = { card_types: ['Creature', 'Artifact', 'Land'], subtypes: ['Goblin', 'Elf', 'Soldier', 'Time Lord'] };
const rules = compileBook(book, words);
const read = (line) => analyzeLine(rules, line);
const effect = (line) => read(line).effects[0];
const ids = (v) => v.list.map((x) => x.id);
const what = (line) => effect(line).params.who.params.who.params.thing.params;

test('blanks read numbers, mana, power/toughness and colours', () => {
  assert.equal(effect('draw two cards.').params.n, 2);
  assert.equal(effect('draw a card.').params.n, 1);
  assert.equal(effect('draw x cards.').params.n, 'X');
  const pump = effect('target creature gets +2/-1 until end of turn.');
  assert.deepEqual([pump.params.mod, pump.params.dur.id], ['+2/-1', 'until_end_of_turn']);
  assert.equal(keywordLine(rules, 'ward {2}{u}')[0].params.mana, '2U');
  const t = effect('create two 1/1 red goblin creature tokens.').params;
  assert.deepEqual([t.n, t.power, t.toughness, t.color.id, t.token.id], [2, 1, 1, 'r', 'goblin']);
});

test('a list blank reads one or more, joined the Magic way', () => {
  const three = what('destroy target artifact, creature, or land.').what;
  assert.deepEqual([ids(three), three.join], [['artifact', 'creature', 'land'], 'or']);
  assert.equal(what('destroy target artifact and/or creature.').what.join, 'and/or');
  assert.equal(what('destroy target artifact.').what.id, 'artifact');
});

test('optional and repeated blanks can be left out', () => {
  assert.deepEqual(effect('target creature gets +1/+1.').params.dur.list, []);
  const p = what('destroy target tapped red artifact.');
  assert.deepEqual([ids(p.pre), p.pre.list[1].params.color.id, p.post.list], [['tapped', 'color'], 'r', []]);
});

test('a plural word must agree with its number or its phrase', () => {
  assert.equal(read('draw two card.').unmatched, 'draw two card.');
  assert.equal(effect("return up to two target creatures to their owners' hands.").id, 'bounce');
  assert.equal(read("return up to two target creatures to its owner's hand.").unmatched !== undefined, true);
  assert.equal(effect("return target creature to its owner's hand.").id, 'bounce');
  assert.equal(effect('you gain 3 life.').id, 'gain_life');
  assert.equal(read('you gains 3 life.').unmatched, 'you gains 3 life.');
});

test('a pattern can set values the text leaves out', () => {
  assert.equal(effect('gain 2 life.').params.who, 'you');
});

test("card types and subtypes are any of Scryfall's words, singular or plural", () => {
  const parse = (type, text) => { const v = rules.grammar.parse(type, text); return v && [v.id, v.word, Boolean(v.plural)]; };
  assert.deepEqual(parse('subtype', 'elves'), ['elf', 'Elf', true]);
  assert.deepEqual(parse('subtype', 'time lord'), ['time_lord', 'Time Lord', false]);
  assert.deepEqual(parse('card_type', 'creatures'), ['creature', 'Creature', true]);
  assert.equal(parse('subtype', 'dragon'), null);
  assert.ok(read('create a 1/1 red dragon creature token.').unmatched);
});

test('the rule with the most fixed words wins, and a tie is reported', () => {
  assert.equal(effect('destroy target creature you control.').id, 'destroy_own');
  assert.equal(effect('destroy target artifact you control.').id, 'destroy');
  assert.deepEqual(ambiguities(rules, ['destroy target creature you control.']), []);
  const tied = compileBook({ ...book, abilities: [{ id: 'a', patterns: ['tap {who:who}.'] }, { id: 'b', patterns: ['tap {x:target}.'] }] });
  assert.deepEqual(ambiguities(tied, ['tap target creature.']), [{ line: 'tap target creature.', ids: ['a', 'b'] }]);
  assert.equal(matchLine(tied, 'tap target creature.').length, 2);
});

test('a line is read as an ability word, trigger or cost, then frames and sentences', () => {
  const enters = read('when this creature enters, you may draw a card.');
  assert.deepEqual([enters.trigger.id, enters.effects[0].frame, enters.effects[0].inner.id], ['enters', 'may', 'draw']);
  assert.deepEqual(read('{1}{u}, {t}: draw a card.').costs.map((c) => c.id), ['mana', 'tap']);
  const breath = read('{r}: this creature gets +1/+0 until end of turn.');
  assert.deepEqual([breath.costs, breath.effects[0].id], [null, 'fire_breath']);
  assert.equal(read('landfall - draw a card.').abilityWord, 'landfall');
  assert.equal(read('• draw a card.').mode, true);
  assert.deepEqual(read('draw a card. destroy target creature.').effects.map((e) => e.id), ['draw', 'destroy']);
  assert.equal(read('draw a card. fly away.').unmatched, 'fly away.');
});

test('a keyword line is only keywords', () => {
  assert.deepEqual(keywordLine(rules, 'flying, ward {1}').map((k) => k.id), ['flying', 'ward']);
  assert.deepEqual(keywordLine(rules, "this creature can't block").map((k) => k.id), ['cant_block']);
  assert.equal(keywordLine(rules, 'flying, swimming'), null);
});

test('mistakes in a pattern are refused', () => {
  assert.throws(() => compilePattern('draw {n|card|cards}.'), /needs a \{n:number\} slot/);
  assert.throws(() => compilePattern('draw {n} cards.'), /\{n\} needs a type/);
  assert.throws(() => compilePattern('draw {n:amount} cards.'), /Unknown slot type "amount"/);
  assert.throws(() => compileBook({ types: { loop: [{ id: 'x', patterns: ['big {y:loop}'] }] } }), /refers to itself/);
});
