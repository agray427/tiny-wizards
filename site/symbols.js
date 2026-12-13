import { el, esc } from './app.js';
import { SYMBOLS, symbolsHtml } from './src/symbols.js';

export function symbolGuide() {
  const rows = SYMBOLS.map((s) => `<tr><td><code>${esc(s.syntax)}</code></td><td class="tw-card sym">${(s.examples || [s.syntax]).map(symbolsHtml).join(' ')}</td><td>${esc(s.meaning)}</td></tr>`).join('');
  return el(`<details class="guide">
    <summary>How to write symbols</summary>
    <p class="muted small">Write a symbol in curly brackets, the same way Magic's own text does, and the card draws Magic's symbol for it. <code>{T}: get {G}.</code> prints the tap and green mana symbols. Anything in curly brackets that isn't on this list prints as you typed it.</p>
    <table class="symbol-table"><thead><tr><th>Write</th><th>Prints</th><th>Means</th></tr></thead><tbody>${rows}</tbody></table>
  </details>`);
}
