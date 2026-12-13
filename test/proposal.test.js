import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readChange, changeText, applyTranslation, applyCard, proposalTitle } from '../src/proposal.js';
import { languageBase } from '../src/words.js';
import { json, en, book, catalog, decks, snapshot, cards, rules } from './helpers.js';

const base = languageBase(en, cards, rules);
const es = json('text/es.json');
const ctx = (lang) => ({ en, base, lang, catalog, decks, snapshot, book });
const renamed = Object.keys(catalog).find((id) => catalog[id].name?.en);

test('a change is read back from the issue the site opens', () => {
  const change = { kind: 'card', oracle_id: '00000000-0000-0000-0000-000000000000', name: 'Shock', focus: [50, 40], zoom: 1.2 };
  const body = `### Change\n\n\`\`\`json\n${changeText(change)}\n\`\`\`\n\n### Anything else?\n\n_No response_`;
  assert.deepEqual(readChange(body), change);
  assert.deepEqual(readChange(changeText(change)), change);
  assert.throws(() => readChange('### Change\n\n_No response_'), /no change/);
});

test('a new language takes its name and direction from the list, and sentences are stamped with the English they translate', () => {
  const key = 'credit.legal';
  const r = applyTranslation({ kind: 'translation', code: 'fr', name: 'Something else', dir: 'rtl', text: { [key]: '™ & © WotC' } }, ctx(null));
  assert.deepEqual(r.errors, []);
  assert.equal(r.isNew, true);
  assert.equal(r.lang._meta.name, 'Français');
  assert.equal(r.lang._meta.dir, 'ltr');
  assert.equal(r.lang[key], '™ & © WotC');
  assert.equal(r.lang._source[key], base[key]);
});

test('a new language must be one Magic is printed in', () => {
  assert.match(applyTranslation({ kind: 'translation', code: 'xx', text: {} }, ctx(null)).errors[0], /not on the list/);
  assert.match(applyTranslation({ kind: 'translation', code: 'ar', text: {} }, ctx(null)).errors[0], /not on the list/);
  assert.match(applyTranslation({ kind: 'translation', code: 'not a code' }, ctx(null)).errors[0], /not a language code/);
});

test('an existing language keeps its name', () => {
  const r = applyTranslation({ kind: 'translation', code: 'es', name: 'Spanish', text: { 'credit.legal': '™ y © WotC' } }, ctx(es));
  assert.equal(r.lang._meta.name, 'Español');
});

test('sentences must exist in English and keep their blanks', () => {
  const r = applyTranslation({ kind: 'translation', code: 'es', text: { 'no.such.key': 'x', 'credit.illus': 'Ilus.' } }, ctx(es));
  assert.ok(r.errors.some((e) => e.startsWith('no.such.key')));
  assert.ok(r.errors.some((e) => e.startsWith('credit.illus') && e.includes('{artist}')));
});

test('English wording can change, but not lose a blank', () => {
  const ok = applyTranslation({ kind: 'translation', code: 'en', text: { 'credit.illus': 'Art by {artist}' } }, ctx(en));
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.lang['credit.illus'], 'Art by {artist}');
  assert.equal(ok.lang._source, undefined);
  const bad = applyTranslation({ kind: 'translation', code: 'en', text: { 'credit.illus': 'Art' } }, ctx(en));
  assert.ok(bad.errors.some((e) => e.includes('{artist}')));
});

test('card and deck names go into data/cards.json and data/decks.json', () => {
  const deck = decks.decks[0].id;
  const oracle = catalog[renamed].oracle_id;
  const never = { ...snapshot, oracle: { ...snapshot.oracle, [oracle]: { ...snapshot.oracle[oracle], printed_names: { es: null } } } };
  const r = applyTranslation({ kind: 'translation', code: 'es', names: { [renamed]: 'Nombre nuevo' }, decks: { [deck]: { name: 'Mazo' } } }, { ...ctx(es), snapshot: never });
  assert.deepEqual(r.errors, []);
  assert.equal(r.catalog[renamed].name.es, 'Nombre nuevo');
  assert.equal(r.decks.decks[0].name.es, 'Mazo');
  assert.notEqual(catalog[renamed].name.es, 'Nombre nuevo');
});

test('a Magic name can be given only where Magic never printed the card, and kid names always can', () => {
  const oracle = catalog[renamed].oracle_id;
  const withName = (name) => ({ ...snapshot, oracle: { ...snapshot.oracle, [oracle]: { ...snapshot.oracle[oracle], printed_names: { es: name } } } });
  const printed = applyTranslation({ kind: 'translation', code: 'es', names: { [renamed]: 'Nombre nuevo' }, magic_names: { [renamed]: 'Otro' } }, { ...ctx(es), snapshot: withName('Nombre de Magic') });
  assert.match(printed.errors.join(' '), /That name is used/);
  const kidOnly = applyTranslation({ kind: 'translation', code: 'es', names: { [renamed]: 'Nombre nuevo' } }, { ...ctx(es), snapshot: withName('Nombre de Magic') });
  assert.deepEqual(kidOnly.errors, []);
  assert.equal(kidOnly.catalog[renamed].name.es, 'Nombre nuevo');
  const never = applyTranslation({ kind: 'translation', code: 'es', magic_names: { [renamed]: 'Nombre que tendría' } }, { ...ctx(es), snapshot: withName(null) });
  assert.deepEqual(never.errors, []);
  assert.deepEqual(never.catalog[renamed].magic_name, { es: 'Nombre que tendría' });
});

test('a kid name that is the Magic name is left out', () => {
  const id = Object.keys(catalog).find((k) => catalog[k].name?.en && snapshot.oracle[catalog[k].oracle_id].printed_names?.es);
  const magic = snapshot.oracle[catalog[id].oracle_id].printed_names.es;
  const r = applyTranslation({ kind: 'translation', code: 'es', names: { [id]: magic } }, ctx(es));
  assert.equal(r.catalog[id].name.es, undefined);
});

test('a new card must come from the pool and not be in the game yet', () => {
  const pool = [{ name: 'Some Card', oracle_id: '11111111-2222-3333-4444-555555555555' }, { name: snapshot.oracle[catalog[renamed].oracle_id].name, oracle_id: catalog[renamed].oracle_id }];
  const ok = applyCard({ kind: 'card', oracle_id: pool[0].oracle_id, kid_name: 'Kid Card', lines: [{ line: 'Do a thing.', kid: 'Do it!' }] }, { catalog, pool });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.id, 'some_card');
  assert.equal(ok.kidName, 'Kid Card');
  assert.match(applyCard({ kind: 'card', oracle_id: '99999999-2222-3333-4444-555555555555' }, { catalog, pool }).errors[0], /not in the Tiny Wizards card pool/);
  assert.match(applyCard({ kind: 'card', oracle_id: pool[1].oracle_id }, { catalog, pool }).errors[0], /already in the game/);
});

test('each proposal gets a plain title', () => {
  assert.equal(proposalTitle({ kind: 'translation', code: 'es' }, { languages: [{ code: 'es', name: 'Español' }] }), 'Español translation');
  assert.equal(proposalTitle({ kind: 'card', name: 'Llanowar Elves' }), 'New card: Llanowar Elves');
});

test('a native speaker can mark a language as checked, and set the order of creature types', () => {
  const r = applyTranslation({ kind: 'translation', code: 'es', reviewed: true, subtype_order: 'first-last' }, { ...ctx(es), author: '@someone' });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.lang._meta.review, { status: 'reviewed', by: '@someone' });
  assert.equal(r.lang._meta.subtype_order, undefined);
});
