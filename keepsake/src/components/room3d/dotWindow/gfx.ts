/** Small drawing kit for the Woodland dot-grid window: canvas size, colours, noise and pixel helpers. */
import type {Phase} from '../../room/RoomFurniture';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** Window opening in dots, plus overscan the parallax may reveal. Canvas rows run top to bottom. */
export const DOT_GRID = {cols: 200, rows: 275, marginX: 24, marginY: 16} as const;
/** The four layers, back to front, with parallax weights (1 uses the whole overscan). */
export const DOT_LAYERS = [
  {key: 'far', parallax: 1},
  {key: 'trees', parallax: 0.7},
  {key: 'near', parallax: 0.38},
  {key: 'front', parallax: 0.06},
] as const;
/**
 * Canvas sizes. Beachfront, Sky Castle and Neon City paint the window opening plus a little overscan
 * (`panel`). Woodland paints a wide view of the country outside (`vista`): the shader looks up each dot by
 * the direction of the view ray, so the scenery keeps its size as the camera moves and the window frame
 * shows more of it from close by. `horizon` is the far edge of the meadow (canvas row).
 */
export const CANVAS = {
  panel: {w: DOT_GRID.cols + 2 * DOT_GRID.marginX, h: DOT_GRID.rows + 2 * DOT_GRID.marginY, horizon: 198},
  vista: {w: 520, h: 375, horizon: 250},
} as const;
export type CanvasKind = keyof typeof CANVAS;
/** The canvas the painters are working on. The worker sets it before a scene is loaded or painted. */
export let W: number = CANVAS.panel.w; // 248
export let H: number = CANVAS.panel.h; // 307
export let HORIZON: number = CANVAS.panel.horizon;
export function setCanvas(kind: CanvasKind) {
  ({w: W, h: H, horizon: HORIZON} = CANVAS[kind]);
}
/**
 * How the vista is seen (DotGridWindow's shader and the painters share these numbers).
 * `k` dots per unit of tan(view angle); the treeline sits `lift` above eye level so the meadow shows over
 * the sill. Sideways the picture repeats mirrored past its edges, so a glancing view still finds country;
 * upward the top row of sky carries on; `down` is where the rows below the treeline stop being linear and
 * the most they can reach, so no view runs off the bottom. Layer slides are dots per metre the camera stands
 * to the side of the window, each with a cap.
 */
export const VISTA = {
  k: 260,
  lift: 0.12,
  down: [100, 124],
  trees: {rate: 7, cap: 12},
  ground: {far: 5, near: 52, rows: 124, cap: 56},
  front: {rate: 34, cap: 56},
  /** Rows of the canvas the animals' own layer covers, from this row to the bottom. */
  actorsTop: 170,
  maxActors: 6,
} as const;

export type DotRoom = 'woodland' | 'beachfront' | 'sky-castle' | 'cyberpunk';
/** Which canvas each room paints (gfx.ts `CANVAS`). */
export const ROOM_CANVAS: Record<DotRoom, CanvasKind> = {
  woodland: 'vista',
  beachfront: 'panel',
  'sky-castle': 'panel',
  cyberpunk: 'panel',
};
/** Width and height of each layer buffer a room's scene paints, back to front. */
export function layerSizes(room: DotRoom): [number, number][] {
  const {w, h} = CANVAS[ROOM_CANVAS[room]];
  const full: [number, number][] = [
    [w, h],
    [w, h],
    [w, h],
    [w, h],
  ];
  return ROOM_CANVAS[room] === 'vista' ? [...full, [w, h - VISTA.actorsTop]] : full;
}

export type RGB = readonly [number, number, number];
/** Four tones, light to dark. */
export type Ramp = readonly [RGB, RGB, RGB, RGB];

export const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
export const mix = (a: RGB, b: RGB, k: number): RGB => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/**
 * Colours are chosen for daylight. Dusk warms the lights and pushes shadows toward violet; night
 * desaturates toward moonlit blue. `tone` is the ramp step (0 lightest), so highlights keep some glow.
 */
export function grade(c: RGB, phase: Phase, tone = 1): RGB {
  if (phase === 'day') return c;
  const lum = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
  if (phase === 'dusk') {
    const warm = tone === 0 ? 26 : 0;
    const cool = tone >= 2 ? (tone - 1) * 0.5 : 0; // shadows drift toward violet
    return [
      (c[0] * 0.98 + 22 * (1 - lum) + warm) * (1 - cool * 0.3),
      (c[1] * 0.74 + 6 * (1 - lum) + warm * 0.45) * (1 - cool * 0.34),
      c[2] * 0.66 + 34 * (1 - lum) + cool * 44,
    ];
  }
  const g = lum * 255;
  const rim = tone === 0 ? 20 : 0;
  return [
    (c[0] * 0.5 + g * 0.5) * 0.3 + 6 + rim * 0.5,
    (c[1] * 0.5 + g * 0.5) * 0.4 + 10 + rim * 0.7,
    (c[2] * 0.5 + g * 0.5) * 0.6 + 26 + rim,
  ];
}
export const ramp = (hexes: readonly string[], phase: Phase, haze = 0, hazeTo: RGB = [0, 0, 0]): Ramp =>
  hexes.slice(0, 4).map((h, i) => mix(grade(hex(h), phase, i), hazeTo, haze)) as unknown as Ramp;

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered-dither threshold in 0..1 for a pixel (8x8 Bayer). */
export function bayer(x: number, y: number) {
  const a = BAYER4[(y & 3) * 4 + (x & 3)];
  const b = BAYER4[((y >> 2) & 3) * 4 + ((x >> 2) & 3)];
  return (a * 16 + b + 0.5) / 256;
}
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const hash2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export function noise1(x: number) {
  const i = Math.floor(x),
    f = x - i,
    u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
}
export function noise2(x: number, y: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy),
    b = hash2(ix + 1, iy),
    c = hash2(ix, iy + 1),
    d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** One RGBA picture the size of the canvas. */
/** Clamped, so a colour pushed past white or black saturates instead of wrapping. */
export type Buf = Uint8ClampedArray;
export const newBuf = () => new Uint8ClampedArray(W * H * 4);

export function put(buf: Buf, x: number, y: number, c: RGB) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
  buf[i + 3] = 255;
}
/** Blend toward `c` by `k` (only where something is already drawn, unless `force`). */
export function tint(buf: Buf, x: number, y: number, c: RGB, k: number, force = false) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  if (!buf[i + 3]) {
    if (!force) return;
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
    buf[i + 3] = 255;
    return;
  }
  buf[i] += (c[0] - buf[i]) * k;
  buf[i + 1] += (c[1] - buf[i + 1]) * k;
  buf[i + 2] += (c[2] - buf[i + 2]) * k;
}
/** A one-pixel line (Bresenham). */
export function line(buf: Buf, x0: number, y0: number, x1: number, y1: number, c: RGB) {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0),
    dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1,
    sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; n < 600; n++) {
    put(buf, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}
