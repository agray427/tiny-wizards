import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { cards, book, rules, en, json } from './helpers.js';
import { analyze, analyzeLine, canonicalLines, canonicalLine, matchLine, ambiguities, splitTrigger, usage } from '../src/phrasebook.js';
import { translator, abilityText } from '../src/reword.js';
import { argsByKey } from '../src/params.js';

const SAMPLE = { number: '2', mana: '{r}', color: 'white', card_type: 'creature', subtype: 'soldier', word: 'oil', pt: '+1/+1', effect: 'draw a card.' };
const SLOT = /\{(?:(\w+):(\w+)([+*?]?)|(\w+)\|([^|{}]+)\|([^|{}]+))\}/g;

function example(text, depth = 0) {
  const types = {};
  for (const m of text.matchAll(SLOT)) if (m[1]) types[m[1]] = m[2];
  return text.replace(SLOT, (_, key, type, mode, agree, one, many) => {
    if (agree) return types[agree] === 'number' ? many : one;
    if (mode === '*' || mode === '?') return '';
    if (SAMPLE[type]) return SAMPLE[type];
    const rule = book.types[type]?.[0] ?? (type === 'keyword' ? { patterns: ['flying'] } : type === 'cost' ? book.costs[0] : null);
    const p = rule.patterns[0];
    return depth > 6 ? '' : example(typeof p === 'string' ? p : p.text, depth + 1);
  }).replace(/ {2,}/g, ' ').replace(/ ([.,])/g, '$1').trim();
}
const text = (p) => (typeof p === 'string' ? p : p.text);
const kid = (line, name = 'Test Card') => abilityText(analyzeLine(rules, canonicalLine(line, name)), translator(null, en), { html: false, absent: rules.absent });

test('every card in the decks is fully reworded', () => {
  for (const card of cards) assert.deepEqual(analyze(rules, card).unmatched, [], card.name);
});

test('no line matches two rules equally well', () => {
  const lines = cards.flatMap((c) => canonicalLines(c).map((l) => splitTrigger(rules, l).body));
  const examples = book.abilities.flatMap((a) => a.patterns.map((p) => example(text(p))));
  assert.deepEqual(ambiguities(rules, [...lines, ...examples]), []);
});

test('every pattern matches its own example and lands on its own rule', () => {
  for (const a of book.abilities) {
    for (const p of a.patterns) {
      const hits = matchLine(rules, example(text(p)));
      assert.ok(hits.length, `${a.id}: ${text(p)} -> ${example(text(p))}`);
      assert.equal(hits[0].entry.id, a.id, example(text(p)));
    }
  }
});

test('every rule and type has English wording, and every icon has a file', () => {
  for (const key of Object.keys(argsByKey(book))) if (!key.startsWith('credit.')) assert.ok(typeof en[key] === 'string', key);
  const icons = [...book.abilities, ...book.keywords, book.lands, ...Object.values(book.types).flat()].map((r) => r.icon).filter(Boolean);
  for (const icon of new Set(icons)) assert.ok(existsSync(new URL(`../src/icons/${icon}.svg`, import.meta.url)), icon);
});

test('every icon is credited in src/icons/credit.md', () => {
  const credits = readFileSync(new URL('../src/icons/credit.md', import.meta.url), 'utf8');
  for (const f of readdirSync(new URL('../src/icons/', import.meta.url)).filter((x) => x.endsWith('.svg'))) assert.ok(credits.includes(`\`${f}\``), f);
});

test('canonical form is stable', () => {
  assert.equal(canonicalLine('When this creature enters, draw a card.', 'X'), 'when this creature enters, draw a card.');
  assert.equal(canonicalLine('Shock deals 2 damage to any target.', 'Shock'), '~ deals 2 damage to any target.');
  assert.equal(canonicalLine('Flying (This creature can’t be blocked.)', 'X'), 'flying');
  assert.equal(canonicalLine('Garruk’s Companion can’t block.', "Garruk's Companion"), "~ can't block.");
  assert.equal(canonicalLine('{X}: Draw two cards.', 'X'), '{x}: draw two cards.');
});

test('a card naming itself, "this creature" and "it" stay different', () => {
  assert.equal(canonicalLine('Relentless Rats gets +1/+1 for each other creature on the battlefield named Relentless Rats.', 'Relentless Rats'), '~ gets +1/+1 for each other creature on the battlefield named ~.');
  const src = (line) => analyzeLine(rules, canonicalLine(line, 'Test Card')).effects[0].params.src;
  assert.equal(src('This creature deals 2 damage to any target.').params.who.id, 'this');
  assert.equal(src('Test Card deals 2 damage to any target.').params.who.id, 'name');
  assert.equal(src('It deals 2 damage to any target.').id, 'it');
  const rats = analyze(rules, { name: 'Test Card', type_line: 'Creature', oracle_text: "Flying\nThis creature can't block." });
  assert.deepEqual(rats.keywords.map((k) => k.id), ['flying', 'cant_block']);
  assert.deepEqual(rats.abilities, []);
});

