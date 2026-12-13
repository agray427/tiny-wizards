import { el, iconUrl, imageSize } from './app.js';
import { cardView, cardHtml } from './src/card.js';

const clamp = (n) => Math.min(100, Math.max(0, n));
const round = (n) => Math.round(n * 10) / 10;

export function framer(box, { card, t, rules }) {
  const state = { card, t, focus: [50, 50], zoom: 1 };
  const ui = el(`<div class="stack">
    <div class="framer preview-card"></div>
    <label class="field"><span>Zoom</span><input type="range" min="1" max="3" step="0.01"></label>
    <div class="row"><button type="button" class="center">Center the picture</button><span class="muted small vals"></span></div>
  </div>`);
  box.replaceChildren(ui);
  const area = ui.querySelector('.framer');
  const range = ui.querySelector('input');
  range.value = state.zoom;

  async function draw() {
    const size = await imageSize(state.card.image.url);
    const view = cardView({ ...state.card, art: { ...state.card.art, focus: state.focus, zoom: state.zoom } }, { t: state.t, rules, artUrl: state.card.image.url, size });
    area.innerHTML = `${cardHtml(view, { iconUrl })}<span class="hint">Drag the picture</span>`;
    ui.querySelector('.vals').textContent = `${round(state.focus[0])}, ${round(state.focus[1])} · zoom ${state.zoom.toFixed(2)}`;
  }
  const target = () => area.querySelector('.tw-card .art-img');

  let drag = null;
  area.addEventListener('pointerdown', (e) => {
    const img = target();
    if (!img) return;
    const box = img.parentElement.getBoundingClientRect();
    const r = img.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, focus: [...state.focus], spanX: Math.max(1, r.width - box.width), spanY: Math.max(1, r.height - box.height), img };
    area.setPointerCapture(e.pointerId);
    area.querySelector('.hint')?.remove();
  });
  area.addEventListener('pointermove', (e) => {
    if (!drag) return;
    state.focus = [clamp(drag.focus[0] - ((e.clientX - drag.x) / drag.spanX) * 100), clamp(drag.focus[1] - ((e.clientY - drag.y) / drag.spanY) * 100)];
    const [x, y] = state.focus;
    Object.assign(drag.img.style, { left: `${x}%`, top: `${y}%`, transform: `translate(-${x}%,-${y}%)` });
    ui.querySelector('.vals').textContent = `${round(state.focus[0])}, ${round(state.focus[1])} · zoom ${state.zoom.toFixed(2)}`;
  });
  const end = () => { drag = null; };
  area.addEventListener('pointerup', end);
  area.addEventListener('pointercancel', end);
  range.oninput = () => { state.zoom = Number(range.value); draw(); };
  ui.querySelector('.center').onclick = () => { state.focus = [50, 50]; draw(); };

  const get = () => ({ focus: state.focus.map(round), zoom: Math.round(state.zoom * 100) / 100 });
  draw();
  return {
    get,
    async set(changes) {
      Object.assign(state, changes);
      if (changes.zoom !== undefined) range.value = state.zoom;
      await draw();
    },
  };
}
