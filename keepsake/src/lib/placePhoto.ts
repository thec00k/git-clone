import type {Scrapbook, Page, PageElement, PhotoElement} from '../types/scrapbook';
import {MAX_PHOTOS_PER_PAGE} from '../types/scrapbook.ts';
import type {ArchivePhoto} from '../types/app';
import {uid} from './id.ts';
import {findSpot} from './freeSpot.ts';
import {LIMITS, bookPhotoCount, canAddPage} from './limits.ts';

/** Largest first: a photo shrinks to fit a gap before it moves on to another page. */
const WIDTHS = [42, 34, 27];

/**
 * Puts a photo straight onto a page, in a clear space. Tries the pages the person is looking at (in the order given),
 * then the rest of the book, then a new page at the end. The title page is left alone. Never covers what is already there. Null when the book is full.
 */
export function placePhoto(
  book: Scrapbook,
  lookingAt: string[],
  photo: Pick<ArchivePhoto, 'id' | 'src' | 'aspect'>,
  archive: ArchivePhoto[] = [],
): {book: Scrapbook; index: number; elementId: string} | null {
  if (bookPhotoCount(book) >= LIMITS.photosPerBook) return null;
  const aspects = new Map(archive.map(p => [p.id, p.aspect]));
  const aspectOf = (e: PhotoElement) =>
    e.cropAspect ?? (e.photoId === photo.id ? photo.aspect : aspects.get(e.photoId ?? ''));
  const element = (page: Page, w: number): PhotoElement => ({
    id: uid('el'),
    type: 'photo',
    src: photo.src,
    photoId: photo.id,
    x: 50,
    y: 45,
    w,
    rotation: 0,
    z: page.elements.reduce((n, e) => Math.max(n, e.z), 0) + 1,
    frame: 'polaroid',
  });
  const put = (pages: Page[], index: number, el: PageElement) => ({
    book: {
      ...book,
      pendingPhotoIds: book.pendingPhotoIds?.filter(id => id !== photo.id),
      pages: pages.map((p, i) => (i === index ? {...p, elements: [...p.elements, el]} : p)),
    },
    index,
    elementId: el.id,
  });
  const first = lookingAt.map(id => book.pages.findIndex(p => p.id === id)).filter(i => i >= 0);
  for (const index of new Set([...first, ...book.pages.keys()])) {
    const page = book.pages[index];
    if (page.titlePage || page.elements.filter(e => e.type === 'photo').length >= MAX_PHOTOS_PER_PAGE)
      continue;
    for (const w of WIDTHS) {
      const el = element(page, w);
      const spot = findSpot(page, el, aspectOf);
      if (!spot.cost) return put(book.pages, index, {...el, x: spot.x, y: spot.y});
    }
  }
  if (!canAddPage(book)) return null;
  const page: Page = {id: uid('page'), elements: []};
  return put([...book.pages, page], book.pages.length, element(page, WIDTHS[0]));
}
