import {smootherstep} from './workbench.ts';
/**
 * Longest step one frame may advance a move, so returning to the tab cannot make objects jump.
 * At 0.1 s a computer drawing only 10 frames a second still finishes every move on time.
 */
export const MAX_FRAME_SECONDS = 0.1;
/** Shared response rates. */
export const MOTION = {furniture: 7, drawer: 8, light: 3, atmosphere: 2, printMs: 1800} as const;
export function motionFactor(delta: number, response: number, reduced = false) {
  return reduced ? 1 : 1 - Math.exp(-Math.max(0, Math.min(delta, MAX_FRAME_SECONDS)) * response);
}

/** Time-based moves (see docs/motion-guide.md). Feedback 150 ms, panels 300 to 420 ms, camera 650 ms, page turn 820 to 950 ms. */
export const CAMERA_MOVE_SECONDS = 0.65;
/** Same smooth-ends curve as the 3D page turn: gentle start, gentle landing, no overshoot. */
export const cameraMoveEase = smootherstep;
