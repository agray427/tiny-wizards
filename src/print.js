import { catalogCard } from './catalog.js';
import { deckTokens } from './model.js';
import { cardHtml } from './card.js';
import { referenceCards } from './reference.js';
import { anyTargetKinds } from './words.js';
import { cardList } from './sheets.js';

export function gameCards(catalog, snapshot) {
  return Object.fromEntries(Object.keys(catalog).map((id) => [id, catalogCard(id, catalog, snapshot)]));
}

export function printList(decks, cards, settings, { decks: deckIds = null, copies = 'deck', tokens = true } = {}) {
  return cardList(decks, deckIds, { copies, tokens, tokensOf: (d) => deckTokens(d, cards), tokenCopies: settings.token_copies });
}

export function printItems({ list, views, decks, book, t, rules, iconUrl, copies = 'deck', reference = true }) {
  const anyTarget = anyTargetKinds(rules);
  const iconsOf = (ids) => new Set(ids.flatMap((id) => [views[id].typeIcon, ...views[id].keywords.map((k) => k.icon), ...views[id].abilities.map((a) => a.icon)]).filter(Boolean));
  const usesAnyTarget = (ids) => ids.some((id) => views[id].terms.some((x) => /^target: any_(other_)?target$/.test(x)));
  const usesSelf = (ids) => ids.some((id) => views[id].terms.some((x) => x.startsWith('self: ')));
  const helpers = (deck, color, ids) => referenceCards(book, t, { color, iconUrl, square: true, used: iconsOf(ids), anyTarget: usesAnyTarget(ids) ? anyTarget : null, self: usesSelf(ids) })
    .map((html, i) => ({ deck, name: `helper-${i + 1}`, html }));
  const items = [];
  if (reference && copies === 'one') items.push(...helpers('all', '', [...new Set(list.map((e) => e.id))]));
  let lastDeck = null;
  for (const e of list) {
    if (reference && copies !== 'one' && e.deck !== lastDeck) {
      const deck = decks.decks.find((d) => d.id === e.deck);
      items.push(...helpers(e.deck, deck.colors.length === 1 ? deck.colors[0] : '', list.filter((x) => x.deck === e.deck).map((x) => x.id)));
    }
    lastDeck = e.deck;
    items.push({ deck: e.deck, name: e.id, html: cardHtml(views[e.id], { iconUrl, square: true }) });
  }
  return items;
}

export function unmatchedWarnings(cards, views) {
  const out = [];
  for (const [id, v] of Object.entries(views)) for (const u of v.unmatched) out.push(`${cards[id].name}: "${u}" has no kid wording yet (shown as printed). Run: npm run kidify -- "${cards[id].name}"`);
  return [...new Set(out)];
}
