import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, json, en, book, catalog, decks, cardId, cards, rules, snapshot } from './helpers.js';
import { catalogCard } from '../src/catalog.js';
import { languageBase } from '../src/words.js';
import { checkLanguage, checkAssets, assetKeys, suggestTranslations, stamp, newLanguage } from '../src/lang.js';
import { argumentsOf } from '../src/message.js';
import { allowedArgs, ruleArgs } from '../src/params.js';
import { translator, abilityText } from '../src/reword.js';
import { cardView } from '../src/card.js';
import { orderLike } from '../src/lang.js';

const base = languageBase(en, cards, rules);

test('every language file is valid', () => {
  for (const f of readdirSync(join(ROOT, 'text')).filter((f) => /^[a-z]{2,3}(-[A-Za-z0-9]+)?\.json$/.test(f))) {
    const lang = json(`text/${f}`);
    const code = f.replace('.json', '');
    assert.equal(lang._meta.code, code, f);
    const r = checkLanguage(code, lang, code === 'en' ? en : base, { book });
    assert.deepEqual(r.errors, [], f);
    assert.deepEqual(r.extra, [], f);
  }
});

test('missing and unknown arguments are caught', () => {
  const lang = { ...newLanguage('es', 'Español'), 'ability.zap': 'Haz daño.', 'ability.gain_life': 'Ganas {x} vidas.' };
  const r = checkLanguage('es', lang, en);
  assert.ok(r.errors.some((e) => e.key === 'ability.zap' && /needs \{n\}/.test(e.message)));
  assert.ok(r.errors.some((e) => e.key === 'ability.gain_life' && /\{x\}/.test(e.message)));
});

test('plural forms a language needs are checked', () => {
  const lang = { ...newLanguage('pl', 'Polski'), 'ability.draw': 'Dobierz {n} {n, plural, one {kartę} other {karty}}.' };
  const r = checkLanguage('pl', lang, en);
  assert.ok(r.warnings.some((w) => w.key === 'ability.draw' && /few/.test(w.message)));
});

test('a changed English sentence marks its translation stale and offers the old one', () => {
  const oldEn = { ...en, 'ability.gain_life': 'You gain {n} life.' };
  let es = stamp({ ...newLanguage('es', 'Español'), 'ability.gain_life': 'Ganas {n} vidas.', 'ability.zap': 'Haz {n} de daño a una criatura o jugador.' }, oldEn);
  const newEn = { ...oldEn, 'ability.gain_life': 'You get {n} life.' };
  const r = checkLanguage('es', es, newEn);
  assert.deepEqual(r.stale.map((s) => s.key), ['ability.gain_life']);
  const s = suggestTranslations('ability.gain_life', es, newEn);
  assert.equal(s[0].reason, 'previous');
  assert.equal(s[0].text, 'Ganas {n} vidas.');
  assert.ok(s[0].score > 0.5);
});

test('a new English sentence borrows from similar translated ones', () => {
  const en2 = { ...en, 'ability.zapCreature': 'Zap a creature for {n}.' };
  const es = stamp({ ...newLanguage('es', 'Español'), 'ability.zap': 'Haz {n} de daño a una criatura o jugador.', 'ability.draw': 'Roba cartas.' }, en2);
  const s = suggestTranslations('ability.zapCreature', es, en2);
  assert.equal(s[0].from, 'ability.zap');
});

test('English only uses blanks its rule provides', () => {
  for (const key of Object.keys(en).filter((k) => /^(ability|trigger|subtype|credit)\./.test(k))) {
    const allowed = new Set(allowedArgs(key, book));
    for (const a of argumentsOf(en[key]).keys()) assert.ok(allowed.has(a), `${key} uses {${a}}`);
  }
});

test('each rule lists its blanks, raw values included', () => {
  const tokens = book.abilities.find((a) => a.id === 'tokens');
  assert.deepEqual(ruleArgs(tokens), ['color', 'color_gender', 'color_id', 'color_plural', 'n', 'power', 'token', 'token_gender', 'token_id', 'token_plural', 'toughness']);
  assert.deepEqual(ruleArgs(book.lands), ['color', 'color_gender', 'color_id', 'color_plural', 'mana', 'n']);
});

test('a translation may use blanks English skips, but not made-up ones', () => {
  const lang = {
    ...newLanguage('fr', 'Français'),
    'ability.tokens': 'Crée {n, plural, one {{token_gender, select, f {une} other {un}}} other {{n}}} {token} {power}/{toughness} {color}.',
    'ability.gain_life': 'Tu gagnes {n} {color} vies.',
  };
  const r = checkLanguage('fr', lang, en, { book });
  assert.ok(!r.errors.some((e) => e.key === 'ability.tokens'));
  assert.ok(r.errors.some((e) => e.key === 'ability.gain_life' && /\{color\} is not available here \(use \{n\}, \{who\}, \{who_gender\}, \{who_id\}, \{who_plural\}\)/.test(e.message)));
});

