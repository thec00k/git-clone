import {STICKER_GLYPHS} from '../types/scrapbook';

/** Sticker packs. Every pack is in the scrapbook's sticker tray; `ownedStickerPacks` is only kept in saved rooms. */

export interface StickerPack {
  id: string;
  title: string;
  blurb: string;
  glyphs: readonly string[];
}

export const EVERYDAY_PACK_ID = 'everyday';

export const STICKER_PACKS: StickerPack[] = [
  {
    id: EVERYDAY_PACK_ID,
    title: 'Everyday',
    blurb: 'The tin that already lives in the drawer.',
    glyphs: STICKER_GLYPHS,
  },
  {
    id: 'keepsake-field',
    title: 'Woodland keepsakes',
    blurb: 'Original paper-cut leaves, a moth and the cup beside your book.',
    glyphs: ['keepsake:oak-leaf', 'keepsake:toadstool', 'keepsake:moth', 'keepsake:teacup', 'keepsake:acorn'],
  },
  {
    id: 'keepsake-tide',
    title: 'Tide-pool keepsakes',
    blurb: 'Original conch, sea glass, sailboat and ocean postmark illustrations.',
    glyphs: [
      'keepsake:conch',
      'keepsake:sailboat',
      'keepsake:sea-glass',
      'keepsake:tidal-postmark',
      'keepsake:beach-umbrella',
    ],
  },
  {
    id: 'keepsake-city',
    title: 'City afterglow keepsakes',
    blurb: 'A neon cat, mixtape, ramen, rainy window and pocket arcade.',
    glyphs: [
      'keepsake:neon-cat',
      'keepsake:city-cassette',
      'keepsake:ramen',
      'keepsake:city-window',
      'keepsake:arcade',
    ],
  },
  {
    id: 'keepsake-snow',
    title: 'Snowy mountain keepsakes',
    blurb: 'A cabin, wool mittens, alpine peaks, pinecone and warm cocoa.',
    glyphs: [
      'keepsake:snow-cabin',
      'keepsake:mittens',
      'keepsake:mountain',
      'keepsake:pinecone',
      'keepsake:cocoa',
    ],
  },
  {
    id: 'keepsake-storm',
    title: 'Lighthouse keepsakes',
    blurb: 'A lighthouse, lantern, compass, passing storm and bottled message.',
    glyphs: [
      'keepsake:lighthouse',
      'keepsake:storm-lantern',
      'keepsake:compass',
      'keepsake:storm-cloud',
      'keepsake:message-bottle',
    ],
  },
  {
    id: 'garden',
    title: 'Garden cuttings',
    blurb: 'Pressed petals and a little dirt under the nails.',
    glyphs: ['🌸', '🌿', '🍃', '🌷', '🌼', '🦋', '🍄', '🪴'],
  },
  {
    id: 'post',
    title: 'Post office',
    blurb: 'Wax, twine, and things that still arrive by hand.',
    glyphs: ['✉️', '📦', '🎀', '🏷️', '📌', '📎', '💌', '📮'],
  },
  {
    id: 'night',
    title: 'After dark',
    blurb: 'The hour the lamp is the only honest light.',
    glyphs: ['🌙', '✨', '🕯️', '🦇', '🦉', '🌌', '⭐', '🛌'],
  },
  {
    id: 'travel',
    title: 'Ticket stubs',
    blurb: 'Maps folded wrong and kept anyway.',
    glyphs: ['🚂', '🗺️', '🧭', '🧳', '🚲', '⛵', '🗽', '🎫'],
  },
  {
    id: 'kitchen',
    title: 'Sunday kitchen',
    blurb: 'Butter on the counter, something in the oven.',
    glyphs: ['🥐', '🫖', '🍯', '🧁', '🧀', '🥖', '🍓', '🥄'],
  },
];

export {STARTING_STAMPS} from './stamps';
