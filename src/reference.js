import { listFormat } from './params.js';
import { typeWord } from './words.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TYPE_ICONS = ['creature', 'instant', 'sorcery', 'land'];
const STEPS = [1, 2, 3, 4, 5, 6];

function referenceIcons(book, used = null) {
  const keep = (icon) => icon && (!used || used.has(icon));
  const unique = (list) => [...new Set(list.filter(keep))];
  return {
    types: TYPE_ICONS.filter((n) => !used || used.has(n)),
    keywords: unique(book.keywords.map((k) => k.icon)),
    actions: unique(book.abilities.map((a) => a.icon)).filter((n) => !book.keywords.some((k) => k.icon === n && (!used || used.has(n)))),
  };
}

export function referenceKeys(book) {
  const { types, keywords, actions } = referenceIcons(book);
  return [...[...types, ...keywords, ...actions, 'cost', 'pt', 'real_name', 'self', 'enters', 'any_target'].flatMap((k) => [`ref.label.${k}`, `ref.text.${k}`]),
    'ref.any_target_item', 'ref.section.turn', 'ref.text.turn', ...STEPS.map((n) => `ref.step.${n}`)];
}

function anyTargetText(t, kinds) {
  const items = kinds.map((k) => {
    const w = t(`object.${k}`) !== undefined ? { text: t.format(`object.${k}`, { n: 1 }), gender: t(`object.${k}.gender`) ?? '' } : typeWord(t, 'type', k, 1);
    return t.format('ref.any_target_item', { kind: w.text, kind_gender: w.gender });
  });
  return t.format('ref.text.any_target', { list: listFormat(t.locale, 'or').format(items) });
}

export function referenceCards(book, t, { color = '', iconUrl = (n) => `icons/${n}.svg`, square = false, used = null, anyTarget = null, self = true } = {}) {
  const { types, keywords, actions } = referenceIcons(book, used);
  const ic = (n) => `<i class="ri"><i style="--icon:url('${iconUrl(n)}')"></i></i>`;
  const row = (lead, key, label = true) => `<p class="rr"><span class="lead">${lead}</span><span>${label ? `<b>${esc(t(`ref.label.${key}`))}</b> ` : ''}${esc(t(`ref.text.${key}`))}</span></p>`;
  const section = (title, rows) => `<div class="rs"><h4>${esc(t(`ref.section.${title}`))}</h4>${rows.join('')}</div>`;
  const parts = [
    row('<i class="ri gem-mini"><b>3</b><i class="pip-mini"></i></i>', 'cost'),
    row('<i class="ri pt-mini">2/2</i>', 'pt'),
    row('<i class="ri tab-mini"></i>', 'real_name'),
    ...(self ? [row(ic('self'), 'self')] : []),
  ];
  const pages = [
    [section('parts', parts), section('types', types.map((n) => row(ic(n), n))), section('keywords', keywords.map((n) => row(ic(n), n)))],
    [
      section('actions', [
        row(`<i class="ri enters-mini">${esc(t('ref.label.enters'))}</i>`, 'enters', false),
        ...(anyTarget ? [`<p class="rr"><span class="lead">${ic('any_target')}</span><span><b>${esc(t('ref.label.any_target'))}</b> ${esc(anyTargetText(t, anyTarget))}</span></p>`] : []),
        ...actions.map((n) => row(ic(n), n)),
      ]),
      `<div class="rs turn"><h4>${esc(t('ref.section.turn'))}</h4><p class="steps">${STEPS.map((n) => `<span><i>${n}</i>${esc(t(`ref.step.${n}`))}</span>`).join('')}</p><p class="rr note">${esc(t('ref.text.turn'))}</p></div>`,
    ],
  ];
  return pages.map((body, i) => `<div class="tw-card ref no-gem${color ? ` c-${color}` : ''}${square ? ' square' : ''}"><div class="frame">
    <div class="header"><div class="name"><b>${esc(t('ref.title'))}</b></div><div class="sub">${esc(t.format('ref.page', { page: i + 1, pages: pages.length }))}</div></div>
    <div class="box">${body.join('')}</div>
  </div></div>`);
}
