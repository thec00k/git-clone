import {useLayoutEffect, useState, type CSSProperties} from 'react';

/** Lays a music player over the slot the sound settings hold open for it, trimmed to the part scrolled into view. */
export function usePlayerPlace(slot: HTMLElement | null) {
  const [place, setPlace] = useState<CSSProperties>();
  useLayoutEffect(() => {
    if (!slot) return;
    const view = slot.closest('[role="dialog"] > section, [role="dialog"]');
    const measure = () => {
      const s = slot.getBoundingClientRect();
      const v = view?.getBoundingClientRect() ?? s;
      setPlace({
        top: s.top,
        left: s.left,
        width: s.width,
        bottom: 'auto',
        clipPath: `inset(${Math.max(0, v.top - s.top)}px 0 ${Math.max(0, s.bottom - v.bottom)}px)`,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(slot);
    if (view) observer.observe(view);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [slot]);
  return place;
}