test('raw values reach the sentence', () => {
  const fr = {
    _meta: { code: 'fr' },
    'ability.tokens': 'Crée {n, plural, =1 {{token_gender, select, f {une} other {un}}} other {#}} {token} {power}/{toughness} ({color_id}).',
    'subtype.soldier': '{n, plural, one {Soldat} other {Soldats}}',
    'subtype.soldier.gender': 'm',
  };
  const t = translator(fr, en);
  const ab = { id: 'tokens', params: { n: 1, power: 1, toughness: 1, color: { type: 'color', id: 'w' }, token: { type: 'subtype', id: 'soldier' } } };
  assert.equal(abilityText(ab, t, { html: false }), 'Crée un Soldat 1/1 (w).');
  assert.equal(abilityText({ ...ab, params: { ...ab.params, n: 2 } }, t, { html: false }), 'Crée 2 Soldats 1/1 (w).');
  assert.equal(abilityText({ ...ab, params: { ...ab.params, n: 0 } }, t, { html: false }), 'Crée 0 Soldat 1/1 (w).');
});

test('the helper card explains every icon a card can show', async () => {
  const { referenceKeys } = await import('../src/reference.js');
  for (const key of referenceKeys(book)) assert.ok(en[key], key);
});

test('land mana leaves out a count of one', () => {
  const t = translator(null, en);
  const red = { type: 'color', id: 'r' };
  assert.equal(abilityText({ id: 'land_mana', params: { n: 1, mana: 'R', color: red } }, t, { html: false }), 'Tap for red mana.');
  assert.equal(abilityText({ id: 'land_mana', params: { n: 2, mana: 'R', color: red } }, t, { html: false }), 'Tap for 2 red mana.');
});

test('every deck and card has English names', () => {
  const r = checkAssets('en', { decks, cards: catalog });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.missing, []);
});

test('deck ids, card ids and decks line up', () => {
  const snake = /^[a-z0-9]+(_[a-z0-9]+)*$/;
  const ids = new Set();
  for (const d of decks.decks) {
    assert.match(d.id, /^[wubrg]+\d+$/, d.id);
    assert.equal(d.id.replace(/\d+$/, ''), d.colors.join(''), d.id);
    assert.ok(!ids.has(d.id), `${d.id} is used twice`);
    ids.add(d.id);
    for (const e of [...d.cards, ...(d.tokens || [])]) assert.ok(catalog[e.id], `${d.id} uses ${e.id}, which is not in data/cards.json`);
  }
  for (const id of Object.keys(catalog)) assert.match(id, snake, id);
});

test('localized names fall back to English', () => {
  const t = translator({ _meta: { code: 'pt-BR' } }, en);
  assert.equal(t.pick({ en: 'White Deck', pt: 'Baralho Branco' }), 'Baralho Branco');
  assert.equal(t.pick({ en: 'White Deck' }), 'White Deck');
  const r = checkAssets('pt', { decks, cards: catalog });
  assert.equal(r.done, 0);
  assert.ok(r.missing.includes('decks.w1.name'));
  assert.ok(r.missing.includes(`cards.${cardId('Elite Vanguard')}.name`));
});

test('every key is snake_case', () => {
  const snake = /^[a-z0-9]+(_[a-z0-9]+)*$/;
  for (const key of Object.keys(en).filter((k) => !k.startsWith('_'))) {
    for (const part of key.split('.')) assert.match(part, snake, key);
  }
  for (const r of [...book.keywords, ...book.abilities, book.lands, ...book.triggers]) {
    assert.match(r.id, snake, r.id);
    if (r.icon) assert.match(r.icon, snake, r.icon);
  }
});

test('a translation lists every type word the cards show', () => {
  assert.equal(base['type.creature'], '{n, plural, one {creature} other {creatures}}');
  assert.equal(base['subtype.soldier'], '{n, plural, one {Soldier} other {Soldiers}}');
  assert.equal(base['subtype.elemental'], en['subtype.elemental'], 'an English rename is what gets translated');
  assert.ok(!('type.planeswalker' in base), 'a type the game leaves out is never shown');
  assert.ok(!('subtype.forest' in base), 'a land shows no subtypes');
  const es = json('text/es.json');
  const { 'type.creature': _, ...without } = es;
  assert.ok(checkLanguage('es', without, base).missing.includes('type.creature'));
});

