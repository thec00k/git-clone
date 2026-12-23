import type {AppState} from '../types/app';

type RoomTheme = NonNullable<AppState['environment']['roomTheme']>;

/** Still written into saved rooms as `ownedStickerPacks`; nothing reads it to choose stickers any more. */
export const EVERYDAY_PACK_ID = 'everyday';

/**
 * The sticker tray for each room, in the order shown. All are drawn in DieCutSticker.
 * Emoji stickers and the old neon, snow and lighthouse sets are no longer offered, but pages that
 * already use them still draw them (see StickerSurface and RoomThemeSticker).
 */
export const ROOM_STICKERS: Record<RoomTheme, readonly string[]> = {
  woodland: [
    'keepsake:woodland-fox',
    'keepsake:woodland-robin',
    'keepsake:woodland-posy',
    'keepsake:oak-leaf',
    'keepsake:toadstool',
    'keepsake:moth',
    'keepsake:teacup',
    'keepsake:acorn',
  ],
  beachfront: [
    'keepsake:conch',
    'keepsake:sailboat',
    'keepsake:sea-glass',
    'keepsake:tidal-postmark',
    'keepsake:beach-umbrella',
    'keepsake:beach-starfish',
    'keepsake:beach-popsicle',
    'keepsake:beach-crab',
  ],
  cyberpunk: [
    'keepsake:neon-ramen-sign',
    'keepsake:neon-mixtape',
    'keepsake:neon-handheld',
    'keepsake:neon-floppy',
    'keepsake:neon-pixel-cat',
    'keepsake:neon-saturn',
  ],
  'sky-castle': [
    'keepsake:sky-cloud-castle',
    'keepsake:sky-winged-key',
    'keepsake:sky-moon-swing',
    'keepsake:sky-balloon',
    'keepsake:sky-feather',
    'keepsake:sky-halo-star',
  ],
};

export {STARTING_STAMPS} from './stamps';
