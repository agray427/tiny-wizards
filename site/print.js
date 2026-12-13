import { el, esc, iconUrl, language, artUrl, imageSize, remember, keep, getJson } from './app.js';
import { translator } from './src/reword.js';
import { cardView } from './src/card.js';
import { printList, printItems } from './src/print.js';
import { PAPERS, sheetCss, pagesHtml } from './src/sheets.js';

const DEFAULTS = { decks: [], lang: 'en', paper: 'letter', copies: 'deck', tokens: true, reference: true, marks: true };
const PAPER_NAMES = { letter: 'Letter', a4: 'A4', card: 'Print shop' };

export async function render(root, ctx) {
  const { decks, languages, en, rules, book, cards, settings } = ctx;
  const s = remember('tw-print', DEFAULTS);
  if (!languages.some((l) => l.code === s.lang)) s.lang = 'en';
  const view = el(`<div class="print-area stack">
    <div>
      <h1>Print the decks</h1>
      <p class="lede">Pick the decks and the language, then print at home or save a PDF for a print shop. The pictures come straight from Scryfall.</p>
    </div>
    <div class="panel stack controls">
      <div><h3>Decks</h3><div class="chips decks"></div></div>
      <div class="row">
        <label class="field" style="min-width:200px;flex:1"><span>Language</span><select class="lang"></select></label>
        <div class="field"><span class="muted small">Paper</span><div class="seg paper"></div></div>
        <div class="field"><span class="muted small">How many</span><div class="seg copies">
          <label><input type="radio" name="copies" value="deck">Full decks</label>
          <label><input type="radio" name="copies" value="one">One of each</label>
        </div></div>
      </div>
      <div class="row">
        <label class="switch"><input type="checkbox" class="tokens">Tokens</label>
        <label class="switch"><input type="checkbox" class="reference">Helper cards</label>
        <label class="switch"><input type="checkbox" class="marks">Cut marks</label>
      </div>
      <div class="row">
        <span class="count"></span>
        <button type="button" class="primary print">Print or save as PDF</button>
      </div>
      <p class="muted small tip"></p>
      <div class="files" hidden><h3>Ready-made PDFs</h3><div class="links"></div></div>
    </div>
    <div class="sheets-wrap"><div class="sheets"></div></div>
  </div>`);
  root.append(view);
  const $ = (q) => view.querySelector(q);

  for (const l of languages) $('.lang').append(new Option(`${l.name}${l.done < l.total ? ` (${Math.round((100 * l.done) / l.total)}% done)` : ''}`, l.code));
  for (const [key, p] of Object.entries(PAPERS)) $('.paper').append(el(`<label title="${esc(p.label)}"><input type="radio" name="paper" value="${key}">${PAPER_NAMES[key] || key}</label>`));

  const deckChips = async () => {
    const t = translator(await language(s.lang), en);
    $('.decks').replaceChildren(...decks.decks.map((d) => el(`<label class="chip"><input type="checkbox" value="${esc(d.id)}"><i class="dot c-${esc(d.colors[0] || '')}"></i>${esc(t.pick(d.name))}</label>`)));
    for (const box of view.querySelectorAll('.decks input')) {
      box.checked = !s.decks.length || s.decks.includes(box.value);
      box.onchange = () => { s.decks = [...view.querySelectorAll('.decks input:checked')].map((b) => b.value); update(); };
    }
  };

  const sync = () => {
    $('.lang').value = s.lang;
    view.querySelector(`.paper input[value="${s.paper}"]`).checked = true;
    view.querySelector(`.copies input[value="${s.copies}"]`).checked = true;
    $('.tokens').checked = s.tokens;
    $('.reference').checked = s.reference;
    $('.marks').checked = s.marks;
  };
  sync();
  await deckChips();

  $('.lang').onchange = async (e) => { s.lang = e.target.value; await deckChips(); update(); };
  for (const r of view.querySelectorAll('.paper input')) r.onchange = () => { s.paper = r.value; update(); };
  for (const r of view.querySelectorAll('.copies input')) r.onchange = () => { s.copies = r.value; update(); };
  for (const k of ['tokens', 'reference', 'marks']) $(`.${k}`).onchange = (e) => { s[k] = e.target.checked; update(); };

  let items = [];
  let run = 0;
  async function update() {
    keep('tw-print', s);
    const mine = ++run;
    const chosen = s.decks.length ? s.decks : decks.decks.map((d) => d.id);
    const t = translator(await language(s.lang), en);
    const list = printList(decks, cards, settings, { decks: chosen, copies: s.copies, tokens: s.tokens });
    const ids = [...new Set(list.map((e) => e.id))];
    const views = {};
    await Promise.all(ids.map(async (id) => {
      const url = artUrl(cards[id]);
      views[id] = cardView(cards[id], { t, rules, artUrl: url, size: await imageSize(url) });
    }));
    if (mine !== run) return;
    items = printItems({ list, views, decks, book, t, rules, iconUrl, copies: s.copies, reference: s.reference });
    const paper = PAPERS[s.paper];
    const per = paper.cols * paper.rows;
    document.getElementById('sheet-css').textContent = sheetCss(s.paper).replace(/html, body \{[^}]*\}/, '');
    $('.sheets').innerHTML = pagesHtml(items.map((i) => i.html), s.paper, { marks: s.marks });
    const pages = Math.ceil(items.length / per);
    $('.count').textContent = `${items.length} cards on ${pages} ${pages === 1 ? 'page' : 'pages'}`;
    $('.marks').closest('label').hidden = !!paper.bleed;
    $('.tip').textContent = paper.bleed
      ? 'One card per page with 3 mm of extra picture around the edge, the way print shops want it. Save it as a PDF and upload it.'
      : `In the print dialog, choose ${PAPER_NAMES[s.paper]} paper, 100% scale (or "Actual size") and turn on background graphics.`;
    fit();
  }

  function fit() {
    const width = $('.sheets-wrap').clientWidth;
    const pageWidth = (PAPERS[s.paper].w * 96) / 25.4;
    const cols = width > 900 ? 3 : width > 560 ? 2 : 1;
    const gap = 14 * 3.78;
    $('.sheets').style.setProperty('--z', Math.min(1, (width - gap * (cols - 1) - 2) / (pageWidth * cols)).toFixed(3));
  }
  addEventListener('resize', fit);

  $('.print').onclick = () => window.print();
  getJson('pdf/index.json').then((list) => {
    if (!list?.length) return;
    const name = (code) => languages.find((l) => l.code === code)?.name || code;
    $('.files .links').replaceChildren(...list.map((f) => el(`<a href="pdf/${esc(f.file)}" download>${esc(name(f.lang))}, ${esc(PAPER_NAMES[f.paper] || f.paper)} (${Math.round(f.size / 1e6)} MB)</a>`)));
    $('.files').hidden = false;
  }).catch(() => {});

  await update();
}
