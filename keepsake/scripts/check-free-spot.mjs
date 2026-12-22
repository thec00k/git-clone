// New stickers, captions and photos land in the emptiest nearby spot (src/lib/freeSpot.ts).
import assert from 'node:assert/strict';
import {freeSpot} from '../src/lib/freeSpot.ts';
const sticker = (id, x, y) => ({id, type: 'sticker', x, y, w: 14, rotation: 0, z: 1});
const page = elements => ({id: 'p', elements});
const usual = sticker('new', 50, 50);
assert.deepEqual(freeSpot(page([]), usual), usual, 'An empty page keeps the usual spot');
const moved = freeSpot(page([sticker('old', 50, 50)]), usual);
assert.ok(Math.hypot(moved.x - 50, moved.y - 50) > 9, 'A taken spot is avoided');
assert.ok(moved.x > 5 && moved.x < 95 && moved.y > 5 && moved.y < 95, 'The new spot stays on the page');
console.log('New page items keep clear of what is already there.');
