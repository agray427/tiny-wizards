import { REPO, el, esc } from './app.js';
import { changeText, TEMPLATES } from './src/proposal.js';

const LIMIT = 7000;

const FORMS = {
  'translation.yml': { title: 'Translation', fields: [['change', 'Change', 'json'], ['notes', 'Anything else?']] },
  'card.yml': { title: 'New card', fields: [['change', 'Change', 'json'], ['notes', 'Anything else?']] },
  'print.yml': { title: 'Print problem', fields: [['paper', 'Paper'], ['printer', 'Printer or print shop'], ['language', 'Language'], ['decks', 'Decks'], ['browser', 'Browser'], ['problem', 'What went wrong?'], ['photo', 'Photo']] },
  'game.yml': { title: 'Online game problem', fields: [['device', 'Device'], ['browser', 'Browser'], ['deck', "Your deck and the computer's deck"], ['problem', 'What happened?'], ['screenshot', 'Screenshot']] },
  'wording.yml': { title: 'Confusing wording', fields: [['card', 'Card'], ['language', 'Language'], ['text', 'What the card says'], ['who', 'Who was confused?'], ['problem', 'What did they think it meant?']] },
  'art.yml': { title: 'Art', fields: [['card', 'Card'], ['artist', 'Artist of the picture it has now'], ['problem', "What's wrong with it?"], ['details', 'Tell us more'], ['better', 'A better picture']] },
  'translation-fix.yml': { title: 'Translation mistake', fields: [['language', 'Language'], ['where', 'Which card or sentence?'], ['problem', "What's wrong?"], ['suggestion', 'What should it say?']] },
};

export function issueBody(template, fields = {}) {
  return FORMS[template].fields.map(([id, label, fence]) => {
    const v = fields[id];
    return `### ${label}\n\n${v ? (fence ? `\`\`\`${fence}\n${v}\n\`\`\`` : v) : ''}`;
  }).join('\n\n') + '\n';
}

export function issueUrl(template, fields = {}) {
  const u = new URL(`https://github.com/${REPO}/issues/new`);
  const { title, ...rest } = fields;
  u.searchParams.set('title', title || FORMS[template].title);
  u.searchParams.set('body', issueBody(template, rest));
  return u.href;
}

export function sendChange(change, { title, intro = '' }) {
  const text = changeText(change);
  const template = TEMPLATES[change.kind];
  const full = issueUrl(template, { title, change: text });
  if (full.length <= LIMIT) {
    window.open(full, '_blank', 'noopener');
    return;
  }
  const url = issueUrl(template, { title });
  const body = issueBody(template, { change: text });
  const box = el(`<dialog class="send">
    <h3>Almost there</h3>
    ${intro ? `<p>${esc(intro)}</p>` : ''}
    <p>This change is too long to fill in for you, so it has been copied instead.</p>
    <ol>
      <li>Open GitHub.</li>
      <li>Replace everything in the description with what was copied.</li>
      <li>Press <b>Create</b>. A pull request is made for you.</li>
    </ol>
    <textarea readonly rows="6"></textarea>
    <div class="row">
      <button type="button" class="copy">Copy again</button>
      <a class="button primary" target="_blank" rel="noopener" href="${esc(url)}">Open GitHub</a>
      <button type="button" class="close">Close</button>
    </div>
  </dialog>`);
  const area = box.querySelector('textarea');
  area.value = body;
  const copy = async () => {
    try { await navigator.clipboard.writeText(body); box.querySelector('.copy').textContent = 'Copied'; } catch { area.select(); }
  };
  box.querySelector('.copy').onclick = copy;
  box.querySelector('.close').onclick = () => box.close();
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
  copy();
}

export function errorList(errors) {
  return errors.length ? `<div class="errors"><b>Fix these first:</b><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '';
}
