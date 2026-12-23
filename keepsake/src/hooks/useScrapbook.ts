import {movePageSpread} from '../lib/spreads';
import {placeWaitingPhoto} from '../lib/photoInbox';
import {placePhoto} from '../lib/placePhoto';
import {
  paperSettings,
  unitAmount,
  isStickerFinish,
  type PaperSettings,
  type StickerFinish,
} from '../lib/materials';
import {isPaperStyle, type PaperStyle} from '../lib/stationery';
import {insertPhotoBatch, type ImportPhoto} from '../lib/photoBatch';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {ArchivePhoto} from '../types/app';
import type {
  CaptionElement,
  PageElement,
  PhotoElement,
  PhotoFrame,
  Scrapbook,
  StickerElement,
  StrokeElement,
} from '../types/scrapbook';
import {MAX_PHOTOS_PER_PAGE} from '../types/scrapbook';
import {LIMITS, bookPhotoCount, canAddPage} from '../lib/limits';
import {uid} from '../lib/id';
import {clamp} from '../lib/clamp';
import {nudgedPosition} from '../lib/pageCoordinates';
import {computeLayout, type LayoutPreset} from '../lib/layout';
import {thenNowPage} from '../lib/thenNow';
import {useApp, useSaveStatus} from '../store/appStore';
import {freeSpot} from '../lib/freeSpot';
import {photoRows} from '../lib/photoRows';

export interface ElementLocation {
  pageId: string;
  element: PageElement;
}

/**
 * Editor hook for the active book. Book data lives in the app store; this hook
 * owns the transient editor UI state (current spread, selection, active page)
 * and exposes the mutation API the scrapbook editor uses.
 */
