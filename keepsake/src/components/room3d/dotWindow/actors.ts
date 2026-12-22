/** Shared motion for the dot-grid window scenes: scripted routes, random visits, gusting foliage and birds. */
import {H, hash, line, noise1, put, smooth, W, type Buf, type RGB} from './gfx';

export type Stop = 'walk' | 'graze' | 'alert' | 'still';
/** Scripted route: [time, x, what the animal does once it gets there]. */
export type Route = [number, number, Stop][];
export type Step = {
  x: number;
  from: number;
  to: number;
  dir: number;
  moving: number;
  graze: number;
  alert: number;
  u: number;
  dur: number;
  stop: Stop | null;
};

/** Where an animal is on its route at `t`, or null while it is off stage. */
export function follow(route: Route, t: number): Step | null {
  if (t < route[0][0] || t >= route[route.length - 1][0]) return null;
  let dir = 1;
  for (let i = 1; i < route.length; i++) {
    const [t0, x0] = route[i - 1],
      [t1, x1, stop] = route[i];
    if (x1 !== x0) dir = Math.sign(x1 - x0);
    if (t >= t1) continue;
    const dur = t1 - t0,
      u = t - t0;
    if (x1 === x0) {
      // Standing: ease the head down and back up, with a glance around every few seconds.
      const settle = smooth(0, 1.3, u) * (1 - smooth(dur - 1.3, dur, u));
      const glance = smooth(0.55, 0.75, Math.sin(u * 1.25 - 1.2));
      return {
        x: x0,
        from: x0,
        to: x0,
        dir,
        moving: 0,
        graze: stop === 'graze' ? settle * (1 - glance) : 0,
        alert: stop === 'alert' ? settle : stop === 'graze' ? glance * settle : 0,
        u,
        dur,
        stop,
      };
    }
    const s = u / dur;
    const eased = s + (s * s * (3 - 2 * s) - s) * 0.4;
    return {
      x: x0 + (x1 - x0) * eased,
      from: x0,
      to: x1,
      dir,
      moving: smooth(0, 0.35, u) * (1 - smooth(dur - 0.35, dur, u)),
      graze: 0,
      alert: 0,
      u,
      dur,
      stop: null,
    };
  }
  return null;
}

export type Visitor = {
  loop: number;
  baseline: number;
  route: Route;
  chance: number;
  /** Set when the route only works from one side (a ledge, an island). */
  oneSided?: boolean;
};
export type Visit = {st: Step; baseline: number};

/**
 * One animal's visit at `t`. Each loop of its script is one possible visit, and a dice roll per loop decides
 * whether it comes at all, how long it waits, which side it enters from and how near it passes. The rolls are
 * seeded by the loop number, so the same `t` still paints the same frame. Loop 0 plays the script as written
 * (the reduced-motion still frame relies on it).
 */
export function visit(v: Visitor, id: number, t: number, delay = 0): Visit | null {
  const n = Math.floor(t / v.loop),
    start = v.route[0][0],
    span = v.route[v.route.length - 1][0] - start;
  if (n === 0) {
    const st = follow(v.route, t - delay);
    return st && {st, baseline: v.baseline};
  }
  if (hash(n * 7 + id * 131) > v.chance) return null;
  const wait = hash(n * 13 + id * 57) * (v.loop - span - delay);
  const st = follow(v.route, start + (t % v.loop) - wait - delay);
  if (!st) return null;
  const baseline = v.baseline + Math.round((hash(n * 29 + id * 17) - 0.5) * 6);
  if (v.oneSided || hash(n * 3 + id * 71) < 0.5) return {st, baseline};
  // Mirrored: the same script entering from the other side.
  return {st: {...st, x: W - st.x, from: W - st.from, to: W - st.to, dir: -st.dir}, baseline};
}

const gustWave = new Float32Array(W * 3 + H * 2 + 1);
const gustForce = new Float32Array(W);
/** Copies a still layer, letting foliage lean with gusts that roll across the scene. */
export function swayCopy(dst: Buf, src: Buf, mask: Uint8Array, t: number, amp: number) {
  dst.set(src);
  // The gust is a travelling wave (looked up along diagonals) times a slower swell per column.
  for (let k = 0; k < gustWave.length; k++) gustWave[k] = Math.sin(t * 1.7 + k * 0.015);
  for (let x = 0; x < W; x++) gustForce[x] = (0.4 + 0.6 * noise1(x * 0.012 - t * 0.22)) * (amp / 255);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const m = mask[row + x];
      if (!m) continue;
      const off = Math.round(m * gustForce[x] * gustWave[x * 3 + y * 2]);
      const sx = x - off;
      if (!off || sx < 0 || sx >= W) continue;
      const a = (row + sx) * 4,
        b = (row + x) * 4;
      dst[b] = src[a];
      dst[b + 1] = src[a + 1];
      dst[b + 2] = src[a + 2];
      dst[b + 3] = src[a + 3];
    }
  }
}

export function bird(buf: Buf, x: number, y: number, span: number, flap: number, c: RGB) {
  // Two-jointed wings: tips lead on the upstroke, trail on the down.
  const a = Math.sin(flap),
    b = Math.sin(flap - 0.9);
  for (const s of [-1, 1]) {
    const ex = x + s * span * 0.5,
      ey = y - a * span * 0.32;
    line(buf, x, y, ex, ey, c);
    line(buf, ex, ey, x + s * span, y - a * span * 0.3 - b * span * 0.36, c);
  }
  put(buf, x, y, c);
  put(buf, x, y + 1, c);
}
