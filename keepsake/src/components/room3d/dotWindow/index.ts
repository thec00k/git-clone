/**
 * Prototype scene for the Woodland dot-grid window (`?window=dots`, see docs/woodland-dot-window.md).
 * A pixel picture in four layers (far, trees, near, front) that the window shader shows as round dots.
 * The still scenery is painted once per season and time of day (scenery.ts); each tick copies it and adds
 * everything that moves. All motion is scripted from the clock, so a given `t` always paints the same frame.
 */
import type {Phase} from '../../room/RoomFurniture';
import {deerParts, drawAnimal, foxParts, groundShadow, rabbitParts, type DrawOpts} from './creatures';
import {
  bayer,
  clamp,
  DOT_GRID,
  grade,
  H,
  hash,
  hex,
  HORIZON,
  line,
  mix,
  noise1,
  noise2,
  put,
  ramp,
  smooth,
  tint,
  W,
  type Buf,
  type Ramp,
  type RGB,
  type Season,
} from './gfx';
import {buildScenery, type Scenery} from './scenery';

export {DOT_GRID, W as DOT_W, H as DOT_H};
export type {Season};
/** Back to front, with parallax weights (1 uses the whole overscan). */
export const DOT_LAYERS = [
  {key: 'far', parallax: 1},
  {key: 'trees', parallax: 0.7},
  {key: 'near', parallax: 0.38},
  {key: 'front', parallax: 0.06},
] as const;

const TAU = Math.PI * 2;

