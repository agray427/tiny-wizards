import { el, esc, iconUrl, artUrl, imageSize, getJson, remember, keep } from './app.js';
import { translator } from './src/reword.js';
import { cardView, cardHtml } from './src/card.js';
import { languageBase } from './src/words.js';
import { phraseKeys, assetKeys, assetText, checkLanguage, newLanguage } from './src/lang.js';
import { argumentsOf } from './src/message.js';
import { allowedArgs } from './src/params.js';
import { applyTranslation, proposalTitle } from './src/proposal.js';
import { LANGUAGES, languageInfo } from './src/languages.js';
import { sendChange, errorList } from './submit.js';
import { symbolGuide } from './symbols.js';

const GROUPS = [
  ['Card names', (k) => k.startsWith('cards.')],
  ['Decks', (k) => k.startsWith('decks.')],
  ['Keywords', (k) => k.startsWith('keyword.')],
  ['What cards do', (k) => /^(ability|frame|trigger|cost)\./.test(k)],
  ['Words in sentences', (k) => /^(color|object|adjective|filter|phrase|self|target|duration|who|player)\./.test(k)],
  ['Card types', (k) => /^(type|subtype|supertype|type_line)\./.test(k)],
  ['Helper card', (k) => k.startsWith('ref.')],
  ['Other', () => true],
];
const BLANKS = {
  n: 'a number', artist: "the artist's name", page: 'this page', pages: 'how many pages', who: 'who or what it happens to',
  who_plural: 'true when that is more than one', what: 'a kind of thing, like "creature"', thing: 'a thing, like "a creature"',
  kind: 'a kind of card', pre: 'describing words that go before the thing', post: 'describing words that go after it',
  text: 'the rest of the sentence', cost: 'what you pay first', to: 'who it happens to', src: 'what does it', mod: 'a change like +1/+1',
  dur: 'how long, like "this turn"', gain: 'how much life you get', token: "the token's name", power: 'power', toughness: 'toughness',
  mana: 'mana symbols', color: 'a color', list: 'a list of things', supertypes: 'words like "Basic"', types: 'words like "Land"',
};
const GENDERS = ['', 'm', 'f', 'n', 'c'];
const isWord = (k) => /^(type|subtype|supertype|object)\.[a-z0-9_]+$/.test(k);

