export const PAPERS = {
  letter: { w: 215.9, h: 279.4, cols: 3, rows: 3, label: 'US Letter, 9 per page' },
  a4: { w: 210, h: 297, cols: 3, rows: 3, label: 'A4, 9 per page' },
  card: { w: 69, h: 94, cols: 1, rows: 1, bleed: 3, label: 'One card per page with 3 mm bleed (print shops)' },
};
export const CARD = { w: 63, h: 88 };

export function layout(paperKey, { bleed = 1 } = {}) {
  const p = PAPERS[paperKey];
  const cw = CARD.w + 2 * bleed, ch = CARD.h + 2 * bleed;
  const left = (p.w - p.cols * cw) / 2, top = (p.h - p.rows * ch) / 2;
  const slots = [];
  for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) slots.push({ x: left + c * cw + bleed, y: top + r * ch + bleed });
  return { ...p, bleed, cw, ch, left, top, slots };
}

export function sheetCss(paperKey, { bleed = 1 } = {}) {
  const p = PAPERS[paperKey];
  const L = layout(paperKey, { bleed });
  return `
@page { size: ${p.w}mm ${p.h}mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
.tw-page, .tw-page * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.tw-page { position: relative; width: ${p.w}mm; height: ${p.h}mm; overflow: hidden; break-after: page; page-break-after: always; }
.tw-page:last-child { break-after: auto; page-break-after: auto; }
.tw-grid { position: absolute; display: grid; grid-template-columns: repeat(${p.cols}, ${L.cw}mm); grid-auto-rows: ${L.ch}mm; left: ${L.left}mm; top: ${L.top}mm; }
.tw-cell { background: #08080a; display: flex; align-items: center; justify-content: center; }
.tw-cell .tw-card, .tw-grid .tw-card { width: ${CARD.w}mm; }
.tw-bleed { position: absolute; inset: 0; background: #08080a; display: flex; align-items: center; justify-content: center; }
.tw-bleed .tw-card { width: ${CARD.w}mm; }
.tw-cut { position: absolute; background: #777; box-shadow: inset 0 0 0 1mm #777; }
`;
}

function trimLines(L) {
  const xs = new Set(), ys = new Set();
  for (let c = 0; c < L.cols; c++) { xs.add(L.left + c * L.cw + L.bleed); xs.add(L.left + c * L.cw + L.bleed + CARD.w); }
  for (let r = 0; r < L.rows; r++) { ys.add(L.top + r * L.ch + L.bleed); ys.add(L.top + r * L.ch + L.bleed + CARD.h); }
  return { xs: [...xs], ys: [...ys] };
}

function cutMarks(L) {
  const { xs, ys } = trimLines(L);
  const gap = 0.8;
  const lenY = Math.max(0, Math.min(5, L.top - gap - 0.5)), lenX = Math.max(0, Math.min(5, L.left - gap - 0.5));
  const out = [];
  const bottom = L.top + L.rows * L.ch, right = L.left + L.cols * L.cw;
  for (const x of xs) {
    if (!lenY) break;
    out.push(`<i class="tw-cut" style="left:${x - 0.1}mm;top:${L.top - gap - lenY}mm;width:.2mm;height:${lenY}mm"></i>`);
    out.push(`<i class="tw-cut" style="left:${x - 0.1}mm;top:${bottom + gap}mm;width:.2mm;height:${lenY}mm"></i>`);
  }
  for (const y of ys) {
    if (!lenX) break;
    out.push(`<i class="tw-cut" style="top:${y - 0.1}mm;left:${L.left - gap - lenX}mm;height:.2mm;width:${lenX}mm"></i>`);
    out.push(`<i class="tw-cut" style="top:${y - 0.1}mm;left:${right + gap}mm;height:.2mm;width:${lenX}mm"></i>`);
  }
  return out.join('');
}

export function pagesHtml(cardsHtml, paperKey, { marks = true, bleed = 1 } = {}) {
  const p = PAPERS[paperKey];
  if (p.bleed) return cardsHtml.map((c) => `<section class="tw-page"><div class="tw-bleed">${c}</div></section>`).join('\n');
  const L = layout(paperKey, { bleed });
  const per = p.cols * p.rows, pages = [];
  for (let i = 0; i < cardsHtml.length; i += per) {
    const cells = cardsHtml.slice(i, i + per).map((c) => `<div class="tw-cell">${c}</div>`).join('');
    pages.push(`<section class="tw-page">${marks ? cutMarks(L) : ''}<div class="tw-grid">${cells}</div></section>`);
  }
  return pages.join('\n');
}

export function cardList(decksJson, deckIds, { copies = 'deck', tokens = true, tokensOf = () => [], tokenCopies = 10 } = {}) {
  const out = [];
  for (const d of decksJson.decks) {
    if (deckIds && !deckIds.includes(d.id)) continue;
    const entries = [...d.cards, ...(tokens ? tokensOf(d).map((id) => ({ id, count: tokenCopies })) : [])];
    for (const e of entries) for (let i = 0; i < (copies === 'one' ? 1 : e.count); i++) out.push({ deck: d.id, ...e });
  }
  return out;
}
