import assert from 'node:assert/strict';
import { test } from 'node:test';

import { escape, placeOnShelf } from './board.ts';

test('the mark sits among its neighbors, never at an end', () => {
  assert.deepEqual(placeOnShelf(['a', 'b', 'c', 'd'], 'mark'), ['a', 'b', 'mark', 'c', 'd']);
});

test('text on the board cannot break the SVG', () => {
  assert.equal(escape('<a & "b">'), '&lt;a &amp; &quot;b&quot;>');
});
