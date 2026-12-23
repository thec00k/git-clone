/*
 * First-visit welcome. Three short steps: what Keepsake is, the shelf (many scrapbooks, friends),
 * then the book on the desk, ending on "Add your first photo". Laid out like messenger.abeto's
 * bottom-of-scene dialogue.
 */
import type {HotspotId} from './hotspots';

export interface TourStep {
  id: string;
  /** Short label on the name plate: what this step is about. */
  speaker: string;
  text: string;
  focus?: HotspotId;
}

/** Session flags so the house does not welcome you again after wander-off. */
export const TOUR_DONE_KEY = 'ks-tour-done';
export const CURATOR_SESSION_KEY = 'ks-curator';

export function markTourFinished(): void {
  try {
    sessionStorage.setItem(TOUR_DONE_KEY, '1');
    sessionStorage.setItem(CURATOR_SESSION_KEY, '1');
  } catch {
    /* private mode */
  }
}

export function tourAlreadyFinished(completedTour = false): boolean {
  if (completedTour) return true;
  try {
    return sessionStorage.getItem(TOUR_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'hello',
    speaker: 'Welcome',
    text: 'Welcome to Keepsake, a room of your own for the memories and the people you cherish. Your photos become scrapbooks here.',
  },
  {
    id: 'shelf',
    speaker: 'Your shelf',
    text: 'Keep as many scrapbooks as you like on the shelf. Soon friends can stop by to leaf through them, and you can visit their rooms too.',
    focus: 'shelf',
  },
  {
    id: 'book',
    speaker: 'Your scrapbook',
    text: 'It all starts with the book on your desk. Add a photo, then make the page yours with stickers, drawings and a few words.',
    focus: 'book',
  },
];
