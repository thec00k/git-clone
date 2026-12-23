/*
 * App-level state for the 2.5D prototype: the whole "room" and its systems.
 * All of this is local (IndexedDB) for the prototype. Anything that would be a
 * server concern in production (accounts, real storage, multi-user, privacy
 * enforcement) is simulated locally and clearly labelled in the UI/docs.
 */
import type {Scrapbook, Visibility} from './scrapbook';

export const STICKY_NOTE_MAX = 20;

export interface Profile {
  foundPhotos?: boolean;
  lastFoundPhotosAt?: number;
  preserveOriginals?: boolean;
  displayName: string;
  allowFriendScrapbooks?: boolean;
}

export interface ArchiveTab {
  id: string;
  name: string;
}

export interface ArchivePhoto {
  ticket?: {event: string; venue: string; date: string; style: string; provenance: 'commemorative-template'};
  activity?: {lastMeaningfulAt?: number; dismissed?: boolean};
  original?: import('../lib/originalPhotos').OriginalPhoto;
  id: string;
  src: string;
  aspect: number;
  createdAt: number;
  /** archive tab ids this photo belongs to */
  categories: string[];
  favorite: boolean;
}

export type TimeMode = 'auto' | 'day' | 'dusk' | 'night';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
/** Which half of the year the room follows. "auto" is a best guess from the device's time zone. */
export type Hemisphere = 'north' | 'south';
export type HolidayId = 'valentines' | 'easter' | 'independence-day' | 'halloween' | 'christmas';
export type Weather = 'clear' | 'rain' | 'snow';

export type MusicProvider = 'ambient' | 'spotify' | 'lofi' | 'soundcloud';

export interface Environment {
  /** Optional artifact-case LEDs follow the CRT palette; old saves default on. */
  displayCaseLit?: boolean;
  cloudPalette?: 'multicolor' | 'crt' | 'off';
  capsuleFinish?: 'metal' | 'wood';
  memoryLighting?: boolean;
  soundGeography?: boolean;
  furniture?: import('../lib/furniture').RoomFurnitureChoices;
  roomTheme?: 'woodland' | 'beachfront' | 'cyberpunk' | 'sky-castle';
  roomQuality?: 'balanced' | 'high';
  /** Beachfront casements; old rooms default to open. */
  coastalWindowOpen?: boolean;
  timeMode: TimeMode;
  /**
   * The season the room is frozen at. Used only when `seasonMode` is "fixed";
   * otherwise the room follows the calendar (see src/lib/seasons.ts).
   */
  season: Season;
  /** Defaults to "auto": the room follows the date and the user's hemisphere. */
  seasonMode?: 'auto' | 'fixed';
  hemisphere?: 'auto' | Hemisphere;
  /** Holidays the user has switched off. All five are on by default. */
  holidaysOff?: HolidayId[];
  weather: Weather;
  lampOn: boolean;
  /** Ceiling fan light. On/off only — day, dusk, and night stay on the window. */
  ceilingOn: boolean;
  /** Warm LED strips under each bookshelf row. */
  shelfLit: boolean;
  musicOn: boolean;
  musicProvider: MusicProvider;
  soundCloudUrl?: string;
  entryMusic?: 'off' | 'mellow' | 'spotify' | 'soundcloud';
  crtColor?: 'blue' | 'green' | 'purple' | 'pink' | 'orange' | 'red' | 'coastal';
  volume: number; // 0..1
  ambienceVolume: number; // 0..1
  /** Hearth crackle in Woodland's fall and winter. Undefined means on. */
  fireplaceSound?: boolean;
  /** When the room was last tidied (ms). Drives cosmetic dust only. Missing means a freshly started clock. */
  tidiedAt?: number;
  /** When true, map pins cannot be dragged (click still opens edit). */
  pinsLocked: boolean;
}

/** Lights, weather, and hour the door's "tidy up" restores. Memories and decorations stay. */
export const TIDY_ROOM: Pick<
  Environment,
  'timeMode' | 'season' | 'weather' | 'lampOn' | 'ceilingOn' | 'shelfLit' | 'pinsLocked'
> = {
  timeMode: 'auto',
  season: 'autumn',
  weather: 'clear',
  lampOn: true,
  ceilingOn: true,
  shelfLit: true,
  pinsLocked: false,
};

export interface GuestEntry {
  deskCopy?: boolean;
  id: string;
  author: string;
  message: string;
  createdAt: number;
}

export interface PageNote {
  id: string;
  bookId: string;
  pageId: string;
  author: string;
  message: string;
  approved: boolean;
  createdAt: number;
}

/** Whose eyes are we previewing the room through (local "View as"). */
export type ViewAs = 'owner' | 'close' | 'friend' | 'public';