test('Spanish agrees in number, gender and word order', () => {
  const t = translator(json('text/es.json'), en);
  const view = (id) => cardView(cards.find((c) => c.id === id), { t, rules });
  const text = (id) => view(id).abilities.map((a) => a.text).join(' ');
  assert.equal(text('attended_knight'), 'Al entrar: crea 1 Soldado (1/1).');
  assert.equal(text('raise_the_alarm'), 'Crea 2 Soldados (1/1).');
  assert.equal(text('murder'), 'Destruye una criatura.');
  assert.equal(text('viashino_pyromancer'), 'Al entrar: haz 2 de daño a un jugador.');
  assert.match(text('furnace_whelp'), /: esta criatura gana \+1 de fuerza/);
  assert.match(text('rabid_bite'), /^Una criatura que controlas muerde a una criatura que no controlas\./);
  assert.equal(view('forest').typeText, 'Tierra básica');
  assert.equal(view('attended_knight').typeText, 'Criatura · Caballero humano');
  assert.deepEqual([view('soldier').title, view('soldier').subtitle, view('soldier').typeText], ['Soldado', null, 'Ficha · Criatura · Soldado']);
});

test('a card\'s Magic name is the one Magic printed in the language', () => {
  const es = translator(json('text/es.json'), en), english = translator(null, en);
  const names = (card, t) => { const m = cardView(card, { t, rules }); return [m.title, m.subtitle]; };
  const card = (id) => cards.find((c) => c.id === id);
  assert.deepEqual(names(card('murder'), es), ['¡Destruye!', 'Asesinato'], 'a kid name, with the Spanish Magic name under it');
  assert.deepEqual(names(card('shock'), es), ['Choque', null], 'no kid name: the Spanish Magic name alone');
  assert.deepEqual(names(card('shock'), english), ['Shock', null]);
  assert.deepEqual(names(card('murder'), english), ['Destroy!', 'Murder']);
  assert.deepEqual(names({ ...card('murder'), displayName: { en: 'Destroy!' } }, es), ['Asesinato', null]);
  assert.deepEqual(names({ ...card('murder'), printedNames: {} }, es), ['¡Destruye!', 'Murder']);
});

test('a word\'s gender is kept next to the word', () => {
  const lang = { _meta: {}, 'type.creature.gender': 'f', 'ability.draw': 'Roba.', 'type.creature': 'criatura' };
  assert.deepEqual(Object.keys(orderLike(lang, { 'type.creature': '', 'ability.draw': '' })), ['_meta', 'type.creature', 'type.creature.gender', 'ability.draw']);
});

test('a card needs a Magic name in a language only when Magic never printed it there', () => {
  const id = Object.keys(catalog).find((k) => catalog[k].name?.en);
  const oracle = catalog[id].oracle_id;
  const snap = (name) => ({ oracle: { [oracle]: { name: 'Magic Name', type_line: 'Creature', printed_names: { fr: name } } } });
  const assets = (name, cards = catalog) => ({ decks, cards, snapshot: snap(name) });
  assert.ok(!assetKeys(assets('Nom officiel'), 'fr').includes(`cards.${id}.magic_name`));
  assert.ok(assetKeys(assets(null), 'fr').includes(`cards.${id}.magic_name`));
  assert.ok(checkAssets('fr', assets(null)).missing.includes(`cards.${id}.magic_name`));
  const named = { ...catalog, [id]: { ...catalog[id], magic_name: { fr: 'Nom donné' } } };
  assert.ok(!checkAssets('fr', assets(null, named)).missing.includes(`cards.${id}.magic_name`));
  assert.ok(checkAssets('fr', assets('Nom officiel')).missing.includes(`cards.${id}.name`), 'the kid name still needs translating');
});

test('a missing kid name shows the official name, and without one the English kid name, then the English name', () => {
  const ko = translator({ _meta: { code: 'ko' } }, en);
  const names = (card) => { const m = cardView(card, { t: ko, rules }); return [m.title, m.subtitle]; };
  const angel = cards.find((c) => c.id === 'angel_of_mercy');
  const shock = cards.find((c) => c.id === 'shock');
  assert.deepEqual(names({ ...angel, printedNames: { ko: '자비의 천사' } }), ['자비의 천사', null]);
  assert.deepEqual(names({ ...angel, printedNames: {} }), ['Kind Angel', 'Angel of Mercy']);
  assert.deepEqual(names({ ...shock, printedNames: {} }), ['Shock', null]);
  assert.deepEqual(names({ ...angel, printedNames: {}, displayName: { ...angel.displayName, ko: '착한 천사' } }), ['착한 천사', 'Angel of Mercy']);
  const given = catalogCard('angel_of_mercy', { ...catalog, angel_of_mercy: { ...catalog.angel_of_mercy, magic_name: { ko: '주어진 이름' } } }, snapshot);
  assert.deepEqual(names(given), ['주어진 이름', null]);
});
