import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout, CARD } from '../src/sheets.js';

for (const paper of ['letter', 'a4']) {
  test(`${paper}: nine cards with 1 mm bleed fit on the page`, () => {
    const L = layout(paper, { bleed: 1 });
    assert.equal(L.slots.length, 9);
    assert.ok(L.left > 3 && L.top > 3, `margins ${L.left} x ${L.top}`);
    assert.equal(L.cw, CARD.w + 2);
    assert.equal(L.slots[1].x - L.slots[0].x - CARD.w, 2);
  });
}
