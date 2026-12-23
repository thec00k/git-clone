import {WaitingPhotos} from './WaitingPhotos';
import {PhotoImportDialog} from './PhotoImportDialog';
import '../photoStacks.css';
import {PaperControls} from './MaterialControls';
import {PAPER_STYLES, type PaperStyle} from '../lib/stationery';
import {MAX_PHOTOS_PER_PAGE} from '../types/scrapbook';
import {SpreadOverview} from './SpreadOverview';
import {useEffect, useRef, useState} from 'react';
import {useFocusTrap} from '../hooks/useFocusTrap';
import {
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  ImagePlus,
  Keyboard,
  LayoutGrid,
  Lock,
  Plus,
  Printer,
  Redo2,
  Smile,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import {playPageTurn} from '../lib/audio';
import {useScrapbook} from '../hooks/useScrapbook';
import {useApp} from '../store/appStore';
import {useNav} from '../store/nav';
import {loadImageFile} from '../lib/image';
import {canSee, VIEW_AS_LABEL} from '../lib/permissions';
import type {LayoutPreset} from '../lib/layout';
import {MemoryTrails} from './MemoryTrails';
import {StickerTray} from './StickerTray';
import {RoomFrame} from './RoomFrame';
import {Spread} from './Spread';
import {PageFlip, SnapshotPrefetch} from './PageFlip';
import {SelectionToolbar} from './SelectionToolbar';
import {SaveIndicator} from './SaveIndicator';
import {PrintView} from './PrintView';
import {NotesPanel} from './NotesPanel';
import {BookIdentityEditor} from './BookIdentityEditor';
import {HomeChip} from './views/ViewShell';
import {DeskClutter} from './DeskClutter';
import type {ComponentType, ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {ignorePageKey} from '../lib/keyTargets';
import {nudgeDelta} from '../lib/pageCoordinates';

export function BookView({
  frame: Frame = RoomFrame,
  onClose,
  onCover,
  portalTarget,
}: {
  frame?: ComponentType<{header?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string}>;
  onClose?: () => void;
  /** Closes the book to its cover, where the title and leather are changed. Without it they open in a tray. */
  onCover?: () => void;
  portalTarget?: HTMLElement | null;
} = {}) {
  const overlay = (content: ReactNode) => (portalTarget ? createPortal(content, portalTarget) : content);
  const sb = useScrapbook();
  const {addArchivePhoto, renameBook, setBookCover, state} = useApp();
  const extraStickers = [
    ...(state.roomDecor?.owned.includes('fern-stamp') ? ['keepsake:fern-stamp'] : []),
    ...new Set(
      discoveryState(state)
        .entries.filter(e => e.reward && e.keptAt)
        .map(e => REWARDS[e.reward!].glyph),
    ),
  ];
  const {
    viewAs,
    isVisitor,
    setPrinterOpen,
    printerOpen,
    bookPageId,
    setBookPageId,
    addPhotoNext,
    setAddPhotoNext,
  } = useNav();
  useEffect(() => {
    if (!bookPageId) return;
    const index = sb.pages.findIndex(p => p.id === bookPageId);
    if (index >= 0) {
      sb.setSpread(Math.floor(index / 2));
      sb.setActivePageId(bookPageId);
    }
    setBookPageId(null);
  }, [bookPageId, sb.pages, sb.setSpread, sb.setActivePageId, setBookPageId]);
  const [turn, setTurn] = useState<{dir: 'next' | 'prev'} | null>(null);
  // One toolbar tray and one dialog at a time. Sticky notes and the drawing ink are separate toggles.
  const [tray, setTray] = useState<'none' | 'cover' | 'presets' | 'stickers'>(
    sb.book?.title === 'New book' ? 'cover' : 'none',
  );
  const toggleTray = (next: 'cover' | 'presets' | 'stickers') => setTray(t => (t === next ? 'none' : next));
  const [dialog, setDialog] = useState<'keys' | 'print' | 'photos' | null>(addPhotoNext ? 'photos' : null);
  useEffect(() => setAddPhotoNext(false), [setAddPhotoNext]);
  const [moreOpen, setMoreOpen] = useState(false);
  const closeDialog = () => setDialog(null);
  const [arrangeNote, setArrangeNote] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [drawInk, setDrawInk] = useState<string | null>(null);
  const [drawWidth, setDrawWidth] = useState(1.7);
  const turningRef = useRef(false);

  const targetPageId =
    sb.activePageId && [sb.leftPage?.id, sb.rightPage?.id].includes(sb.activePageId)
      ? sb.activePageId
      : (sb.leftPage?.id ?? sb.rightPage?.id ?? null);
  const canView = sb.book
    ? canSee(sb.book.visibility, viewAs, state.profile.allowFriendScrapbooks === true)
    : true;

  async function handleReplace(id: string, file: File) {
    try {
      const image = await loadImageFile(file, state.profile.preserveOriginals !== false);
      const photoId = addArchivePhoto(image.src, image.aspect, [], image.original);
      sb.updateElement(id, {src: image.src, photoId});
    } catch {
      /* ignore */
    }
  }

  const applyPreset = (preset: LayoutPreset) => {
    const hasPhotos = (id: string | null | undefined) =>
      !!id && !!sb.pages.find(p => p.id === id)?.elements.some(e => e.type === 'photo');
    let pid = targetPageId;
    if (!hasPhotos(pid)) pid = [sb.leftPage, sb.rightPage].find(p => hasPhotos(p?.id))?.id ?? pid;
    if (pid) {
      const ok = sb.arrangePage(pid, preset);
      setArrangeNote(
        preset === 'then-now'
          ? ok === false
            ? 'Then & Now needs a non-title page with exactly two photos and no other decorations or writing.'
            : 'Then & Now arranged. Edit the captions to add dates or context. Undo restores the previous layout.'
          : ok === false
            ? 'Not enough clear space. Move writing or use a fresh page, then try again.'
            : 'Photos aligned in two columns. Undo restores your previous arrangement.',
      );
    }
    setTray('none');
  };

  const requestTurn = (dir: 'next' | 'prev') => {
    if (turningRef.current) return;
    sb.setSelectedId(null);
    if (dir === 'next' && sb.spread >= sb.spreadCount - 1) return;
    if (dir === 'prev' && sb.spread <= 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (dir === 'next') sb.goNext();
      else sb.goPrev();
      return;
    }
    turningRef.current = true;
    playPageTurn(state.environment.ambienceVolume);
    setTurn({dir});
  };

  const finishTurn = () => {
    if (!turningRef.current) return;
    turningRef.current = false;
    if (turn?.dir === 'next') sb.goNext();
    else if (turn?.dir === 'prev') sb.goPrev();
    setTurn(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (dialog || printerOpen || showNotes) return;
      if (ignorePageKey(e) || t?.closest('[role="dialog"]')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!isVisitor && !turn && mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) sb.redo();
        else sb.undo();
        return;
      }
      if (!isVisitor && !turn && mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        sb.redo();
        return;
      }
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setDialog('keys');
        return;
      }
      const nudge = !mod && !e.altKey ? nudgeDelta(e.key, e.shiftKey) : null;
      if (nudge && !isVisitor && !turn && sb.selectedId) {
        e.preventDefault();
        sb.nudgeElement(sb.selectedId, nudge);
        return;
      }
      // The same moves as the handles on the selected piece, for the keyboard.
      if (!mod && !isVisitor && !turn && sb.selectedId && '[]+=-'.includes(e.key)) {
        e.preventDefault();
        if (e.key === '[' || e.key === ']') sb.rotateBy(sb.selectedId, e.key === '[' ? -5 : 5);
        else sb.scaleBy(sb.selectedId, e.key === '-' ? 1 / 1.12 : 1.12);
        return;
      }
      if (e.key === 'ArrowLeft') requestTurn('prev');
      else if (e.key === 'ArrowRight') requestTurn('next');
      else if (!isVisitor && (e.key === 'Delete' || e.key === 'Backspace') && sb.selectedId) {
        e.preventDefault();
        sb.removeElement(sb.selectedId);
      } else if (e.key === 'Escape') {
        sb.setSelectedId(null);
        setDrawInk(null);
        setTray('none');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const otherIdx = turn ? (turn.dir === 'next' ? sb.spread + 1 : sb.spread - 1) : sb.spread;
  const otherL = sb.pages[otherIdx * 2] ?? null;
  const otherR = sb.pages[otherIdx * 2 + 1] ?? null;

  if (!sb.book) {
    return (
      <RoomFrame header={<HomeChip />}>
        <div className="flex flex-1 items-center justify-center text-paper/60">No book open.</div>
      </RoomFrame>
    );
  }

  if (!canView) {
    return (
      <RoomFrame header={<HomeChip />}>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-paper/70">
          <Lock size={28} />
          <p>This book is private.</p>
          <p className="text-sm text-paper/50">Viewing as {VIEW_AS_LABEL[viewAs]}.</p>
        </div>
      </RoomFrame>
    );
  }

  return (
    <Frame
      className="ks-room--desk-top"
      header={
        <>
          <div className="flex items-center gap-3">
            {onClose ? (
              <button className="ks-chip" aria-label="Close book" onClick={onClose}>
                <BookMarked size={16} /> <span className="ks-wide-word">Close book</span>
              </button>
            ) : (
              <HomeChip />
            )}
            <div className="ks-editor-title leading-tight">
              <p className="font-display font-semibold text-ink">{sb.book.title}</p>
              <p className="ks-caption text-ink/70" style={{fontSize: '1.1rem'}}>
                {sb.book.subtitle}
              </p>
            </div>
          </div>

          <div className="ks-book-progress">
            <span className="min-w-14 text-center text-sm text-ink/70" aria-live="polite">
              <span className="ks-wide-word">Spread</span> {sb.spread + 1} of {sb.spreadCount}
            </span>
          </div>

          <button
            className="ks-chip ks-editor-more-toggle"
            aria-label="More book options"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
          >
            <Ellipsis size={18} />
          </button>
          <div className="ks-editor-more" data-open={moreOpen}>
            {!isVisitor && (
              <button
                className="ks-chip"
                aria-label="Edit cover and title page"
                title="Cover & title page"
                aria-expanded={tray === 'cover'}
                onClick={() => {
                  setMoreOpen(false);
                  if (onCover) onCover();
                  else toggleTray('cover');
                }}
              >
                <BookMarked size={16} /> Cover & title
              </button>
            )}
            <button
              className="ks-chip ks-keys-button"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              onClick={() => setDialog('keys')}
            >
              <Keyboard size={16} />
            </button>
            <button
              className={`ks-chip ks-notes-toggle${showNotes ? ' is-on' : ''}`}
              aria-label="Friends' sticky notes"
              aria-pressed={showNotes}
              aria-controls={showNotes ? 'ks-spread-notes' : undefined}
              title={showNotes ? 'Hide sticky notes' : 'Show sticky notes'}
              onClick={() => {
                setMoreOpen(false);
                setShowNotes(v => !v);
              }}
            >
              <StickyNote size={16} /> <span>Notes {showNotes ? 'on' : 'off'}</span>
            </button>
            <button
              className="ks-chip"
              aria-label="Export or print this book"
              title="Export / print book"
              onClick={() => {
                setMoreOpen(false);
                setDialog('print');
              }}
            >
              <Printer size={16} /> <span className="ks-narrow-word">Print or export</span>
            </button>
            <div className="hidden items-center gap-3 sm:flex">
              {isVisitor ? (
                <span className="rounded-full bg-accent/20 px-3 py-1 text-sm text-accent-fg">
                  Viewing as {VIEW_AS_LABEL[viewAs]}
                </span>
              ) : (
                <SaveIndicator status={sb.saveStatus} />
              )}
            </div>
          </div>
        </>
      }
      footer={
        isVisitor ? null : (
          <div className="ks-editor-dock">
            {tray === 'cover' && sb.book && (
              <div className="ks-panel ks-cover-editor p-4">
                <div className="flex justify-between mb-2">
                  <p className="font-display text-paper">Make this book yours</p>
                  <button className="ks-chip" onClick={() => setTray('none')}>
                    Done
                  </button>
                </div>
                <BookIdentityEditor
                  title={sb.book.title}
                  subtitle={sb.book.subtitle}
                  coverStyle={sb.book.coverStyle}
                  onTitle={t => renameBook(sb.book!.id, t, sb.book!.subtitle)}
                  onSubtitle={s => renameBook(sb.book!.id, sb.book!.title, s)}
                  onCover={c => setBookCover(sb.book!.id, c)}
                />
              </div>
            )}
            {sb.selected && (
              <div className="ks-selection-bar">
                <SelectionToolbar
                  selected={sb.selected}
                  onForward={sb.bringForward}
                  onBackward={sb.sendBackward}
                  onCycleFrame={sb.cycleFrame}
                  onColor={(id, color) => sb.updateElement(id, {color})}
                  onLook={(id, look) => sb.updateElement(id, {look})}
                  onReplace={handleReplace}
                  onDelete={sb.removeElement}
                  onFinish={sb.setStickerFinish}
                />
              </div>
            )}
            {tray === 'presets' && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-[rgb(28_22_16/0.92)] px-2 py-1.5 shadow-lg">
                <span className="px-1 text-sm text-paper/60">Two columns · room for 4–6 photos</span>
                <button className="ks-tool" onClick={() => applyPreset('grid')}>
                  <LayoutGrid size={16} /> Align side by side
                </button>
                <button className="ks-tool" onClick={() => applyPreset('then-now')}>
                  Then &amp; Now · 2 photos
                </button>
              </div>
            )}
            {tray === 'stickers' && (
              <StickerTray
                extras={extraStickers}
                onAdd={(glyph, spot) => {
                  if (spot) sb.setActivePageId(spot.pageId);
                  const pageId = spot?.pageId ?? targetPageId;
                  if (pageId) sb.addSticker(pageId, glyph, spot);
                }}
                onClose={() => setTray('none')}
              />
            )}
            {arrangeNote && (
              <p className="ks-arrange-note" role="status">
                {arrangeNote}
              </p>
            )}
            <div className="ks-page-target" role="group" aria-label="Page to edit" data-drawing={!!drawInk}>
              <span>{drawInk ? 'Drawing on' : 'Adding to'}</span>
              <button
                type="button"
                aria-pressed={targetPageId === sb.leftPage?.id}
                disabled={!sb.leftPage || !!turn}
                onClick={() => sb.leftPage && sb.setActivePageId(sb.leftPage.id)}
              >
                Left page
              </button>
              <button
                type="button"
                aria-pressed={targetPageId === sb.rightPage?.id}
                disabled={!sb.rightPage || !!turn}
                onClick={() => sb.rightPage && sb.setActivePageId(sb.rightPage.id)}
              >
                Right page
              </button>
              {drawInk && (
                <button type="button" onClick={() => setDrawInk(null)}>
                  Finish drawing
                </button>
              )}
            </div>
            <div className="ks-editor-toolbar" role="toolbar" aria-label="Scrapbook editing tools">
              <div className="ks-editor-history" role="group" aria-label="Edit history">
                <button
                  className="ks-tool"
                  aria-label="Undo"
                  title="Undo (Ctrl/⌘ Z)"
                  onClick={sb.undo}
                  disabled={!sb.canUndo}
                >
                  <Undo2 size={17} /> <span>Undo</span>
                </button>
                <button
                  className="ks-tool"
                  aria-label="Redo"
                  title="Redo (Ctrl Y / ⌘ Shift Z)"
                  onClick={sb.redo}
                  disabled={!sb.canRedo}
                >
                  <Redo2 size={17} /> <span>Redo</span>
                </button>
              </div>
              <button className="ks-tool ks-tool--accent" onClick={() => setDialog('photos')}>
                <ImagePlus size={18} />{' '}
                <span>
                  <span className="ks-wide-word">Add </span>photo
                </span>
              </button>
              <button className="ks-tool" onClick={() => targetPageId && sb.addCaption(targetPageId)}>
                <Type size={18} />{' '}
                <span>
                  <span className="ks-wide-word">Add </span>caption
                </span>
              </button>
              <button
                className="ks-tool"
                aria-expanded={tray === 'stickers'}
                onClick={() => toggleTray('stickers')}
              >
                <Smile size={18} /> <span>Stickers</span>
              </button>
              <button
                className="ks-tool"
                aria-expanded={tray === 'presets'}
                onClick={() => toggleTray('presets')}
              >
                <Wand2 size={18} /> <span>Arrange</span>
              </button>
              <button className="ks-tool ks-wide-tool" onClick={() => setPrinterOpen(true)}>
                <Printer size={17} />{' '}
                <span>
                  Print<span className="ks-wide-word"> photo</span>
                </span>
              </button>
              <details
                className="ks-book-pages-menu"
                onKeyDown={e => {
                  if (e.key === 'Escape') {
                    e.currentTarget.open = false;
                    e.currentTarget.querySelector('summary')?.focus();
                  }
                }}
              >
                <summary>
                  <BookOpen size={18} className="ks-narrow-word" /> <span>Pages</span>{' '}
                  <ChevronRight size={14} className="ks-wide-word" />
                </summary>
                <div>
                  <label className="ks-paper-picker">
                    Paper for selected page
                    <select
                      aria-label="Paper for selected page"
                      disabled={!targetPageId || !!turn}
                      value={sb.pages.find(p => p.id === targetPageId)?.backgroundStyle ?? 'plain'}
                      onChange={e =>
                        targetPageId && sb.setPagePaper(targetPageId, e.target.value as PaperStyle)
                      }
                    >
                      {Object.entries(PAPER_STYLES).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <PaperControls
                    key={targetPageId}
                    settings={sb.pages.find(p => p.id === targetPageId)?.paper}
                    disabled={!targetPageId || !!turn}
                    onChange={settings => targetPageId && sb.setPaperMaterial(targetPageId, settings)}
                  />
                  <button className="ks-tool" onClick={sb.addSpread} disabled={!!turn}>
                    <Plus size={16} /> Add a spread
                  </button>
                  <button
                    className="ks-tool"
                    onClick={sb.deleteCurrentSpread}
                    disabled={sb.spreadCount <= 1 || !!turn}
                  >
                    <Trash2 size={16} /> Delete this spread
                  </button>
                  <p>Deleted a spread by mistake? Use Undo.</p>
                  <SpreadOverview
                    pages={sb.pages}
                    current={sb.spread}
                    disabled={!!turn}
                    onJump={i => {
                      sb.setSpread(i);
                      sb.setSelectedId(null);
                    }}
                    onMove={sb.moveSpread}
                  />
                </div>
              </details>
            </div>
          </div>
        )
      }
    >
      <div
        className={`ks-desk-top${showNotes ? ' ks-desk-top--notes' : ''}`}
        data-desk-top
        data-draw-ink={drawInk ?? ''}
      >
        {overlay(
          <DeskClutter
            ink={isVisitor ? null : drawInk}
            thickness={drawWidth}
            onThickness={setDrawWidth}
            onPickInk={isVisitor ? undefined : setDrawInk}
            onPrint={() => (isVisitor ? setDialog('print') : setPrinterOpen(true))}
            onSnap={() => {
              if (!isVisitor) setDialog('photos');
            }}
          />,
        )}
        {!isVisitor &&
          overlay(
            <WaitingPhotos
              photos={(sb.book.pendingPhotoIds ?? []).flatMap(id => {
                const photo = state.archive.find(p => p.id === id);
                return photo ? [photo] : [];
              })}
              disabled={
                !!turn ||
                !targetPageId ||
                !!sb.pages.find(p => p.id === targetPageId)?.titlePage ||
                (sb.pages.find(p => p.id === targetPageId)?.elements.filter(e => e.type === 'photo').length ??
                  0) >= MAX_PHOTOS_PER_PAGE
              }
              onPlace={photo => {
                if (targetPageId) sb.placePendingPhoto(targetPageId, photo);
              }}
              onReturn={sb.returnPendingPhoto}
            />,
          )}
        <div className="ks-book-stage">
          <div className="ks-book-canvas">
            {overlay(
              <button
                type="button"
                className="ks-page-turn ks-page-turn--prev"
                aria-label="Previous spread"
                title="Turn the page back"
                onClick={() => requestTurn('prev')}
                disabled={sb.spread === 0 || !!turn}
              >
                <ChevronLeft size={22} />
              </button>,
            )}
            {turn ? (
              <PageFlip
                dir={turn.dir}
                curL={sb.leftPage}
                curR={sb.rightPage}
                otherL={otherL}
                otherR={otherR}
                bookTitle={sb.book.title}
                bookSubtitle={sb.book.subtitle}
                onDone={finishTurn}
              />
            ) : (
              <>
                <SnapshotPrefetch
                  nextFront={sb.rightPage}
                  nextBack={sb.pages[(sb.spread + 1) * 2] ?? null}
                  prevFront={sb.leftPage}
                  prevBack={sb.pages[(sb.spread - 1) * 2 + 1] ?? null}
                  bookTitle={sb.book.title}
                  bookSubtitle={sb.book.subtitle}
                />
                <Spread
                  leftPage={sb.leftPage}
                  rightPage={sb.rightPage}
                  activePageId={isVisitor ? null : targetPageId}
                  bookTitle={sb.book.title}
                  bookSubtitle={sb.book.subtitle}
                  selectedId={isVisitor ? null : sb.selectedId}
                  onActivate={isVisitor ? () => {} : sb.setActivePageId}
                  onSelect={isVisitor ? () => {} : sb.setSelectedId}
                  onDeselect={() => sb.setSelectedId(null)}
                  onMove={isVisitor ? () => {} : (id, x, y) => sb.updateElement(id, {x, y})}
                  onTransform={isVisitor ? () => {} : (id, patch) => sb.updateElement(id, patch)}
                  onEditText={isVisitor ? () => {} : (id, text) => sb.updateElement(id, {text})}
                  drawColor={isVisitor ? null : drawInk}
                  drawWidth={drawWidth}
                  onDrawStroke={
                    isVisitor ? undefined : (id, color, points) => sb.addStroke(id, color, points, drawWidth)
                  }
                />
              </>
            )}
            {overlay(
              <button
                type="button"
                className="ks-page-turn ks-page-turn--next"
                aria-label={!isVisitor && sb.spread === sb.spreadCount - 1 ? 'Add new page' : 'Next spread'}
                title={!isVisitor && sb.spread === sb.spreadCount - 1 ? 'Add new page' : 'Turn the page'}
                onClick={() =>
                  !isVisitor && sb.spread === sb.spreadCount - 1 ? sb.addPage() : requestTurn('next')
                }
                disabled={(isVisitor && sb.spread === sb.spreadCount - 1) || !!turn}
              >
                {!isVisitor && sb.spread === sb.spreadCount - 1 ? (
                  <Plus size={22} />
                ) : (
                  <ChevronRight size={22} />
                )}
              </button>,
            )}
            <p className="ks-page-navigation-hint">
              {sb.spread === 0 ? 'The beginning' : '← Previous'} <span>·</span>{' '}
              {sb.spread === sb.spreadCount - 1 ? 'The latest chapter' : 'Next →'}
            </p>
          </div>
        </div>
        {sb.book && !turn && overlay(<MemoryTrails key={sb.book.id} />)}
        {showNotes &&
          sb.book &&
          overlay(
            <NotesPanel
              key={`${sb.book.id}:${sb.spread}`}
              bookId={sb.book.id}
              pageIds={[sb.leftPage?.id, sb.rightPage?.id].filter(Boolean) as string[]}
              onClose={() => setShowNotes(false)}
            />,
          )}
      </div>
      {dialog === 'photos' &&
        !isVisitor &&
        overlay(<PhotoImportDialog onPlace={sb.placePhotoNow} onClose={closeDialog} />)}
      {dialog === 'keys' && overlay(<ShortcutsHelp onClose={closeDialog} />)}
      {dialog === 'print' && sb.book && overlay(<PrintView book={sb.book} onClose={closeDialog} />)}
    </Frame>
  );
}

function ShortcutsHelp({onClose}: {onClose: () => void}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, onClose);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        ref={panelRef}
        className="ks-panel w-full max-w-sm p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        onClick={e => e.stopPropagation()}
      >
        <h2 className="mb-3 font-display text-xl">On the page</h2>
        <dl className="space-y-1.5 text-sm text-paper/80">
          <Row k="← →" v="Turn the page" />
          <Row k="Arrows" v="Move the selected piece (Shift: further)" />
          <Row k="+ −" v="Resize the selected piece" />
          <Row k="[ ]" v="Turn the selected piece" />
          <Row k="⌘Z / Ctrl Z" v="Undo" />
          <Row k="⌘⇧Z / Ctrl Y" v="Redo" />
          <Row k="Delete" v="Remove the selected piece" />
          <Row k="Esc" v="Clear selection / close" />
          <Row k="?" v="This list" />
        </dl>
        <button className="ks-tool ks-tool--accent mt-4 w-full justify-center" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

function Row({k, v}: {k: string; v: string}) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="font-display text-paper/50">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  );
}
import {discoveryState, REWARDS} from '../lib/discoveries';
