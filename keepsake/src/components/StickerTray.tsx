import {useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import './StickerTray.css';
import {KeepsakeGlyph} from './KeepsakeGlyph';
import {ROOM_STICKERS} from '../lib/stickerPacks';
import {useApp} from '../store/appStore';
import {stickerLabel} from '../lib/stationery';
import {pageMapper} from '../lib/pageCoordinates';
import {REWARDS} from '../lib/discoveries';

const labelOf = (glyph: string) =>
  stickerLabel(glyph) ??
  (glyph === 'keepsake:fern-stamp'
    ? 'Woodland fern stamp'
    : (Object.values(REWARDS).find(r => r.glyph === glyph)?.title ?? glyph));

/** Pointer travel (px) below which a press is a tap. */
const TAP_SLOP = 6;

/** The stickers of the room you are in, then any you found. Tap one to add it to the page, or drag it to the exact spot. It stays open. */
export function StickerTray({
  extras,
  onAdd,
  onClose,
}: {
  /** Stickers earned or added in this room, on top of the packs. */
  extras: string[];
  onAdd: (glyph: string, spot?: {pageId: string; x: number; y: number}) => void;
  onClose: () => void;
}) {
  const {state} = useApp();
  const glyphs = [...ROOM_STICKERS[state.environment.roomTheme ?? 'woodland'], ...extras];
  const [dragged, setDragged] = useState<string | null>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const press = useRef<{id: number; x: number; y: number; moved: boolean} | null>(null);

  const follow = (e: ReactPointerEvent) => {
    if (ghost.current) ghost.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  };
  const drop = (e: ReactPointerEvent, glyph: string) => {
    const page = document
      .elementsFromPoint(e.clientX, e.clientY)
      .map(el => el.closest<HTMLElement>('.ks-page[data-page-id]'))
      .find(found => found);
    if (page) onAdd(glyph, {pageId: page.dataset.pageId!, ...pageMapper(page)(e.clientX, e.clientY)});
  };
  const end = () => {
    press.current = null;
    setDragged(null);
  };

  return (
    <div className="ks-sticker-tray" role="group" aria-label="Stickers">
      <div className="ks-sticker-tray-head">
        <span>Tap to add, or drag onto the page</span>
        <button className="ks-tool" onClick={onClose}>
          Done
        </button>
      </div>
      <div className="ks-sticker-tray-grid">
        {glyphs.map(g => (
          <button
            key={g}
            aria-label={`Add sticker ${labelOf(g)}`}
            onPointerDown={e => {
              if (e.button) return;
              press.current = {id: e.pointerId, x: e.clientX, y: e.clientY, moved: false};
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={e => {
              const p = press.current;
              if (!p || p.id !== e.pointerId) return;
              if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP) {
                p.moved = true;
                setDragged(g);
              }
              follow(e);
            }}
            onPointerUp={e => {
              if (press.current?.moved) drop(e, g);
            }}
            onPointerCancel={end}
            onClick={() => {
              // The click that ends a drag has already been handled.
              if (!press.current?.moved) onAdd(g);
              end();
            }}
          >
            <KeepsakeGlyph glyph={g} />
          </button>
        ))}
      </div>
      {dragged && (
        <div ref={ghost} className="ks-sticker-ghost" aria-hidden="true">
          <span>
            <KeepsakeGlyph glyph={dragged} />
          </span>
        </div>
      )}
    </div>
  );
}