export interface MemoryPin {
  bookId?: string;
  pageId?: string;
  id: string;
  label: string;
  /** normalized 0..100 position on the illustrated map */
  x: number;
  y: number;
  caption: string;
  photoSrc?: string;
  createdAt: number;
}

/** A short fridge sticky left on a map photo. */
export const PIN_NOTE_MAX = 20;

export interface PinNote {
  id: string;
  pinId: string;
  author: string;
  message: string;
  createdAt: number;
}

/** Notable one-off events that feed achievement rules (part of the ledger). */
export interface Progress {
  printedToBook?: boolean;
  visitedAtNight: boolean;
  previewedAsVisitor: boolean;
  completedTour: boolean;
}

export interface AppState {
  timeCapsules?: import('../components/TimeCapsule').Capsule[];
  displayCaseScans?: Array<{id: string; title: string; modelSrc: string; shelf: number; slot: number}>;
  cardBinders?: import('../lib/cardBinders').CardBinder[];
  /** The card binder currently left on the writing desk. Omitted when a scrapbook or nothing is there. */
  deskBinderId?: string;
  /** Portable backup payload only; never hydrated into the normal room. */
  originalFiles?: Record<string, string>;
  framePhotoId?: string;
  /** Archive photo ids hung in the room, one entry per peg (`null` is an empty peg). The same in every room. */
  hungPhotos?: {line: (string | null)[]; sill: (string | null)[]};
  discoveries?: import('../lib/discoveries').DiscoveryState;
  achievementBaseline?: {elements: string[]; books: string[]; pins: string[]; guests: string[]};
  latestPrint?: {src: string; photoId?: string; printedAt: number};
  version: number;
  profile: Profile;
  books: Scrapbook[];
  activeBookId: string | null;
  archive: ArchivePhoto[];
  archiveTabs: ArchiveTab[];
  environment: Environment;
  ownedRoomThemes?: ('woodland' | 'beachfront' | 'cyberpunk' | 'sky-castle')[];
  roomDecor?: {
    owned: string[];
    sillItem?: string;
    posterItem?: string;
    neonCherry?: boolean;
    neonSign?: 'neon-cherries' | 'neon-heart' | null;
    /** Woodland wall mounts on display. Missing means none. */
    wallMounts?: ('mount-deer' | 'mount-bear')[];
    snakePaused?: boolean;
    layouts?: Partial<
      Record<
        'woodland' | 'beachfront' | 'cyberpunk' | 'sky-castle',
        {sillItem?: string; posterItem?: string; crtColor?: Environment['crtColor']}
      >
    >;
  };
  guestbook: GuestEntry[];
  notes: PageNote[];
  pinNotes: PinNote[];
  pins: MemoryPin[];
  achievements: string[]; // unlocked ids (completed)
  achievementsAt: Record<string, number>; // id -> unlocked timestamp (ledger)
  achievementsSeen: string[]; // ids whose reward has been presented
  progress: Progress; // recorded events used by rules
  receipts: Record<string, number>; // curated-RNG opportunity id -> last shown at
  /** Local drawer-shop currency. No real money. */
  stamps: number;
  /** Local calendar day (YYYY-MM-DD) the daily stamps were last granted. No streak is kept. */
  stampsClaimedOn?: string;
  /** Sticker pack ids the drawer has already sold you. Always includes everyday. */
  ownedStickerPacks: string[];
}

export interface AchievementDef {
  id: string;
  title: string;
  hint: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {id: 'correspondence', title: 'A Little Correspondence', hint: 'Keep a discovered letter.'},
  {id: 'between-lines', title: 'Between the Lines', hint: 'Read a note tucked among the books.'},
  {id: 'story-kept', title: 'A Story Kept', hint: 'Read the three letters of a woodland story.'},
  {
    id: 'printed-memory',
    title: 'From Here to There',
    hint: 'Print a photograph and place it in a scrapbook.',
  },
  {id: 'first-photo', title: 'First Light', hint: 'Place your first photograph.'},
  {id: 'full-spread', title: 'A Full Page', hint: 'Put several photos on one page.'},
  {id: 'wordsmith', title: 'In Your Own Hand', hint: 'Write a caption.'},
  {id: 'storyteller', title: 'Storyteller', hint: 'Write a few captions.'},
  {id: 'decorator', title: 'A Light Touch', hint: 'Add a sticker to a page.'},
  {id: 'collector', title: 'The Collector', hint: 'Keep a good many photographs.'},
  {id: 'librarian', title: 'The Librarian', hint: 'Keep more than one book.'},
  {id: 'cartographer', title: 'Cartographer', hint: 'Pin a memory to the map.'},
  {id: 'night-owl', title: 'Night Owl', hint: 'Visit the room after dark.'},
  {id: 'host', title: 'A Good Host', hint: 'Preview your room as a visitor.'},
  {id: 'keeper', title: 'Keeper of Days', hint: 'Sign the guest book.'},
];

export type {Visibility};
