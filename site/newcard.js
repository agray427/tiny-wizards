import { el, esc, getText, getJson } from './app.js';
import { translator } from './src/reword.js';
import { cardFromScryfall } from './src/model.js';
import { cardId, printedLines } from './src/card.js';
import { kidify, patternIndex } from './src/kidify.js';
import { readPoolCsv, textLength, keywordCheck } from './src/pool.js';
import { applyCard, proposalTitle } from './src/proposal.js';
import { scryfall, scryfallPath, artCrop, uniqueArt } from './scryfall.js';
import { kidDraft } from './src/draft.js';
import { KID_SYMBOLS, symbolsHtml } from './src/symbols.js';
import { symbolGuide } from './symbols.js';
import { framer } from './framer.js';
import { sendChange, errorList } from './submit.js';

let poolPromise = null;
const loadPool = () => (poolPromise ??= getText('data/pool.csv').then(readPoolCsv));

function whyNotInPool(raw, config) {
  const out = [];
  if ((raw.colors || []).length !== 1) out.push('Each Tiny Wizards deck is one colour, so a card must be exactly one colour.');
  if (raw.card_faces || !['normal', 'token'].includes(raw.layout)) out.push('Cards with more than one face or part are left out.');
  if (/Planeswalker|Battle|Saga|Dungeon|Attraction|Contraption|Plane\b/.test(raw.type_line || '')) out.push(`${raw.type_line.split(' — ')[0]} cards are left out.`);
  if (raw.legalities?.vintage !== 'legal' && raw.legalities?.vintage !== 'restricted') out.push('Only cards that are legal in Vintage are in.');
  if (raw.digital) out.push('Digital-only cards are left out.');
  const length = textLength(raw);
  if (length > config.max_text_length) out.push(`Its rules text is ${length} characters long. The limit is ${config.max_text_length}, so cards stay short enough to read to a child.`);
  const off = keywordCheck(config.keywords, [])(raw);
  if (off.length) out.push(`It uses ${off.join(', ')}. Tiny Wizards only uses ${config.keywords.join(', ')}.`);
  return out.length ? out : ['It does not match the search in data/pool.json (for example, it is from a joke set or a Universes Beyond set).'];
}