type Stop = 'walk' | 'graze' | 'alert' | 'still';
/** Scripted route: [time, x, what the animal does once it gets there]. */
type Route = [number, number, Stop][];
type Step = {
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
function follow(route: Route, t: number): Step | null {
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

type Visitor = {loop: number; baseline: number; route: Route; chance: number};
type Visit = {st: Step; baseline: number};

/**
 * One animal's visit at `t`. Each loop of its script is one possible visit, and a dice roll per loop decides
 * whether it comes at all, how long it waits, which side it enters from and how near it passes. The rolls are
 * seeded by the loop number, so the same `t` still paints the same frame. Loop 0 plays the script as written
 * (the reduced-motion still frame relies on it).
 */
function visit(v: Visitor, id: number, t: number, delay = 0): Visit | null {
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
  if (hash(n * 3 + id * 71) < 0.5) return {st, baseline};
  // Mirrored: the same script entering from the other side.
  return {st: {...st, x: W - st.x, from: W - st.from, to: W - st.to, dir: -st.dir}, baseline};
}

const BUCK: Visitor = {
  chance: 0.75,
  loop: 64,
  baseline: 238,
  route: [
    [3, -34, 'walk'],
    [17, 80, 'walk'],
    [29, 80, 'graze'],
    [37, 164, 'walk'],
    [42, 164, 'alert'],
    [55, 284, 'walk'],
  ],
};
const DOE: Visitor = {
  chance: 0.7,
  loop: 83,
  baseline: 217,
  route: [
    [28, 284, 'walk'],
    [41, 200, 'walk'],
    [54, 200, 'graze'],
    [64, 118, 'walk'],
    [72, 118, 'graze'],
    [82, -40, 'walk'],
  ],
};
const FOX: Visitor = {
  chance: 0.65,
  loop: 47,
  baseline: 268,
  route: [
    [11, 286, 'walk'],
    [18.5, 132, 'walk'],
    [23, 132, 'alert'],
    [26, 96, 'walk'],
    [28.5, 96, 'alert'],
    [33, -40, 'walk'],
  ],
};
const RABBIT: Visitor = {
  chance: 0.75,
  loop: 38,
  baseline: 283,
  route: [
    [2, -14, 'walk'],
    [6, 96, 'walk'],
    [11, 96, 'alert'],
    [13.5, 142, 'walk'],
    [20, 142, 'still'],
    [24.5, 264, 'walk'],
  ],
};
/** Flocks: [start, seconds to cross, height, direction, birds, wingspan]. */
const FLOCK_LOOP = 52;
const FLOCKS: [number, number, number, 1 | -1, number, number][] = [
  [0, 13, 122, 1, 5, 4],
  [9, 9, 70, -1, 3, 5],
  [21, 15, 150, -1, 7, 3],
  [33, 10, 104, 1, 4, 5],
  [41, 11, 135, 1, 2, 4],
];

const scaleAt = (baseline: number) => 0.62 + 0.78 * ((baseline - HORIZON) / (H - HORIZON));

type Mats = {deer: Ramp[]; doe: Ramp[]; fox: Ramp[]; rabbit: Ramp[]; outline: RGB};
let cache: {key: string; scenery: Scenery; mats: Mats} | null = null;

function materials(season: Season, phase: Phase): Mats {
  const winter = season === 'winter';
  const pale = ramp(['#fff9ec', '#e9dcc6', '#c4b49c', '#9a8a78'], phase);
  const dark = ramp(['#5a4638', '#44342c', '#2e2220', '#1e1618'], phase);
  // At night an eye catches the moonlight.
  const eye: Ramp =
    phase === 'night'
      ? [
          [255, 244, 170],
          [255, 244, 170],
          [255, 244, 170],
          [255, 244, 170],
        ]
      : dark;
  return {
    deer: [
      ramp(
        winter ? ['#c8a88c', '#a08268', '#765c4c', '#4c3a34'] : ['#e2a76c', '#bb804c', '#8f5b38', '#5e3a28'],
        phase,
      ),
      pale,
      dark,
      ramp(['#f4e8c8', '#dcc8a0', '#aa9272', '#7c6852'], phase),
    ],
    doe: [
      ramp(
        winter ? ['#d0b298', '#a88a70', '#7c6252', '#503e36'] : ['#eab078', '#c48a56', '#96623e', '#623e2a'],
        phase,
      ),
      pale,
      dark,
      dark,
    ],
    fox: [
      ramp(['#ffa248', '#ee7c2e', '#bf5622', '#80341a'], phase),
      ramp(['#ffffff', '#efe6da', '#cfc2b4', '#a39688'], phase),
      ramp(['#4a3a38', '#33282a', '#241c20', '#181216'], phase),
      eye,
    ],
    rabbit: [
      ramp(
        winter ? ['#ffffff', '#e8eef4', '#c4cedc', '#98a6bc'] : ['#d4c0a6', '#ad9780', '#827260', '#564a40'],
        phase,
      ),
      ramp(['#ffffff', '#f0f0ee', '#d0d0d4', '#a8a8b4'], phase),
      dark,
      ramp(['#f4a8a8', '#e89090', '#c07878', '#906060'], phase),
    ],
    outline: grade(hex('#2a1a1c'), phase, 3),
  };
}

const gustWave = new Float32Array(W * 3 + H * 2 + 1);
const gustForce = new Float32Array(W);
/** Copies a still layer, letting foliage lean with gusts that roll across the scene. */
function swayCopy(dst: Buf, src: Buf, mask: Uint8Array, t: number, amp: number) {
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

function bird(buf: Buf, x: number, y: number, span: number, flap: number, c: RGB) {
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

function paintFar(out: Buf, s: Scenery, t: number, phase: Phase) {
  out.set(s.sky);
  if (phase === 'night') {
    for (let i = 0; i < 170; i++) {
      const x = Math.round(hash(i) * W),
        y = Math.round(hash(i + 99) ** 1.3 * 188);
      if (Math.hypot(x - 176, y - 106) < 14) continue; // keep clear of the moon
      const tw = hash(i * 7.3 + Math.floor(t * 1.6 + hash(i + 7) * 9));
      const bright = i % 19 === 0;
      if (tw < 0.18 && !bright) continue;
      const c: RGB =
        hash(i + 3) > 0.8 ? [255, 232, 196] : hash(i + 5) > 0.7 ? [190, 214, 255] : [226, 234, 246];
      put(out, x, y, tw < 0.4 ? mix(c, [20, 30, 60], 0.45) : c);
      if (bright && tw > 0.35)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          tint(out, x + dx, y + dy, c, 0.45);
    }
    // A shooting star now and then.
    const st = (t % 41) - 6;
    if (st > 0 && st < 0.8)
      for (let j = 0; j < 12; j++)
        tint(
          out,
          60 + st * 110 - j * 1.6,
          44 + st * 46 - j * 0.66,
          [255, 255, 236],
          (1 - j / 12) * (1 - st / 0.8),
        );
  }
  // Clouds drift at their own speeds and pass behind the mountains.
  for (const cl of s.clouds) {
    const span = W + cl.w + 40;
    const cx = Math.round((((cl.x + t * cl.speed) % span) + span) % span) - cl.w - 20;
    for (let y = 0; y < cl.h; y++) {
      const Y = cl.y - cl.h + y;
      for (let x = 0; x < cl.w; x++) {
        const X = cx + x;
        const k = (y * cl.w + x) * 4;
        if (!cl.data[k + 3] || X < 0 || X >= W) continue;
        const i = (Y * W + X) * 4;
        out[i] = cl.data[k];
        out[i + 1] = cl.data[k + 1];
        out[i + 2] = cl.data[k + 2];
      }
    }
  }
  const hills = s.hills;
  for (let i = 100 * W * 4; i < (HORIZON + 8) * W * 4; i += 4)
    if (hills[i + 3]) {
      out[i] = hills[i];
      out[i + 1] = hills[i + 1];
      out[i + 2] = hills[i + 2];
    }
  if (phase === 'night') {
    // An owl glides low over the treetops.
    const ot = (t % 44) - 8;
    if (ot > 0 && ot < 12)
      bird(out, W + 12 - (ot / 12) * (W + 24), 150 + 6 * Math.sin(ot * 0.8), 6, ot * 5.5, [208, 200, 184]);
    return;
  }
  const ink = grade(hex('#2c2e3c'), phase, 3);
  const ft = t % FLOCK_LOOP;
  for (const [t0, dur, y0, dir, n, span] of FLOCKS) {
    if (ft < t0 || ft >= t0 + dur) continue;
    const q = (ft - t0) / dur;
    const lead = dir > 0 ? -30 + (W + 90) * q : W + 30 - (W + 90) * q;
    for (let j = 0; j < n; j++) {
      const rowN = Math.ceil(j / 2),
        side = j % 2 ? 1 : -1;
      const x = lead - dir * rowN * (span * 2.1) + Math.sin(t * 0.7 + j) * 1.5;
      const y = y0 + side * rowN * span * 0.9 + 5 * Math.sin(q * TAU * 1.1 + j * 0.6) - q * 10;
      // They glide for a beat between bursts of flapping.
      const gliding = Math.sin(t * 0.9 + j * 2.1) < -0.55;
      bird(out, x, y, span, gliding ? 0.5 : t * 11 + j * 1.9, ink);
    }
  }
}

const mistRow = new Float32Array((W >> 2) + 2);
function paintMist(out: Buf, s: Scenery, t: number, season: Season, phase: Phase) {
  const strength =
    phase === 'night'
      ? 0.85
      : phase === 'dusk'
        ? 0.55
        : season === 'winter'
          ? 0.6
          : season === 'autumn'
            ? 0.45
            : 0.25;
  const c = mix(s.haze, [255, 255, 255], phase === 'night' ? 0.1 : 0.3);
  for (let y = HORIZON - 30; y < HORIZON + 12; y++) {
    const bell = smooth(HORIZON - 30, HORIZON - 3, y) * (1 - smooth(HORIZON + 3, HORIZON + 12, y));
    // The mist is smooth, so its noise is sampled every fourth dot and blended between.
    for (let x = 0; x <= W; x += 4) mistRow[x >> 2] = noise2(x * 0.02 - t * 0.035, y * 0.13 + 3) * 1.3 - 0.12;
    for (let x = 0; x < W; x++) {
      const f = (x & 3) / 4;
      const a = strength * bell * (mistRow[x >> 2] * (1 - f) + mistRow[(x >> 2) + 1] * f);
      // Three soft steps, dithered between, so the mist stays pixel art without looking like a screen.
      const level = Math.floor(clamp(a) * 3 + bayer(x, y) * 0.9) / 3;
      if (level <= 0) continue;
      const i = (y * W + x) * 4;
      const k = level * 0.62;
      if (out[i + 3]) tint(out, x, y, c, k);
      else {
        out[i] = c[0];
        out[i + 1] = c[1];
        out[i + 2] = c[2];
        out[i + 3] = k * 255;
      }
    }
  }
}

function paintWater(out: Buf, s: Scenery, t: number) {
  const {index, along, across, glint, ripple} = s.water;
  for (let n = 0; n < index.length; n++) {
    // Short bright dashes sliding downstream, plus the odd sparkle.
    const lane = Math.floor(across[n] * 3.5);
    const run = along[n] * 0.55 - t * (5 + (lane & 1) * 2);
    const dash = hash(Math.floor(run / 3.2) * 17 + lane * 5.3);
    let c: RGB | null = null;
    if (dash > 0.74 && run - Math.floor(run / 3.2) * 3.2 < 2) c = ripple;
    if (hash(index[n] * 0.37 + Math.floor(t * 5)) > 0.992) c = glint;
    if (!c) continue;
    const i = index[n] * 4;
    out[i] = c[0];
    out[i + 1] = c[1];
    out[i + 2] = c[2];
  }
}

function animal(
  out: Buf,
  s: Scenery,
  mats: Ramp[],
  outline: RGB,
  st: Step,
  baseline: number,
  size: number,
  parts: (travel: number) => Parameters<typeof drawAnimal>[1],
  halfLen: number,
) {
  const scale = scaleAt(baseline) * size;
  const o: DrawOpts = {x: Math.round(st.x), baseline, scale, flip: st.dir < 0, light: s.light, mats, outline};
  groundShadow(out, st.x, baseline, halfLen * scale, s.light);
  drawAnimal(out, parts(Math.abs(st.x) / scale), o);
}

function paintAnimals(out: Buf, s: Scenery, mats: Mats, t: number) {
  type Job = {y: number; run: () => void};
  const jobs: Job[] = [];
  const doeV = visit(DOE, 1, t);
  if (doeV) {
    const doe = doeV.st;
    jobs.push({
      y: doeV.baseline,
      run: () =>
        animal(
          out,
          s,
          mats.doe,
          mats.outline,
          doe,
          doeV.baseline,
          0.95,
          tr => deerParts({travel: tr, moving: doe.moving, graze: doe.graze, t, seed: 2}, 'doe'),
          17,
        ),
    });
  }
  // The fawn trails a little behind and looks about while its mother grazes.
  const fawnV = visit(DOE, 1, t, 1.6);
  if (fawnV) {
    const fawn = fawnV.st;
    const fx = {...fawn, x: fawn.x - fawn.dir * 4, graze: fawn.graze * 0.35};
    jobs.push({
      y: fawnV.baseline + 5,
      run: () =>
        animal(
          out,
          s,
          mats.doe,
          mats.outline,
          fx,
          fawnV.baseline + 5,
          0.6,
          tr => deerParts({travel: tr, moving: fx.moving, graze: fx.graze, t, seed: 9}, 'fawn'),
          17,
        ),
    });
  }
  const buckV = visit(BUCK, 2, t);
  if (buckV) {
    const buck = buckV.st;
    jobs.push({
      y: buckV.baseline,
      run: () =>
        animal(
          out,
          s,
          mats.deer,
          mats.outline,
          buck,
          buckV.baseline,
          1,
          tr => deerParts({travel: tr, moving: buck.moving, graze: buck.graze, t, seed: 1}, 'buck'),
          18,
        ),
    });
  }
  const foxV = visit(FOX, 3, t);
  if (foxV) {
    const fox = foxV.st;
    jobs.push({
      y: foxV.baseline,
      run: () =>
        animal(
          out,
          s,
          mats.fox,
          mats.outline,
          fox,
          foxV.baseline,
          1,
          tr => foxParts({travel: tr, moving: fox.moving, graze: fox.alert, t, seed: 4}),
          14,
        ),
    });
  }
  const rabV = visit(RABBIT, 4, t);
  if (rabV) {
    const rab = rabV.st;
    // Travel in bounds: a quick arc, then a beat on the ground.
    let hop = 0,
      x = rab.x;
    if (rab.stop === null) {
      const hops = Math.max(1, Math.round(Math.abs(rab.to - rab.from) / 13));
      const f = (rab.u / rab.dur) * hops;
      hop = clamp((f - Math.floor(f)) / 0.68);
      x = rab.from + ((rab.to - rab.from) * (Math.floor(f) + hop * hop * (3 - 2 * hop))) / hops;
    }
    const step: Step = {...rab, x};
    jobs.push({
      y: rabV.baseline,
      run: () =>
        animal(
          out,
          s,
          mats.rabbit,
          mats.outline,
          step,
          rabV.baseline,
          0.92,
          () => rabbitParts(hop >= 1 ? 0 : hop, rab.alert, t),
          6,
        ),
    });
  }
  jobs.sort((a, b) => a.y - b.y);
  for (const j of jobs) j.run();
}

function paintAir(near: Buf, front: Buf, t: number, season: Season, phase: Phase) {
  const night = phase === 'night';
  if (season === 'winter') {
    const far = grade(hex('#e8f0fa'), phase, 0),
      close = night ? ([214, 226, 246] as RGB) : grade(hex('#ffffff'), phase, 0);
    for (let i = 0; i < 150; i++) {
      const big = i % 3 === 0;
      const span = H + 20;
      const y = ((hash(i + 600) * span + t * (big ? 17 : 9) * (0.8 + hash(i) * 0.4)) % span) - 10;
      const x = (((hash(i + 500) * W + Math.sin(t * 0.7 + i) * (big ? 5 : 3) + t * 2.5) % W) + W) % W;
      if (big) {
        put(front, x, y, close);
        put(front, x + 1, y, close);
        put(front, x, y + 1, close);
        put(front, x + 1, y + 1, close);
      } else put(near, x, y, far);
    }
    return;
  }
  if (season === 'autumn' || season === 'spring') {
    const cols = (
      season === 'autumn' ? ['#f0952e', '#d4502c', '#f6c84a', '#b8402e'] : ['#ffd0dc', '#ffffff', '#f8b4c8']
    ).map(c => grade(hex(c), phase, 0));
    const n = season === 'autumn' ? 44 : 34;
    for (let i = 0; i < n; i++) {
      const close = i % 3 === 0;
      const span = H + 30;
      const y = ((hash(i + 600) * span + t * (close ? 13 : 7.5) * (0.7 + hash(i) * 0.6)) % span) - 15;
      const x =
        ((((hash(i + 500) * (W + 40) + Math.sin(t * 0.9 + i * 1.7) * 9 + y * 0.3 + t * 4) % (W + 40)) +
          W +
          40) %
          (W + 40)) -
        20;
      const c = cols[i % cols.length];
      const buf = close ? front : near;
      // A leaf tumbles: flat, edge-on, flat the other way.
      const turn = Math.floor(t * 5 + i * 1.3) % 4;
      put(buf, x, y, c);
      if (turn === 0 || (close && turn !== 2)) put(buf, x + 1, y, c);
      if (turn === 2 || (close && turn === 1)) put(buf, x, y + 1, c);
      if (close && turn === 3) put(buf, x + 1, y + 1, c);
    }
  }
  if (season === 'summer' && phase !== 'day') {
    // Fireflies hover over the meadow, each with a soft halo while it glows.
    for (let i = 0; i < 34; i++) {
      const x = hash(i + 700) * W + 7 * Math.sin(t * 0.5 + i) + 3 * Math.sin(t * 1.3 + i * 2);
      const y = HORIZON + 4 + hash(i + 800) * 86 + 4 * Math.sin(t * 0.7 + i * 2);
      const glow = Math.sin(t * 1.9 + i * 1.7);
      if (glow < 0.15) continue;
      const buf = i % 2 ? front : near;
      put(buf, x, y, [255, 250, 170]);
      if (glow > 0.6)
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          tint(buf, x + dx, y + dy, [240, 236, 120], 0.5, true);
    }
  }
  if (phase === 'day' && season !== 'autumn') {
    // Butterflies wander over the flowers.
    const wings = ['#ffffff', '#ffd84a', '#ff9a4a', '#a8c8ff'].map(hex);
    for (let i = 0; i < 4; i++) {
      const x = 50 + i * 48 + 34 * Math.sin(t * 0.23 + i * 2) + 9 * Math.sin(t * 1.1 + i);
      const y = 246 + (i % 2) * 22 + 12 * Math.sin(t * 0.37 + i * 1.3) + 3 * Math.sin(t * 2.3 + i);
      const open = Math.sin(t * 13 + i * 2) > 0;
      put(front, x, y, [40, 30, 30]);
      for (const sgn of [-1, 1]) {
        put(front, x + sgn, y - 1, wings[i]);
        if (open) {
          put(front, x + sgn * 2, y - 1, wings[i]);
          put(front, x + sgn * 2, y - 2, wings[i]);
          put(front, x + sgn, y, wings[i]);
        }
      }
    }
  }
  if (season === 'summer' && phase === 'day')
    for (let i = 0; i < 26; i++) {
      // Pollen drifting up through the light.
      const span = 120;
      const y = H - 10 - ((hash(i + 40) * span + t * (2 + hash(i) * 2)) % span);
      put(near, hash(i + 90) * W + 6 * Math.sin(t * 0.4 + i), y, [255, 252, 214]);
    }
}

/** Paints one frame into the four layer buffers (each DOT_W x DOT_H RGBA). */
export function paintDotScene(buffers: Buf[], t: number, season: Season, phase: Phase) {
  const key = season + phase;
  if (cache?.key !== key) cache = {key, scenery: buildScenery(season, phase), mats: materials(season, phase)};
  const {scenery: s, mats} = cache;
  const [far, trees, near, front] = buffers;
  paintFar(far, s, t, phase);
  swayCopy(trees, s.trees, s.treeSway, t, 2.2);
  paintMist(trees, s, t, season, phase);
  near.set(s.near);
  paintWater(near, s, t);
  paintAnimals(near, s, mats, t);
  swayCopy(front, s.front, s.frontSway, t, 3.2);
  paintAir(near, front, t, season, phase);
}
