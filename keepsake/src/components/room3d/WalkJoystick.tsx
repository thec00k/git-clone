import {useEffect, useRef, type PointerEvent} from 'react';

/** How far the knob travels from the centre, in px. */
const REACH = 30;

function walk(f: number, r: number) {
  window.dispatchEvent(new CustomEvent('ks-walk', {detail: {f, r}}));
}

/** See-through thumb stick for walking on touch screens. RoomCamera listens for `ks-walk`; keyboards use WASD. */
export function WalkJoystick() {
  const knob = useRef<HTMLSpanElement>(null);
  const finger = useRef<{id: number; x: number; y: number} | null>(null);

  const push = (x: number, y: number) => {
    const scale = REACH / Math.max(REACH, Math.hypot(x, y));
    knob.current!.style.translate = `${x * scale}px ${y * scale}px`;
    walk((-y * scale) / REACH, (x * scale) / REACH);
  };
  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (finger.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const base = e.currentTarget.getBoundingClientRect();
    finger.current = {id: e.pointerId, x: base.left + base.width / 2, y: base.top + base.height / 2};
    push(e.clientX - finger.current.x, e.clientY - finger.current.y);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId === finger.current?.id) push(e.clientX - finger.current.x, e.clientY - finger.current.y);
  };
  const stop = (e: PointerEvent) => {
    if (e.pointerId !== finger.current?.id) return;
    finger.current = null;
    push(0, 0);
  };
  // Sitting down or opening a book can remove the stick while a thumb is still on it.
  useEffect(() => () => walk(0, 0), []);

  return (
    <div
      className="ks-joystick"
      aria-hidden="true"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={e => e.preventDefault()}
    >
      <span ref={knob} />
    </div>
  );
}
