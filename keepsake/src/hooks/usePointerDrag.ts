import {pageMapper} from '../lib/pageCoordinates';
import {useRef} from 'react';
import type {PointerEvent as ReactPointerEvent} from 'react';
import {clamp} from '../lib/clamp';

/**
 * Pointer-based dragging for an absolutely-positioned page element.
 * Movement is converted to a percentage of the page so layouts stay
 * consistent across screen sizes. Works for mouse, touch, and pen.
 */
export function usePointerDrag(getPos: () => {x: number; y: number}, onMove: (x: number, y: number) => void) {
  const drag = useRef<{
    startX: number;
    startY: number;
    ox: number;
    oy: number;
    toPage: ReturnType<typeof pageMapper>;
  } | null>(null);

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-no-drag]')) return;
    const page = (e.currentTarget as HTMLElement).closest('.ks-page') as HTMLElement | null;
    if (!page) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pos = getPos();
    const toPage = pageMapper(page);
    const start = toPage(e.clientX, e.clientY);
    drag.current = {
      startX: start.x,
      startY: start.y,
      ox: pos.x,
      oy: pos.y,
      toPage,
    };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const s = drag.current;
    if (!s) return;
    const at = s.toPage(e.clientX, e.clientY);
    onMove(clamp(s.ox + at.x - s.startX, 2, 98), clamp(s.oy + at.y - s.startY, 2, 98));
  };

  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    const node = e.currentTarget as HTMLElement;
    if (node.hasPointerCapture?.(e.pointerId)) node.releasePointerCapture(e.pointerId);
    drag.current = null;
  };

  return {onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag};
}
