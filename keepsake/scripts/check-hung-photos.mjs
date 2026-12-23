// Photos hung in the room (src/lib/hungPhotos.ts): which peg a photo takes, taking one down, and backups.
import assert from 'node:assert/strict';
import {HANG_SLOTS, hangPhoto, hungAt, setHungPhoto} from '../src/lib/hungPhotos.ts';
import {parseRoomBackup, serializeRoom} from '../src/lib/roomBackup.ts';

const photo = n => ({
  id: 'photo' + n,
  src: '/samples/test.jpg',
  aspect: 1,
  createdAt: 1,
  categories: [],
  favorite: false,
});
const seed = {
  version: 1,
  profile: {displayName: 'Test'},
  books: [],
  activeBookId: null,
  archive: [photo(1), photo(2), photo(3)],
  archiveTabs: [],
  pins: [],
  guestbook: [],
  notes: [],
  pinNotes: [],
  achievements: [],
  achievementsSeen: [],
  ownedStickerPacks: ['everyday'],
  stamps: 12,
  achievementsAt: {},
  receipts: {},
  progress: {visitedAtNight: false, previewedAsVisitor: false, completedTour: false},
  environment: {
    timeMode: 'day',
    season: 'autumn',
    weather: 'clear',
    musicProvider: 'ambient',
    lampOn: true,
    ceilingOn: true,
    shelfLit: true,
    musicOn: false,
    pinsLocked: false,
    volume: 0.5,
    ambienceVolume: 0.4,
    roomQuality: 'high',
  },
};
const ids = seed.archive.map(a => a.id);
assert.deepEqual(hungAt(seed, 'line'), [null, null, null, null, null], 'A new room has an empty line');

let room = hangPhoto(seed, ids[0]);
assert.deepEqual(
  hungAt(room, 'line'),
  [ids[0], null, null, null, null],
  'The first photo takes the first peg',
);
assert.deepEqual(room.archive, seed.archive, 'Hanging a photo leaves the archive alone');

room = setHungPhoto(room, 'sill', 1, ids[1]);
assert.deepEqual(hungAt(room, 'sill'), [null, ids[1], null], 'A chosen sill place is used');
assert.equal(hungAt(room, 'line')[0], ids[0], 'Changing the sill leaves the line alone');
assert.equal(
  setHungPhoto(room, 'line', HANG_SLOTS.line, ids[1]),
  room,
  'A peg that does not exist changes nothing',
);

room = setHungPhoto(room, 'line', 0, null);
assert.equal(hungAt(room, 'line')[0], null, 'A photo can be taken down');

let full = seed;
for (let i = 0; i < HANG_SLOTS.line + HANG_SLOTS.sill; i++) full = hangPhoto(full, ids[i % ids.length]);
assert.ok(
  hungAt(full, 'line').every(Boolean) && hungAt(full, 'sill').every(Boolean),
  'The line fills, then the sill',
);
assert.equal(hangPhoto(full, ids[0]), null, 'A full room says so instead of replacing a photo');

const gone = {...full, archive: full.archive.filter(a => a.id !== hungAt(full, 'line')[2])};
const reused = hangPhoto(gone, gone.archive[0].id);
assert.ok(reused, 'A peg whose photo left the archive is free again');

assert.deepEqual(
  parseRoomBackup(serializeRoom(full)).hungPhotos,
  full.hungPhotos,
  'Backups keep hung photos',
);
assert.throws(
  () => parseRoomBackup(serializeRoom({...seed, hungPhotos: {line: [1], sill: []}})),
  'A backup with a broken line is refused',
);
assert.throws(
  () =>
    parseRoomBackup(
      serializeRoom({...seed, hungPhotos: {line: Array(HANG_SLOTS.line + 1).fill(null), sill: []}}),
    ),
  'A backup with too many pegs is refused',
);
console.log('Hung photos take the first free peg, come down, and survive a backup.');
