import { el, esc, GAME, remember, language } from './app.js';
import { translator } from './src/reword.js';
import { issueUrl } from './submit.js';

const browser = () => {
  const ua = navigator.userAgent;
  const name = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return `${name}${os ? ` on ${os}` : ''}`;
};

export async function render(root, ctx) {
  const { decks, languages, cards, en } = ctx;
  const print = remember('tw-print', { decks: [], lang: 'en', paper: 'letter' });
  const lang = languages.find((l) => l.code === print.lang) || languages[0];
  const t = translator(await language(lang.code), en);
  const deckNames = (print.decks.length ? print.decks : decks.decks.map((d) => d.id)).map((id) => t.pick(decks.decks.find((d) => d.id === id)?.name)).filter(Boolean).join(', ');
  const paper = { letter: 'Letter', a4: 'A4', card: 'Print shop (63 × 88 mm with bleed)' }[print.paper];
  const view = el(`<div class="stack">
    <div><h1>Report a problem</h1><p class="lede">Each button opens a short GitHub form, filled in with what this page already knows. You need a free GitHub account to send it.</p></div>
    <div class="tiles">
      <div class="tile"><i class="icon" style="--icon:url('src/icons/sorcery.svg')"></i><h3>Print problem</h3><p>Colours, sizes, cut lines, or anything else that came out wrong on paper.</p><a class="button primary" target="_blank" rel="noopener" href="${esc(issueUrl('print.yml', { paper, language: lang.name, decks: deckNames, browser: browser() }))}">Report a print problem</a></div>
      <div class="tile"><i class="icon" style="--icon:url('src/icons/haste.svg')"></i><h3>Online game</h3><p>Something in the <a href="${esc(GAME)}">online game</a> didn't work or looked wrong.</p><a class="button primary" target="_blank" rel="noopener" href="${esc(issueUrl('game.yml', { browser: browser() }))}">Report a game problem</a></div>
      <div class="tile"><i class="icon" style="--icon:url('src/icons/self.svg')"></i><h3>Confusing wording</h3><p>A child or a grown-up didn't understand what a card says.</p>
        <label class="field"><span>Which card?</span><select class="card"><option value="">Choose a card</option></select></label>
        <a class="button primary wording" target="_blank" rel="noopener" href="${esc(issueUrl('wording.yml', { language: lang.name }))}">Report confusing wording</a></div>
      <div class="tile"><i class="icon" style="--icon:url('src/icons/creature.svg')"></i><h3>Art</h3><p>A card's picture is cut off, hard to see, or might scare a small child.</p>
        <label class="field"><span>Which card?</span><select class="art-card"><option value="">Choose a card</option></select></label>
        <a class="button primary art" target="_blank" rel="noopener" href="${esc(issueUrl('art.yml', {}))}">Report a picture</a></div>
      <div class="tile"><i class="icon" style="--icon:url('src/icons/draw.svg')"></i><h3>Translation mistake</h3><p>A word or sentence is wrong in a language you speak. You can also fix it yourself on the <a href="#translate">Translate</a> page.</p>
        <label class="field"><span>Language</span><select class="lang"></select></label>
        <a class="button primary translation" target="_blank" rel="noopener" href="#">Report a translation mistake</a></div>
    </div>
  </div>`);
  root.append(view);
  const $ = (q) => view.querySelector(q);
  for (const [id, c] of Object.entries(cards).sort(([, a], [, b]) => a.name.localeCompare(b.name))) {
    const label = c.displayName?.en ? `${c.displayName.en} (${c.name})` : c.name;
    $('.card').append(new Option(label, id));
    $('.art-card').append(new Option(label, id));
  }
  $('.art-card').onchange = () => {
    const c = cards[$('.art-card').value];
    $('.art').href = issueUrl('art.yml', { card: c ? c.name : '', artist: c ? c.art.artist : '' });
  };
  for (const l of languages.filter((x) => x.code !== 'en')) $('.lang').append(new Option(l.name, l.code));
  $('.card').onchange = () => {
    const c = cards[$('.card').value];
    $('.wording').href = issueUrl('wording.yml', { card: c ? c.name : '', language: lang.name, text: c ? c.oracleText : '' });
  };
  const setLang = () => { $('.translation').href = issueUrl('translation-fix.yml', { language: languages.find((l) => l.code === $('.lang').value)?.name || '' }); };
  $('.lang').onchange = setLang;
  setLang();
}
