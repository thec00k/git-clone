import type {AppState} from '../types/app';

/** Where a photo can hang in the room: on the clothesline, or propped on the windowsill. */
export type HangSpot = 'line' | 'sill';
export const HANG_SLOTS: Record<HangSpot, number> = {line: 5, sill: 3};

/** The archive photo ids on show at a spot, one entry per peg; `null` is an empty peg. */
export function hungAt(state: AppState, spot: HangSpot): (string | null)[] {
  const saved = state.hungPhotos?.[spot] ?? [];
  return Array.from({length: HANG_SLOTS[spot]}, (_, i) => saved[i] ?? null);
}

/** Hang `photoId` on one peg, or take the photo down with `null`. The archive itself is never changed. */
export function setHungPhoto(
  state: AppState,
  spot: HangSpot,
  index: number,
  photoId: string | null,
): AppState {
  if (index < 0 || index >= HANG_SLOTS[spot]) return state;
  const next = hungAt(state, spot);
  next[index] = photoId;
  return {...state, hungPhotos: {line: hungAt(state, 'line'), sill: hungAt(state, 'sill'), [spot]: next}};
}

/**
 * Hang a photo on the first free peg, the clothesline before the windowsill. Returns `null` when every peg is
 * taken. A peg whose photo has since left the archive counts as free.
 */
export function hangPhoto(state: AppState, photoId: string): AppState | null {
  const inArchive = (id: string | null) => id !== null && state.archive.some(a => a.id === id);
  for (const spot of ['line', 'sill'] as const) {
    const index = hungAt(state, spot).findIndex(id => !inArchive(id));
    if (index >= 0) return setHungPhoto(state, spot, index, photoId);
  }
  return null;
}