export async function render(root, ctx, [routeName]) {
  const { en, rules, snapshot, catalog } = ctx;
  const t = translator(null, en);
  const index = patternIndex(rules);
  const view = el(`<div class="stack">
    <div><h1>Make a new card</h1><p class="lede">Type the name of any Magic card, or paste its Scryfall link. You'll see it worded for small children. Where the wording rules don't know a line yet, say how you'd tell it to a child, then propose the card.</p></div>
    <form class="panel row find">
      <div class="suggest" style="flex:1;min-width:220px"><input class="q" placeholder="Llanowar Elves, or a scryfall.com link" autocomplete="off" spellcheck="false" aria-label="Card name or Scryfall link"><ul hidden></ul></div>
      <button class="primary">Show it</button>
    </form>
    <div class="result"></div>
  </div>`);
  root.append(view);
  const $ = (q) => view.querySelector(q);
  const list = $('.suggest ul');
  let pool = null;
  loadPool().then((p) => { pool = p; });

  let active = -1;
  const showSuggestions = () => {
    const q = $('.q').value.trim().toLowerCase();
    if (!pool || q.length < 2 || /scryfall|\//.test(q)) { list.hidden = true; return; }
    const starts = [], has = [];
    for (const c of pool) {
      const n = c.name.toLowerCase();
      if (n.startsWith(q)) starts.push(c); else if (n.includes(q)) has.push(c);
      if (starts.length >= 8) break;
    }
    const found = [...starts, ...has].slice(0, 8);
    active = -1;
    list.replaceChildren(...found.map((c) => { const li = el(`<li role="option">${esc(c.name)} <span class="muted small">${esc(c.type_line)}</span></li>`); li.onmousedown = (e) => { e.preventDefault(); $('.q').value = c.name; list.hidden = true; show(c.name); }; return li; }));
    list.hidden = !found.length;
  };
  $('.q').oninput = showSuggestions;
  $('.q').onblur = () => setTimeout(() => { list.hidden = true; }, 100);
  $('.q').onkeydown = (e) => {
    const items = [...list.children];
    if (list.hidden || !items.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items.forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    $('.q').value = items[active].firstChild.textContent.trim();
  };
  $('.find').onsubmit = (e) => { e.preventDefault(); list.hidden = true; show($('.q').value); };

  function show(input) {
    if (input.trim()) location.hash = `card/${encodeURIComponent(input.trim())}`;
  }

  async function load(input) {
    const box = $('.result');
    box.replaceChildren(el('<p class="loading">Asking Scryfall…</p>'));
    let raw;
    try {
      const path = scryfallPath(input) || `/cards/named?${(await loadPool()).some((c) => c.name.toLowerCase() === input.trim().toLowerCase()) ? 'exact' : 'fuzzy'}=${encodeURIComponent(input.trim())}`;
      raw = await scryfall(path);
    } catch (e) {
      box.replaceChildren(el(`<p class="error">${esc(e.message)}</p>`));
      return;
    }
    $('.q').value = raw.name;
    const [poolRows, config] = await Promise.all([loadPool(), getJson('data/pool.json')]);
    const inPool = poolRows.some((c) => c.oracle_id === raw.oracle_id);
    const inGame = Object.values(catalog).some((e) => e.oracle_id === raw.oracle_id);
    const id = cardId(raw.name);
    const card = {
      ...cardFromScryfall(raw, { types: snapshot.types }), id, displayName: null, tokens: [],
      art: { source: 'scryfall', artist: raw.artist, focus: [50, 50], zoom: 1 }, image: { url: artCrop(raw) },
    };
    const k = kidify(rules, index, card);
    const printed = printedLines(card);
    const page = el(`<div class="split">
      <div class="sticky stack"><div class="panel frame-box"></div></div>
      <div class="stack">
        <div class="panel stack">
          <h2>${esc(raw.name)}</h2>
          ${inGame ? `<p class="notice">${esc(raw.name)} is already in the game. To report a problem with its picture, use <a href="#report">Report</a>.</p>` : ''}
          ${!inPool && !inGame ? `<div class="errors"><b>This card isn't one Tiny Wizards uses.</b><ul>${whyNotInPool(raw, config).map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>` : ''}
          <label class="field"><span>Kid name (optional)</span><input class="kid" maxlength="40" placeholder="${esc(raw.name)}"></label>
          <p class="muted small">Keep the Magic name unless it's hard for a small child to say, or it might scare them. The Magic name is always printed small under a kid name.</p>
        </div>
        <div class="panel stack">
          <h3>Picture</h3>
          <p class="muted small">Every picture this card has been printed with, without promos, Secret Lair or Universes Beyond. Pick one, then drag and zoom it on the card.</p>
          <div class="card-grid gallery"><p class="loading">Loading…</p></div>
        </div>
        <div class="panel stack lines-box">
          <h3>${k.unmatched.length ? `${k.unmatched.length === 1 ? 'One line needs' : `${k.unmatched.length} lines need`} kid words` : 'Every line already has kid words'}</h3>
          ${k.unmatched.length ? '<p class="muted small">The card prints these the way Magic says them until there is a wording rule. Each box starts with a suggestion. Leave it if it reads well to a small child, or change it.</p>' : '<p class="muted small">The wording rules already read every line on this card. The preview shows how it prints.</p>'}
          ${k.unmatched.length ? `<div class="symbols"><span class="muted small">Symbols you can use. Tap one to add it:</span> ${KID_SYMBOLS.map((x) => `<button type="button" class="symbol" data-symbol="${x}" title="${esc(x)}"><span class="tw-card sym">${symbolsHtml(x)}</span></button>`).join('')}</div>` : ''}
          <div class="lines"></div>
          ${k.unmatched.length ? '<button type="button" class="refresh">Update preview</button>' : ''}
        </div>
        <div class="panel stack">
          <label class="field"><span>Anything else? (optional)</span><textarea class="note" rows="2" maxlength="1000" placeholder="Which deck it could go in, or why it's a good card for small children"></textarea></label>
          <div class="send-errors"></div>
          <div class="row"><button type="button" class="primary send" ${inPool && !inGame ? '' : 'disabled'}>Propose this card</button><span class="muted small">Opens GitHub with your card filled in.</span></div>
        </div>
      </div>
    </div>`);
    box.replaceChildren(page);
    const kidWords = new Map();
    let redraw, lastBox = null;
    const names = [raw.name, card.shortName];
    for (const u of k.unmatched) {
      kidWords.set(u.line, kidDraft(printed.get(u.line) || u.line, t, { names }));
      const close = u.suggestions.filter((s) => s.similarity > 0.2).slice(0, 2);
      const line = el(`<div class="line">
        <q class="tw-card sym">${symbolsHtml(printed.get(u.line) || u.line)}</q>
        <label class="field"><span>Kid words</span><textarea rows="2" maxlength="400"></textarea></label>
        ${close.length ? `<p class="muted small">Similar lines that already have kid words: ${close.map((s) => `“${esc(s.example)}”`).join(', ')}</p>` : ''}
      </div>`);
      line.querySelector('textarea').value = kidWords.get(u.line);
      line.querySelector('textarea').oninput = (e) => { kidWords.set(u.line, e.target.value); clearTimeout(redraw); redraw = setTimeout(refresh, 400); };
      line.querySelector('textarea').onfocus = (e) => { lastBox = e.target; };
      page.querySelector('.lines').append(line);
    }
    let shown = { ...card, kidLines: Object.fromEntries(kidWords) };
    let printing = raw.id;
    const frame = framer(page.querySelector('.frame-box'), { card: shown, t, rules });
    function refresh() {
      shown = { ...shown, kidLines: Object.fromEntries([...kidWords].filter(([, v]) => v.trim())) };
      frame.set({ card: shown });
    }
    page.querySelector('.refresh')?.addEventListener('click', refresh);
    page.querySelector('.symbols')?.after(symbolGuide());
    for (const b of page.querySelectorAll('.symbol')) {
      b.onmousedown = (e) => e.preventDefault();
      b.onclick = () => {
        const box = lastBox || page.querySelector('.lines textarea');
        if (!box) return;
        const at = box.selectionStart ?? box.value.length;
        box.value = box.value.slice(0, at) + b.dataset.symbol + box.value.slice(box.selectionEnd ?? at);
        box.focus();
        box.selectionStart = box.selectionEnd = at + b.dataset.symbol.length;
        box.dispatchEvent(new Event('input'));
      };
    }
    page.querySelector('.kid').oninput = (e) => {
      const v = e.target.value.trim();
      shown = { ...shown, displayName: v ? { en: v } : null };
      frame.set({ card: shown });
    };
    const gallery = page.querySelector('.gallery');
    uniqueArt(raw.oracle_id).then((list) => {
      if (!list.length) { gallery.replaceChildren(el('<p class="muted">Scryfall has no pictures for this card outside promos and special sets.</p>')); return; }
      const same = list.find((p) => p.illustration_id === raw.illustration_id);
      const first = same || list[0];
      printing = first.id;
      const buttons = list.map((p) => {
        const b = el(`<button type="button" class="pick" aria-pressed="${p === first}"><img loading="lazy" alt="" src="${esc(artCrop(p))}"><small>${esc(p.artist || '')} · ${esc(p.set_name)}</small></button>`);
        b.onclick = async () => {
          for (const x of gallery.querySelectorAll('.pick')) x.setAttribute('aria-pressed', String(x === b));
          printing = p.id;
          shown = { ...shown, art: { ...shown.art, artist: p.artist }, image: { url: artCrop(p) } };
          await frame.set({ card: shown, focus: [50, 50], zoom: 1 });
        };
        return b;
      });
      gallery.replaceChildren(...buttons);
      if (!same) buttons[0].onclick();
    }).catch((e) => gallery.replaceChildren(el(`<p class="error">${esc(e.message)}</p>`)));
    page.querySelector('.send').onclick = () => {
      const { focus, zoom } = frame.get();
      const change = {
        kind: 'card', oracle_id: raw.oracle_id, name: raw.name,
        ...(page.querySelector('.kid').value.trim() ? { kid_name: page.querySelector('.kid').value.trim() } : {}),
        printing, focus, zoom,
        lines: k.unmatched.map((u) => ({ line: u.line, kid: (kidWords.get(u.line) || '').trim() })),
        ...(page.querySelector('.note').value.trim() ? { note: page.querySelector('.note').value.trim() } : {}),
      };
      const r = applyCard(change, { catalog, pool: poolRows });
      const errors = [...r.errors];
      if (change.lines.some((l) => !l.kid)) errors.push('Each line needs kid words, so a reviewer knows what you mean.');
      page.querySelector('.send-errors').innerHTML = errorList(errors);
      if (!errors.length) sendChange(change, { title: proposalTitle(change) });
    };
  }

  if (routeName) load(routeName);
}
