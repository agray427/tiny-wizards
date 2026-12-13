import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keywordCheck } from '../src/pool.js';
import { json } from './helpers.js';

const ABILITIES = ['Flying', 'First strike', 'Protection', 'Shroud', 'Swampwalk', 'Storm'];
const off = keywordCheck(['Flying', 'First strike', 'Landfall'], ABILITIES);
const card = (name, oracle_text, keywords = []) => ({ name, oracle_text, keywords });

test('keywords on the list are fine, in any letter case', () => {
  assert.deepEqual(off(card('Bird', 'Flying\nFirst strike', ['Flying', 'First strike'])), []);
  assert.deepEqual(keywordCheck(['flying'], ABILITIES)(card('Bird', 'Flying', ['Flying'])), []);
  assert.deepEqual(off(card('Jump', 'Target creature gains flying until end of turn.')), []);
});

test("Scryfall's keywords, including keyword actions, are checked", () => {
  assert.deepEqual(off(card('Thought Scour', 'Target player mills two cards.\nDraw a card.', ['Mill'])), ['Mill']);
});

test('a keyword the text gives or mentions is checked', () => {
  assert.deepEqual(off(card('Blessing', 'Target creature gains protection from the color of your choice until end of turn.')), ['Protection']);
  assert.deepEqual(off(card('Cloak', 'Enchant creature\nEnchanted creature has shroud.', ['Enchant'])), ['Enchant', 'Shroud']);
  assert.deepEqual(off(card('Lord', 'Other Zombies have swampwalk.')), ['Swampwalk']);
});

test("a card's own name is not a keyword, and reminder text is ignored", () => {
  assert.deepEqual(off(card('Storm Crow', 'Storm Crow deals 1 damage to any target.')), []);
  assert.deepEqual(off(card('Bird', 'Flying (This creature can\'t be blocked except by creatures with flying, shroud or storm.)', ['Flying'])), []);
});

test('a label in front of a dash must be on the list', () => {
  assert.deepEqual(off(card('Baloth', 'Landfall — Whenever a land you control enters, this creature gets +2/+2 until end of turn.', ['Landfall'])), []);
  assert.deepEqual(off(card('Black Dragon', 'Flying\nAcid Breath — When this creature enters, each opponent loses 3 life.', ['Flying'])), ['Acid Breath']);
  assert.deepEqual(off(card('Charm', 'Choose one —\n• Draw a card.\n• Gain 3 life.')), []);
});

test('data/pool.json lists each keyword once', () => {
  const { keywords } = json('data/pool.json');
  assert.equal(new Set(keywords.map((k) => k.toLowerCase())).size, keywords.length);
});