export function useScrapbook() {
  const {activeBook, updateActiveBook, state} = useApp();
  const saveStatus = useSaveStatus();
  const book = activeBook;

  const [spread, setSpread] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [historyTick, setHistoryTick] = useState(0);

  const pastRef = useRef<Scrapbook[]>([]);
  const futureRef = useRef<Scrapbook[]>([]);
  const restoringRef = useRef(false);
  const burstRef = useRef(false);
  const bookRef = useRef(book);
  bookRef.current = book;

  const remember = useCallback((force = false) => {
    const current = bookRef.current;
    if (!current || restoringRef.current) return;
    if (!force && burstRef.current) return;
    pastRef.current = [...pastRef.current.slice(-39), current];
    futureRef.current = [];
    burstRef.current = true;
    window.setTimeout(() => {
      burstRef.current = false;
    }, 450);
    setHistoryTick(n => n + 1);
  }, []);

  const undo = useCallback(() => {
    const current = bookRef.current;
    const prev = pastRef.current.pop();
    if (!current || !prev) return;
    futureRef.current.push(current);
    restoringRef.current = true;
    // History covers pages and the waiting pile only; title, cover, playlist and links made since stay.
    updateActiveBook(cur => ({...cur, pages: prev.pages, pendingPhotoIds: prev.pendingPhotoIds}));
    burstRef.current = false;
    restoringRef.current = false;
    setSelectedId(null);
    setHistoryTick(n => n + 1);
  }, [updateActiveBook]);

  const redo = useCallback(() => {
    const current = bookRef.current;
    const next = futureRef.current.pop();
    if (!current || !next) return;
    pastRef.current.push(current);
    restoringRef.current = true;
    // History covers pages and the waiting pile only; title, cover, playlist and links made since stay.
    updateActiveBook(cur => ({...cur, pages: next.pages, pendingPhotoIds: next.pendingPhotoIds}));
    burstRef.current = false;
    restoringRef.current = false;
    setSelectedId(null);
    setHistoryTick(n => n + 1);
  }, [updateActiveBook]);

  const pages = useMemo(() => book?.pages ?? [], [book?.pages]);
  const spreadCount = Math.max(1, Math.ceil(pages.length / 2));
  const currentSpread = clamp(spread, 0, spreadCount - 1);
  const leftPage = pages[currentSpread * 2] ?? null;
  const rightPage = pages[currentSpread * 2 + 1] ?? null;

  // Preload photos so page turns don't flash empty frames.
  useEffect(() => {
    if (!book) return;
    for (const page of book.pages) {
      for (const el of page.elements) {
        if (el.type === 'photo') {
          const img = new Image();
          img.src = el.src;
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id]);

  const locate = useCallback(
    (elementId: string): ElementLocation | null => {
      for (const page of pages) {
        const element = page.elements.find(e => e.id === elementId);
        if (element) return {pageId: page.id, element};
      }
      return null;
    },
    [pages],
  );

  const mutatePageElements = useCallback(
    (pageId: string, fn: (els: PageElement[]) => PageElement[]) => {
      remember();
      updateActiveBook(b => ({
        ...b,
        pages: b.pages.map(p => (p.id === pageId ? {...p, elements: fn(p.elements)} : p)),
      }));
    },
    [updateActiveBook, remember],
  );

  const nextZ = (els: PageElement[]) => els.reduce((max, e) => Math.max(max, e.z), 0) + 1;
  const setStickerFinish = useCallback(
    (id: string, patch: {finish?: StickerFinish; finishStrength?: number}) => {
      const loc = locate(id);
      if (loc?.element.type !== 'sticker') return;
      const clean = {
        ...(isStickerFinish(patch.finish) ? {finish: patch.finish} : {}),
        ...(patch.finishStrength === undefined
          ? {}
          : {finishStrength: unitAmount(patch.finishStrength, 0.65)}),
      };
      remember(true);
      updateActiveBook(b => ({
        ...b,
        pages: b.pages.map(p =>
          p.id === loc.pageId
            ? {...p, elements: p.elements.map(e => (e.id === id ? {...e, ...clean} : e))}
            : p,
        ),
      }));
    },
    [locate, remember, updateActiveBook],
  );
  const setPaperMaterial = useCallback(
    (pageId: string, settings: PaperSettings | undefined) => {
      if (!bookRef.current?.pages.some(p => p.id === pageId)) return;
      remember(true);
      updateActiveBook(b => ({
        ...b,
        pages: b.pages.map(p =>
          p.id === pageId ? {...p, paper: settings ? paperSettings(settings) : undefined} : p,
        ),
      }));
    },
    [remember, updateActiveBook],
  );
  const setPagePaper = useCallback(
    (pageId: string, style: PaperStyle) => {
      if (
        !isPaperStyle(style) ||
        !bookRef.current?.pages.some(p => p.id === pageId && p.backgroundStyle !== style)
      )
        return;
      remember(true);
      updateActiveBook(b => ({
        ...b,
        pages: b.pages.map(p => (p.id === pageId ? {...p, backgroundStyle: style} : p)),
      }));
    },
    [remember, updateActiveBook],
  );

  const updateElement = useCallback(
    (elementId: string, patch: Partial<PageElement>) => {
      const loc = locate(elementId);
      if (!loc) return;
      mutatePageElements(loc.pageId, els =>
        els.map(e => (e.id === elementId ? ({...e, ...patch} as PageElement) : e)),
      );
    },
    [locate, mutatePageElements],
  );

  const addPhoto = useCallback(
    (pageId: string, src: string, photoId?: string) => {
      const page = pages.find(p => p.id === pageId);
      if (!page) return;
      const photoCount = page.elements.filter(e => e.type === 'photo').length;
      if (photoCount >= MAX_PHOTOS_PER_PAGE) return;
      if (bookRef.current && bookPhotoCount(bookRef.current) >= LIMITS.photosPerBook) return;
      const jitter = (photoCount % 3) * 6 - 6;
      const el: PhotoElement = {
        id: uid('el'),
        type: 'photo',
        src,
        photoId,
        x: clamp(48 + jitter, 20, 80),
        y: clamp(42 + jitter, 20, 70),
        w: 46,
        rotation: (photoCount % 2 === 0 ? -1 : 1) * (3 + photoCount),
        z: nextZ(page.elements),
        frame: 'polaroid',
      };
      mutatePageElements(pageId, els => [...els, el]);
      setSelectedId(el.id);
    },
    [pages, mutatePageElements],
  );

  /** Puts a photo in a clear space, on the open pages if there is one, and turns to it. False when the book is full. */
  const placePhotoNow = useCallback(
    (photo: Pick<ArchivePhoto, 'id' | 'src' | 'aspect'>) => {
      if (!bookRef.current) return false;
      const open = [leftPage?.id, rightPage?.id].filter(id => id !== undefined);
      const lookingAt = open.sort((a, b) => Number(b === activePageId) - Number(a === activePageId));
      const placed = placePhoto(bookRef.current, lookingAt, photo, state.archive);
      if (!placed) return false;
      remember(true);
      updateActiveBook(() => placed.book);
      setSpread(Math.floor(placed.index / 2));
      setActivePageId(placed.book.pages[placed.index].id);
      setSelectedId(placed.elementId);
      return true;
    },
    [remember, updateActiveBook, leftPage?.id, rightPage?.id, activePageId, state.archive],
  );
  const placePendingPhoto = useCallback(
    (pageId: string, photo: ArchivePhoto) => {
      if (!bookRef.current) return;
      const next = placeWaitingPhoto(bookRef.current, pageId, photo);
      if (next === bookRef.current) return;
      remember(true);
      updateActiveBook(b => placeWaitingPhoto(b, pageId, photo));
      setSelectedId(next.pages.find(p => p.id === pageId)?.elements.at(-1)?.id ?? null);
    },
    [remember, updateActiveBook],
  );
  const returnPendingPhoto = useCallback(
    (id: string) => {
      remember(true);
      updateActiveBook(b => ({...b, pendingPhotoIds: (b.pendingPhotoIds ?? []).filter(p => p !== id)}));
    },
    [remember, updateActiveBook],
  );
  const addCaption = useCallback(
    (pageId: string) => {
      const page = pages.find(p => p.id === pageId);
      if (!page) return;
      const el: CaptionElement = {
        id: uid('el'),
        type: 'caption',
        text: 'write something…',
        x: 50,
        y: 55,
        w: 60,
        rotation: -2,
        z: nextZ(page.elements),
        fontSize: 7,
        color: '#2c2418',
      };
      mutatePageElements(pageId, els => [...els, freeSpot(page, el)]);
      setSelectedId(el.id);
    },
    [pages, mutatePageElements],
  );

  const addSticker = useCallback(
    (pageId: string, glyph: string, at?: {x: number; y: number}) => {
      const page = pages.find(p => p.id === pageId);
      if (!page) return;
      const el: StickerElement = {
        id: uid('el'),
        type: 'sticker',
        glyph,
        x: 50,
        y: 50,
        w: 22,
        rotation: 0,
        z: nextZ(page.elements),
      };
      mutatePageElements(pageId, els => [
        ...els,
        at ? {...el, x: clamp(at.x, 2, 98), y: clamp(at.y, 2, 98)} : freeSpot(page, el),
      ]);
      setSelectedId(el.id);
    },
    [pages, mutatePageElements],
  );

  const addStroke = useCallback(
    (pageId: string, color: string, points: {x: number; y: number}[], width = 1.7) => {
      if (points.length < 2) return;
      const page = pages.find(p => p.id === pageId);
      if (!page) return;
      const xs = points.map(p => p.x);
      const ys = points.map(p => p.y);
      const el: StrokeElement = {
        id: uid('el'),
        type: 'stroke',
        color,
        width: clamp(width, 0.4, 4),
        points,
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2,
        w: Math.max(4, Math.max(...xs) - Math.min(...xs)),
        rotation: 0,
        z: nextZ(page.elements),
      };
      mutatePageElements(pageId, els => [...els, el]);
    },
    [pages, mutatePageElements],
  );

  const removeElement = useCallback(
    (elementId: string) => {
      const loc = locate(elementId);
      if (!loc) return;
      mutatePageElements(loc.pageId, els => els.filter(e => e.id !== elementId));
      setSelectedId(cur => (cur === elementId ? null : cur));
    },
    [locate, mutatePageElements],
  );

  const bringForward = useCallback(
    (elementId: string) => {
      const loc = locate(elementId);
      if (!loc) return;
      const page = pages.find(p => p.id === loc.pageId)!;
      updateElement(elementId, {z: nextZ(page.elements)});
    },
    [locate, pages, updateElement],
  );

  const sendBackward = useCallback(
    (elementId: string) => {
      const loc = locate(elementId);
      if (!loc) return;
      const page = pages.find(p => p.id === loc.pageId)!;
      const minZ = page.elements.reduce((m, e) => Math.min(m, e.z), Infinity);
      updateElement(elementId, {z: (Number.isFinite(minZ) ? minZ : 1) - 1});
    },
    [locate, pages, updateElement],
  );

  const rotateBy = useCallback(
    (elementId: string, deg: number) => {
      const loc = locate(elementId);
      if (loc) updateElement(elementId, {rotation: loc.element.rotation + deg});
    },
    [locate, updateElement],
  );

  const nudgeElement = useCallback(
    (elementId: string, delta: {x: number; y: number}) => {
      const loc = locate(elementId);
      if (!loc) return;
      const next = nudgedPosition(loc.element, delta);
      if (next.x !== loc.element.x || next.y !== loc.element.y) updateElement(elementId, next);
    },
    [locate, updateElement],
  );

  const scaleBy = useCallback(
    (elementId: string, factor: number) => {
      const loc = locate(elementId);
      if (loc) updateElement(elementId, {w: clamp(loc.element.w * factor, 6, 96)});
    },
    [locate, updateElement],
  );

  const setFrame = useCallback(
    (elementId: string, frame: PhotoFrame) => updateElement(elementId, {frame}),
    [updateElement],
  );

  const cycleFrame = useCallback(
    (elementId: string) => {
      const loc = locate(elementId);
      if (!loc || loc.element.type !== 'photo') return;
      const order: PhotoFrame[] = ['polaroid', 'tape', 'flush'];
      const idx = order.indexOf(loc.element.frame);
      setFrame(elementId, order[(idx + 1) % order.length]);
    },
    [locate, setFrame],
  );

  const arrangePage = useCallback(
    (pageId: string, preset: LayoutPreset) => {
      const page = pages.find(p => p.id === pageId);
      if (!page) return;
      if (preset === 'then-now') {
        const comparison = thenNowPage(page);
        if (!comparison) return false;
        mutatePageElements(pageId, () => comparison.elements);
        return true;
      }
      const photoCount = page.elements.filter(e => e.type === 'photo').length;
      const placements = computeLayout(preset, photoCount);
      if (preset === 'grid') {
        const arranged = photoRows(page, state.archive);
        if (!arranged) return false;
        mutatePageElements(pageId, () => arranged.elements);
        return true;
      }
      mutatePageElements(pageId, els => {
        let i = 0;
        return els.map(e => {
          if (e.type !== 'photo') return e;
          const p = placements[i++];
          return p ? {...e, x: p.x, y: p.y, w: p.w, rotation: p.rot} : e;
        });
      });
    },
    [pages, mutatePageElements, state.archive],
  );

  const addSpread = useCallback(() => {
    remember(true);
    updateActiveBook(b => ({
      ...b,
      pages: [...b.pages, {id: uid('page'), elements: []}, {id: uid('page'), elements: []}],
    }));
    setSpread(spreadCount);
    setSelectedId(null);
  }, [updateActiveBook, spreadCount, remember]);

  const addPage = useCallback(() => {
    if (bookRef.current && !canAddPage(bookRef.current)) return;
    const id = uid('page');
    remember(true);
    updateActiveBook(b => ({...b, pages: [...b.pages, {id, elements: []}]}));
    setSpread(Math.floor(pages.length / 2));
    setActivePageId(id);
    setSelectedId(null);
  }, [remember, updateActiveBook, pages.length]);
  const addPhotoBatch = useCallback(
    (targetId: string, photos: ImportPhoto[]) => {
      if (!bookRef.current) return;
      const result = insertPhotoBatch(bookRef.current, targetId, photos);
      remember(true);
      updateActiveBook(() => result.book);
      setSpread(Math.floor(result.index / 2));
      setActivePageId(result.firstPageId);
      setSelectedId(null);
    },
    [remember, updateActiveBook],
  );

  const deleteCurrentSpread = useCallback(() => {
    if (spreadCount <= 1) return;
    const start = currentSpread * 2;
    remember(true);
    updateActiveBook(b => ({
      ...b,
      pages: b.pages.filter((_, i) => i !== start && i !== start + 1),
    }));
    setSpread(s => Math.max(0, s - 1));
    setSelectedId(null);
  }, [updateActiveBook, spreadCount, currentSpread, remember]);

  const moveSpread = useCallback(
    (from: number, to: number) => {
      if (from === to || from < 0 || to < 0 || from >= spreadCount || to >= spreadCount) return;
      remember(true);
      updateActiveBook(b => ({...b, pages: movePageSpread(b.pages, from, to, uid('page'))}));
      setSpread(to);
      setSelectedId(null);
      setActivePageId(null);
    },
    [spreadCount, remember, updateActiveBook],
  );

  const goPrev = useCallback(() => {
    setSelectedId(null);
    setSpread(s => Math.max(0, s - 1));
  }, []);

  const goNext = useCallback(() => {
    setSelectedId(null);
    setSpread(s => Math.min(spreadCount - 1, s + 1));
  }, [spreadCount]);

  useEffect(() => {
    const ids = [leftPage?.id, rightPage?.id].filter(Boolean) as string[];
    if (ids.length && (!activePageId || !ids.includes(activePageId))) {
      setActivePageId(ids[0]);
    }
  }, [leftPage?.id, rightPage?.id, activePageId]);

  // Reset editor UI when the active book changes.
  useEffect(() => {
    setSpread(0);
    setSelectedId(null);
    setActivePageId(null);
    pastRef.current = [];
    futureRef.current = [];
    burstRef.current = false;
    setHistoryTick(n => n + 1);
  }, [book?.id]);

  const selected = useMemo(() => (selectedId ? locate(selectedId) : null), [selectedId, locate]);

  return {
    book: book as Scrapbook | null,
    pages,
    spread: currentSpread,
    setSpread,
    spreadCount,
    leftPage,
    rightPage,
    selectedId,
    selected,
    activePageId,
    saveStatus,
    setSelectedId,
    setActivePageId,
    updateElement,
    setPagePaper,
    setPaperMaterial,
    setStickerFinish,
    addPhoto,
    placePhotoNow,
    placePendingPhoto,
    returnPendingPhoto,
    addCaption,
    addSticker,
    addStroke,
    removeElement,
    bringForward,
    sendBackward,
    rotateBy,
    nudgeElement,
    scaleBy,
    cycleFrame,
    setFrame,
    arrangePage,
    addSpread,
    addPage,
    addPhotoBatch,
    deleteCurrentSpread,
    moveSpread,
    goPrev,
    goNext,
    undo,
    redo,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
    historyTick,
  };
}
