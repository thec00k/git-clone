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

// A chosen photo goes straight onto a page, in a clear space (src/lib/placePhoto.ts).
import {placePhoto} from '../src/lib/placePhoto.ts';
const shot = {id: 'shot', src: 'shot.webp', aspect: 1};
const old = (id, x, y, w = 42) => ({
  id,
  type: 'photo',
  src: 's',
  x,
  y,
  w,
  rotation: 0,
  z: 1,
  frame: 'polaroid',
});
const book = pages => ({
  id: 'b',
  pendingPhotoIds: ['shot'],
  pages: pages.map((elements, i) => ({id: `p${i}`, elements})),
});
const place = (pages, ...lookingAt) => placePhoto(book(pages), lookingAt, shot);
const first = place([[], []], 'p1', 'p0');
assert.equal(first.index, 1, 'The page in use comes first');
assert.equal(first.book.pages[1].elements[0].id, first.elementId);
assert.deepEqual(first.book.pendingPhotoIds, [], 'A placed photo stops waiting');
const caption = {id: 'c', type: 'caption', text: 'Hi', fontSize: 6, x: 50, y: 45, w: 40, rotation: 0, z: 1};
const beside = place([[caption]], 'p0').book.pages[0].elements[1];
assert.ok(Math.hypot(beside.x - 50, beside.y - 45) > 5, 'A caption is not covered');
const full = Array.from({length: 6}, (_, i) => old(`f${i}`, 10 + i, 10, 8));
assert.equal(place([full, []], 'p0').index, 1, 'A page with six photos is passed over');
assert.equal(place([[old('big', 50, 50, 98)]], 'p0').index, 1, 'With no room anywhere, a page is added');
const titled = book([[], []]);
titled.pages[0].titlePage = true;
assert.equal(placePhoto(titled, ['p0'], shot).index, 1, 'The title page keeps its title');
const forty = Array.from({length: 40}, (_, i) => old(`n${i}`, 50, 50, 8));
assert.equal(place([forty, []], 'p1'), null, 'A full book says so');
console.log('Photos go onto the page in use without covering anything.');