export async function render(root, ctx, [routeCode]) {
  const { en, languages, book, catalog, decks, snapshot, rules, cards } = ctx;
  const base = languageBase(en, Object.values(cards), rules);
  const assets = { decks, cards: catalog, snapshot };
  const isToken = (id) => /\bToken\b/.test(snapshot.oracle[catalog[id].oracle_id]?.type_line || '');
  const enAssets = assetText(assets, 'en');
  const pick = remember('tw-translate', { from: 'en', to: routeCode || languages.find((l) => l.code !== 'en')?.code || 'fr' });
  if (routeCode) pick.to = routeCode;

  const view = el(`<div class="stack">
    <div><h1>Translate</h1><p class="lede">Change the words on the cards in any language, or start a new one. Your work is saved in this browser until you send it. When you send it, GitHub opens with your change filled in, and a pull request is made for you.</p></div>
    <div class="panel stack">
      <div class="row">
        <label class="field" style="flex:1;min-width:180px"><span>Translate from</span><select class="from"></select></label>
        <label class="field" style="flex:1;min-width:180px"><span>Translate to</span><select class="to"></select></label>
      </div>
      <div class="review" hidden></div>
      <div class="stack status">
        <div class="row"><b class="done"></b><span class="muted small counts"></span></div>
        <div class="progress"><i></i></div>
      </div>
    </div>
    <div class="split">
      <div class="sticky stack">
        <div class="panel stack">
          <label class="field"><span>Preview card</span><select class="card"></select></label>
          <div class="preview-card"></div>
          <p class="muted small">Click a line to see a card that uses it.</p>
        </div>
        <div class="panel stack send-box">
          <label class="switch order" hidden><input type="checkbox" class="subtype-order">Put the main creature word first, as Spanish does (“Caballero humano”)</label>
          <label class="switch reviewed" hidden><input type="checkbox" class="reviewed-box">I speak this language and checked every line</label>
          <div class="send-errors"></div>
          <div class="row"><button type="button" class="primary send">Send for review</button><button type="button" class="reset">Start over</button></div>
          <p class="muted small changed"></p>
        </div>
      </div>
      <div class="stack">
        <div class="filters">
          <input type="search" class="search" placeholder="Search" style="flex:1;min-width:160px">
          <div class="seg show">
            <label><input type="radio" name="show" value="todo">To do</label>
            <label><input type="radio" name="show" value="all">All</label>
          </div>
        </div>
        <div class="phrases"></div>
      </div>
    </div>
  </div>`);
  root.append(view);
  const $ = (q) => view.querySelector(q);
  view.querySelector('.filters').before(symbolGuide());

  const label = (l) => (l.name === l.english ? l.name : `${l.name} (${l.english})`);
  for (const l of languages) $('.from').append(new Option(label({ ...l, english: languageInfo(l.code)?.english || l.name }), l.code));
  const have = el('<optgroup label="Languages with cards"></optgroup>');
  const start = el('<optgroup label="Start a new language"></optgroup>');
  for (const l of languages) have.append(new Option(label({ ...l, english: languageInfo(l.code)?.english || l.name }), l.code));
  for (const l of LANGUAGES.filter((x) => !languages.some((y) => y.code === x.code))) start.append(new Option(label(l), l.code));
  $('.to').append(have, start);
  $('.from').value = languages.some((l) => l.code === pick.from) ? pick.from : 'en';
  $('.to').value = languages.some((l) => l.code === pick.to) || languageInfo(pick.to) ? pick.to : 'fr';
  for (const id of Object.keys(cards)) $('.card').append(new Option(cards[id].name, id));
  view.querySelector('.show input[value=todo]').checked = true;

  let fromLang = null, published = null, code = '', draft = null, usage = new Map(), report = null, focusKey = null, official = {};
  const langName = () => languageInfo(code)?.name || code;
  const officialOf = (id) => (code === 'en' ? null : official[catalog[id]?.oracle_id] || null);
  function loadOfficial() {
    official = {};
    for (const [o, x] of Object.entries(snapshot.oracle)) if (x.printed_names?.[code]) official[o] = x.printed_names[code];
  }
  const isNew = () => !languages.some((l) => l.code === code);
  const draftKey = () => `tw-translate-${code}`;

  async function load() {
    pick.from = $('.from').value;
    pick.to = $('.to').value;
    keep('tw-translate', pick);
    fromLang = pick.from === 'en' ? en : await getJson(`text/${pick.from}.json`);
    code = pick.to;
    draft = remember(draftKey(), { text: {}, names: {}, magic: {}, decks: {} });
    published = isNew() ? null : code === 'en' ? en : await getJson(`text/${code}.json`);
    loadOfficial();
    $('.order').hidden = code === 'en';
    $('.subtype-order').checked = (draft.subtype_order ?? published?._meta?.subtype_order ?? '') === 'last-first';
    const review = published?._meta?.review;
    $('.reviewed').hidden = !review || review.status === 'reviewed';
    $('.reviewed-box').checked = !!draft.reviewed;
    $('.review').hidden = !review?.questions?.length || review.status === 'reviewed';
    $('.review').innerHTML = review?.questions?.length ? `<details class="notice"><summary><b>${review.questions.length} questions for someone who speaks ${esc(published._meta.name)}</b></summary><ul>${review.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul></details>` : '';
    rows();
  }

  const english = () => (code === 'en' ? en : base);
  const cardKeys = () => Object.keys(catalog).filter((id) => !isToken(id)).flatMap((id) => [...(code !== 'en' ? [`cards.${id}.magic_name`] : []), ...(catalog[id].name?.en ? [`cards.${id}.name`] : [])]);
  const keys = () => (code === 'en' ? phraseKeys(en) : phraseKeys(base)).concat(assetKeys(assets, code).filter((k) => k.startsWith('decks.')), cardKeys());
  const englishOf = (k) => (k in enAssets ? enAssets[k] : english()[k]);
  const publishedAssets = () => (code ? assetText(assets, code) : {});
  function fromText(k) {
    if (pick.from === 'en') return englishOf(k);
    if (k.endsWith('.magic_name')) { const id = k.split('.')[1]; return snapshot.oracle[catalog[id].oracle_id]?.printed_names?.[pick.from] || catalog[id].magic_name?.[pick.from]; }
    if (k.startsWith('cards.') || k.startsWith('decks.')) return assetText(assets, pick.from)[k];
    return fromLang?.[k];
  }
  function valueOf(k) {
    const [kind, id, field] = k.split('.');
    if (kind === 'cards' && field === 'magic_name' && officialOf(id)) return officialOf(id);
    if (kind === 'cards' && field === 'magic_name' && id in draft.magic) return draft.magic[id];
    if (kind === 'cards' && field === 'name' && id in draft.names) return draft.names[id];
    if (kind === 'decks' && draft.decks[id]?.[field] !== undefined) return draft.decks[id][field];
    if (k in draft.text) return draft.text[k];
    if (kind === 'cards' || kind === 'decks') return publishedAssets()[k];
    return published?.[k];
  }
  function setValue(k, v) {
    const [kind, id, field] = k.split('.');
    const was = kind === 'cards' || kind === 'decks' ? publishedAssets()[k] : published?.[k];
    const same = (v || '') === (was || '');
    if (kind === 'cards') { const bag = field === 'magic_name' ? draft.magic : draft.names; if (same) delete bag[id]; else bag[id] = v; }
    else if (kind === 'decks') {
      draft.decks[id] = { ...draft.decks[id] };
      if (same) delete draft.decks[id][field]; else draft.decks[id][field] = v;
      if (!Object.keys(draft.decks[id]).length) delete draft.decks[id];
    } else if (same) delete draft.text[k]; else draft.text[k] = v;
  }

  function draftLang() {
    const info = languageInfo(code);
    const lang = published ? { ...published } : newLanguage(code, info.name, info.dir);
    for (const [k, v] of Object.entries(draft.text)) if (v) lang[k] = v; else delete lang[k];
    const order = draft.subtype_order ?? lang._meta?.subtype_order;
    lang._meta = { ...lang._meta, subtype_order: order === 'last-first' ? 'last-first' : undefined };
    return lang;
  }
  function draftCatalog() {
    const out = JSON.parse(JSON.stringify(catalog));
    for (const [id, v] of Object.entries(draft.names)) if (out[id]) out[id].name = { ...out[id].name, [code]: v };
    for (const [id, v] of Object.entries(draft.magic)) if (out[id] && !officialOf(id)) out[id].magic_name = { ...out[id].magic_name, [code]: v };
    return out;
  }
  function draftDecks() {
    const out = JSON.parse(JSON.stringify(decks));
    for (const d of out.decks) for (const [f, v] of Object.entries(draft.decks[d.id] || {})) d[f] = { ...d[f], [code]: v };
    return out;
  }

  function recordUsage() {
    usage = new Map();
    const lang = draftLang();
    for (const [id, card] of Object.entries(cards)) {
      const seen = new Set();
      const spy = (o) => new Proxy(o || {}, { get: (t, k) => { if (typeof k === 'string' && !k.startsWith('_')) seen.add(k); return t[k]; } });
      try { cardView(card, { t: translator(spy(lang), spy(en)), rules }); } catch {}
      seen.add(`cards.${id}.name`);
      for (const k of seen) { if (!usage.has(k)) usage.set(k, []); usage.get(k).push(id); }
    }
  }

  function check() {
    const lang = draftLang();
    report = checkLanguage(code, lang, english(), { book, assets: { decks: draftDecks(), cards: draftCatalog(), snapshot } });
    const total = report.total || keys().length;
    const done = report.done - report.stale.length;
    $('.done').textContent = `${Math.round((100 * done) / total)}% done`;
    $('.counts').textContent = `${report.missing.length} missing, ${report.stale.length} changed in English${report.errors.length ? `, ${report.errors.length} to fix` : ''}`;
    $('.progress > i').style.width = `${(100 * done) / total}%`;
    const n = Object.keys(draft.text).length + Object.keys(draft.names).length + Object.keys(draft.magic).length + Object.values(draft.decks).reduce((a, d) => a + Object.keys(d).length, 0);
    $('.changed').textContent = n ? `${n} ${n === 1 ? 'line' : 'lines'} changed and saved in this browser.` : 'Nothing changed yet.';
  }

  const statusOf = (k) => {
    if (k.endsWith('.magic_name') && officialOf(k.split('.')[1])) return 'scryfall';
    if (report.errors.some((e) => e.key === k)) return 'bad';
    if (report.missing.includes(k)) return 'missing';
    if (report.stale.some((s) => s.key === k)) return 'stale';
    return 'done';
  };
  const TAG = { missing: 'Missing, shows English', stale: 'English changed', bad: 'Fix this', done: 'Done', scryfall: 'From Scryfall' };
  const tagText = (k, status) => {
    const [kind, id, field] = k.split('.');
    if (status !== 'missing' || kind !== 'cards') return TAG[status];
    if (field === 'name') return officialIn(id) ? 'Missing, shows Official' : catalog[id].name?.en ? 'Missing, shows English kid name' : 'Missing, shows English';
    return catalog[id].name?.en ? 'Missing, shows English kid name' : 'Missing, shows English';
  };
  const officialIn = (id) => (code !== 'en' && (officialOf(id) || draft.magic[id] || catalog[id].magic_name?.[code])) || null;
  const shownName = (id) => officialIn(id) || catalog[id].name?.en || cards[id].name;

  function help(k) {
    const src = englishOf(k) || '';
    if (k.startsWith('cards.') || k.startsWith('decks.')) return '';
    const args = [...argumentsOf(src).entries()];
    const extra = book ? [...allowedArgs(k, book)].filter((a) => !argumentsOf(src).has(a)) : [];
    const out = [];
    for (const [a, types] of args) {
      const t = [...types];
      if (t.includes('plural')) {
        let cats = ['one', 'other'];
        try { cats = new Intl.PluralRules(code || 'en').resolvedOptions().pluralCategories; } catch {}
        out.push(`<code>{${esc(a)}, plural, …}</code> picks a word by how many: write each form after its name (${cats.map((c) => `<code>${c}</code>`).join(' ')}), like <code>{n, plural, one {card} other {cards}}</code>.`);
      } else if (t.includes('select')) out.push(`<code>{${esc(a)}, select, …}</code> picks words by ${a.endsWith('_gender') ? 'gender' : 'value'}: <code>{${esc(a)}, select, f {una} other {un}}</code>.`);
      else out.push(`<code>{${esc(a)}}</code> is ${esc(BLANKS[a] || BLANKS[a.replace(/_(id|plural|gender)$/, '')] || 'filled in by the game')}`);
    }
    if (code !== 'en' && extra.length) out.push(`You can also use ${extra.map((a) => `<code>{${esc(a)}}</code>`).join(' ')}.`);
    return out.join(' ');
  }

  function rows() {
    if (!draft) return;
    recordUsage();
    check();
    const q = $('.search').value.trim().toLowerCase();
    const todo = view.querySelector('.show input:checked').value === 'todo';
    const list = keys().filter((k) => {
      if (todo && ['done', 'scryfall'].includes(statusOf(k)) && !(k in draft.text)) return false;
      if (!q) return true;
      return [k, englishOf(k), fromText(k), valueOf(k)].some((x) => String(x || '').toLowerCase().includes(q));
    });
    const box = $('.phrases');
    box.replaceChildren();
    if (!list.length) box.append(el(`<p class="muted">${todo ? 'Nothing left to do. Switch to All to change any line.' : 'No lines match.'}</p>`));
    const allCards = cardKeys();
    for (const [title, test] of GROUPS) {
      const mine = list.filter((k) => test(k) && GROUPS.find(([, t]) => t(k))[0] === title);
      if (!mine.length) continue;
      box.append(el(`<h3 class="group-title">${esc(title)}</h3>`));
      const shown = new Set();
      for (const k of mine) {
        if (!k.startsWith('cards.')) { box.append(row(k)); continue; }
        const id = k.split('.')[1];
        if (shown.has(id)) continue;
        shown.add(id);
        box.append(pair(id, allCards.filter((x) => x.startsWith(`cards.${id}.`))));
      }
    }
  }

  function pair(id, ks) {
    const box = el('<div class="phrase pair"><div class="pair-title"></div></div>');
    box.querySelector('.pair-title').textContent = cards[id].name;
    for (const k of ks) {
      const r = row(k);
      r.classList.replace('phrase', 'part');
      box.append(r);
    }
    box.onclick = () => { if ($('.card').value !== id) { $('.card').value = id; preview(); } };
    return box;
  }

  function row(k) {
    const from = fromText(k), eng = englishOf(k);
    const status = statusOf(k);
    const problem = report.errors.filter((e) => e.key === k).map((e) => e.message).join(' ') || '';
    const stale = report.stale.find((s) => s.key === k);
    const r = el(`<div class="phrase">
      <div class="key"><span>${esc(k)}</span><span class="tag ${status}">${tagText(k, status)}</span></div>
      <div class="from" dir="auto">${esc(from ?? eng)}${pick.from !== 'en' && from !== undefined && from !== eng ? `<small>English: ${esc(eng)}</small>` : ''}${from === undefined && pick.from !== 'en' ? '<small>(English)</small>' : ''}${stale?.was ? `<small>English was: ${esc(stale.was)}</small>` : ''}</div>
      <div class="to"><textarea rows="${Math.min(4, Math.ceil(String(eng || '').length / 46) || 1)}" dir="${published?._meta?.dir || languageInfo(code)?.dir || 'ltr'}" lang="${esc(code)}" spellcheck="true"></textarea></div>
      ${help(k) ? `<div class="help">${help(k)}</div>` : ''}
      <div class="problem">${esc(problem)}</div>
    </div>`);
    const area = r.querySelector('textarea');
    area.value = valueOf(k) || '';
    area.placeholder = eng || '';
    const [, cardIdOf, field] = k.split('.');
    if (k.startsWith('cards.')) r.querySelector('.key span').textContent = field === 'magic_name' ? 'Official' : 'Kid-Friendly';
    if (field === 'name' && k.startsWith('cards.')) area.placeholder = shownName(cardIdOf);
    const official = field === 'magic_name' ? officialOf(cardIdOf) : null;
    if (official) {
      const locked = el(`<div class="locked"><b dir="auto"></b><small>Magic's own name in ${esc(langName())}, from Scryfall.</small></div>`);
      locked.querySelector('b').textContent = official;
      r.querySelector('.to').replaceChildren(locked);
      return r;
    }
    if (field === 'magic_name') r.querySelector('.from').append(el(`<small>Magic never printed this card in ${esc(langName())}. Write the name it would have.</small>`));

    if (code !== 'en' && isWord(k)) {
      const g = el(`<label class="gender">Gender <select>${GENDERS.map((x) => `<option value="${x}">${x || '–'}</option>`).join('')}</select></label>`);
      const sel = g.querySelector('select');
      sel.value = valueOf(`${k}.gender`) || '';
      sel.onchange = () => { setValue(`${k}.gender`, sel.value); save(); };
      r.querySelector('.to').append(g);
    }
    let timer;
    area.oninput = () => {
      setValue(k, area.value);
      if (field === 'magic_name') {
        const kid = r.parentElement?.querySelector(`.part:last-child textarea`);
        if (kid && kid !== area) kid.placeholder = shownName(cardIdOf);
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        save();
        const status2 = statusOf(k);
        r.querySelector('.tag').className = `tag ${status2}`;
        r.querySelector('.tag').textContent = tagText(k, status2);
        r.querySelector('.problem').textContent = report.errors.filter((e) => e.key === k).map((e) => e.message).join(' ') || '';
        if (focusKey === k) preview();
      }, 200);
    };
    area.onfocus = () => {
      focusKey = k;
      for (const x of view.querySelectorAll('.phrase.focus')) x.classList.remove('focus');
      (r.closest('.pair') || r).classList.add('focus');
      const using = usage.get(k) || [];
      if (using.length && !using.includes($('.card').value)) $('.card').value = using[0];
      preview();
    };
    return r;
  }

  let saveTimer;
  function save() {
    keep(draftKey(), draft);
    check();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(recordUsage, 400);
  }

  async function preview() {
    const id = $('.card').value;
    const entry = draftCatalog()[id];
    const card = { ...cards[id], displayName: entry.name || null, printedNames: { ...(entry.magic_name || {}), ...cards[id].printedNames, ...(draft.magic[id] && !officialOf(id) ? { [code]: draft.magic[id] } : {}) } };
    const t = translator(draftLang(), en);
    const url = artUrl(card);
    let html;
    try { html = cardHtml(cardView(card, { t, rules, artUrl: url, size: await imageSize(url) }), { iconUrl }); } catch (e) { html = `<p class="error">${esc(e.message)}</p>`; }
    $('.preview-card').innerHTML = html;
  }

  function change() {
    const c = { kind: 'translation', code };
    if (draft.subtype_order !== undefined) c.subtype_order = draft.subtype_order;
    if (draft.reviewed) c.reviewed = true;
    if (Object.keys(draft.text).length) c.text = draft.text;
    if (Object.keys(draft.names).length) c.names = draft.names;
    const magic = Object.fromEntries(Object.entries(draft.magic).filter(([id]) => !officialOf(id)));
    if (Object.keys(magic).length) c.magic_names = magic;
    if (Object.keys(draft.decks).length) c.decks = draft.decks;
    return c;
  }

  $('.send').onclick = () => {
    const c = change();
    const { errors } = applyTranslation(c, { en, base, lang: isNew() ? null : published, catalog, decks, snapshot, book });
    $('.send-errors').innerHTML = errorList(errors);
    if (errors.length) return;
    sendChange(c, { title: proposalTitle(c, { languages }) });
  };
  $('.reset').onclick = () => {
    if (!confirm('Throw away the changes saved in this browser for this language?')) return;
    try { localStorage.removeItem(draftKey()); } catch {}
    load();
  };
  $('.from').onchange = load;
  $('.to').onchange = load;
  $('.card').onchange = preview;
  $('.search').oninput = rows;
  for (const r of view.querySelectorAll('.show input')) r.onchange = rows;
  $('.subtype-order').onchange = (e) => { draft.subtype_order = e.target.checked ? 'last-first' : 'first-last'; save(); preview(); };
  $('.reviewed-box').onchange = (e) => { draft.reviewed = e.target.checked; save(); };
  await load();
  await preview();
}