test('targets are one system: any target, one type, or a list of types', () => {
  assert.equal(kid('Shock deals 2 damage to any target.', 'Shock'), 'Zap any target for 2.');
  assert.equal(kid('Shock deals 2 damage to target creature.', 'Shock'), 'Zap a creature for 2.');
  assert.equal(kid('Shock deals 2 damage to target planeswalker.', 'Shock'), 'Zap a planeswalker for 2.');
  assert.equal(kid('When this creature enters, it deals 2 damage to target player or planeswalker.'), 'Enters: zap a player for 2.');
  assert.equal(kid('Destroy target creature or planeswalker.'), 'Destroy a creature.');
  assert.equal(abilityText(analyzeLine(rules, 'destroy target creature or planeswalker.'), translator(null, en), { html: false }), 'Destroy a creature or planeswalker.');
  const read = analyzeLine(rules, 'destroy target creature or planeswalker.').effects[0].params.who.params.who.params.thing.params.what;
  assert.deepEqual(read.list.map((x) => x.params.kind.id), ['creature', 'planeswalker']);
  assert.equal(abilityText(analyzeLine(rules, 'destroy target creature, player, or planeswalker.'), translator(null, en), { html: false }), 'Destroy a creature, player, or planeswalker.');
  assert.equal(kid('Tap up to two target creatures.'), 'Turn up to 2 creatures sideways.');
  assert.equal(kid('Target opponent loses 3 life and you gain 3 life.'), 'An opponent loses 3 life and you get 3.');
});

test('one rule covers every way Magic words the same thing', () => {
  assert.equal(kid('Target creature you control deals damage equal to its power to target creature you don\'t control.'), 'A creature you control bites a creature you don\'t control. The bite does damage equal to its power.');
  assert.equal(kid('This creature deals damage equal to its power to any target.'), 'This creature bites any target. The bite does damage equal to its power.');
  assert.equal(kid('When this creature enters, you may draw a card.'), 'Enters: you may draw 1 card.');
  assert.equal(kid('Return target creature to its owner\'s hand.'), 'Send a creature back to its owner\'s hand.');
  assert.equal(kid('Return up to two target creatures to their owners\' hands.'), 'Send up to 2 creatures back to their owners\' hands.');
});

test('players and any target get an icon in HTML', () => {
  const t = translator(null, en);
  const html = (line) => abilityText(analyzeLine(rules, canonicalLine(line, 'Shock')), t, { icons: rules.typeIcons, absent: rules.absent });
  assert.equal(html('Shock deals 2 damage to any target.'), 'Zap <i class="ii" data-icon="any_target"></i>any target for 2.');
  assert.equal(html('Target opponent loses 2 life and you gain 2 life.'), 'An <i class="ii" data-icon="player"></i>opponent loses 2 life and you get 2.');
  assert.equal(html('Shock deals 2 damage to target player or planeswalker.'), 'Zap a <i class="ii" data-icon="player"></i>player for 2.');
  assert.equal(abilityText(analyzeLine(rules, 'target opponent loses 2 life and you gain 2 life.'), t, { html: false }), 'An opponent loses 2 life and you get 2.');
});

test('the card itself gets the self icon wherever it is named', () => {
  const t = translator(null, en);
  const line = '{r}: this creature gets +1/+0 until end of turn.';
  assert.equal(abilityText(analyzeLine(rules, line), t, { icons: rules.typeIcons }), 'Pay <img class="sym" src="https://svgs.scryfall.io/card-symbols/R.svg" alt="{R}" title="one red mana">: <i class="ii" data-icon="self"></i>this creature gets +1 power this turn. Repeat!');
  assert.equal(abilityText(analyzeLine(rules, line), t, { html: false }), 'Pay {R}: this creature gets +1 power this turn. Repeat!');
});

test('type words get an icon in HTML and none in plain text', () => {
  const html = abilityText(analyzeLine(rules, 'destroy target creature.'), translator(null, en), { icons: rules.typeIcons });
  assert.match(html, /^Destroy a <i class="ii" data-icon="creature"><\/i>creature\.$/);
  const bite = abilityText(analyzeLine(rules, "target creature you control deals damage equal to its power to target creature you don't control."), translator(null, en), { icons: rules.typeIcons });
  assert.equal((bite.match(/class="ii"/g) || []).length, 2);
});

test('numbers, mana and tokens are read from the text', () => {
  const read = (line) => analyzeLine(rules, canonicalLine(line, 'X')).effects[0];
  assert.equal(read('Draw two cards.').params.n, 2);
  assert.equal(read('Draw a card.').params.n, 1);
  const fire = read('{G}: This creature gets +3/+0 until end of turn.');
  assert.deepEqual([fire.id, fire.params.mana, fire.params.n], ['fire_breath', 'G', 3]);
  const tokens = read('Create three 2/2 green Soldier creature tokens.');
  assert.deepEqual([tokens.params.n, tokens.params.power, tokens.params.toughness, tokens.params.color.id, tokens.params.token.id], [3, 2, 2, 'g', 'soldier']);
  assert.equal(analyzeLine(rules, canonicalLine('When this creature enters, it deals 1 damage to any target.', 'X')).trigger.id, 'enters');
});

test('a plural word must agree with its number', () => {
  const read = (text) => analyze(rules, { name: 'X', type_line: 'Instant', oracle_text: text });
  assert.equal(read('Draw a card.').abilities[0].effects[0].params.n, 1);
  assert.equal(read('Draw three cards.').abilities[0].effects[0].params.n, 3);
  assert.equal(read('Draw two card.').abilities.length, 0);
});

test('every rule and every word in the phrasebook is used by a card in the game', () => {
  assert.deepEqual(usage(rules, cards).unused, []);
});

test('rules/coverage.json matches the phrasebook', () => {
  assert.equal(json('rules/coverage.json').phrasebook, rules.fingerprint, 'Run: npm run corpus');
});
