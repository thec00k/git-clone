/**
 * Scene for the Woodland dot-grid window (see docs/woodland-dot-window.md).
 * A wide pixel picture in five layers (far, trees, near, front, and the animals on their own) that the
 * window shader shows as round dots, looked up by view direction so it stays put like distant country.
 * The still scenery is painted once per season and time of day (scenery.ts); each tick copies it and adds
 * everything that moves. All motion is scripted from the clock, so a given `t` always paints the same frame.
 */
import type {Weather} from './kit';
import type {Phase} from '../../room/RoomFurniture';
import {deerParts, drawAnimal, foxParts, groundShadow, rabbitParts, type DrawOpts} from './creatures';
import {
  bayer,
  clamp,
  grade,
  H,
  hash,
  hex,
  HORIZON,
  mix,
  noise2,
  put,
  ramp,
  smooth,
  MAX_ACTORS,
  tint,
  VISTAS,
  W,
  type Buf,
  type Ramp,
  type RGB,
  type Season,
} from './gfx';
import {bird, swayCopy, visit, type Step, type Visitor} from './actors';
import {buildScenery, FOCUS, ORB, type Scenery} from './scenery';

const TAU = Math.PI * 2;
const VISTA = VISTAS.woodland!;

// Routes are [time, column, what to do there]. The stops are a little right of FOCUS: the opening view
// stands to the right of the window, which slides the meadow about 15 dots left of the far scenery.
// Baselines are rows below the treeline: low enough to stand on open meadow, high enough to show over the sill.
const BUCK: Visitor = {
  chance: 0.75,
  loop: 96,
  baseline: VISTA.horizon + 30,
  route: [
    [3, -40, 'walk'],
    [23, FOCUS - 18, 'walk'],
    [35, FOCUS - 18, 'graze'],
    [43, FOCUS + 52, 'walk'],
    [48, FOCUS + 52, 'alert'],
    [78, 560, 'walk'],
  ],
};
const DOE: Visitor = {
  chance: 0.7,
  loop: 120,
  baseline: VISTA.horizon + 13,
  route: [
    [28, 560, 'walk'],
    [58, FOCUS + 72, 'walk'],
    [71, FOCUS + 72, 'graze'],
    [79, FOCUS + 6, 'walk'],
    [89, FOCUS + 6, 'graze'],
    [115, -40, 'walk'],
  ],
};
const FOX: Visitor = {
  chance: 0.65,
  loop: 70,
  baseline: VISTA.horizon + 45,
  route: [
    [11, 560, 'walk'],
    [28, FOCUS + 50, 'walk'],
    [33.5, FOCUS + 50, 'alert'],
    [36, FOCUS + 16, 'walk'],
    [39, FOCUS + 16, 'alert'],
    [50, -40, 'walk'],
  ],
};
const RABBIT: Visitor = {
  chance: 0.75,
  loop: 56,
  baseline: VISTA.horizon + 37,
  route: [
    [12, -14, 'walk'],
    [21, FOCUS + 70, 'walk'],
    [24, FOCUS + 70, 'alert'],
    [26.5, FOCUS + 96, 'walk'],
    [34, FOCUS + 96, 'still'],
    [44, 540, 'walk'],
  ],
};
/** Flocks: [start, seconds to cross, height, direction, birds, wingspan]. */
const FLOCK_LOOP = 84;
const FLOCKS: [number, number, number, 1 | -1, number, number][] = [
  [0, 21, 174, 1, 5, 4],
  [14, 15, 122, -1, 3, 5],
  [34, 24, 202, -1, 7, 3],
  [53, 16, 156, 1, 4, 5],
  [66, 18, 187, 1, 2, 4],
];

/** Animals grow toward the viewer (the old canvas had 109 rows of meadow; the art keeps that scale). */
const scaleAt = (baseline: number) => 0.62 + 0.78 * ((baseline - HORIZON) / 109);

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

function paintFar(out: Buf, s: Scenery, t: number, phase: Phase) {
  out.set(s.sky);
  if (phase === 'night') {
    const [moonX, moonY] = ORB(phase);
    for (let i = 0; i < 420; i++) {
      const x = Math.round(hash(i) * W),
        y = 3 + Math.round(hash(i + 99) ** 1.3 * (HORIZON - 13));
      if (Math.hypot(x - moonX, y - moonY) < 16) continue; // keep clear of the moon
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
  for (let i = (HORIZON - 175) * W * 4; i < (HORIZON + 8) * W * 4; i += 4)
    if (hills[i + 3]) {
      out[i] = hills[i];
      out[i + 1] = hills[i + 1];
      out[i + 2] = hills[i + 2];
    }
}

/** Birds by day, an owl and the odd shooting star by night: drawn over the trees so they can move every tick. */
function paintSkyLife(out: Buf, t: number, phase: Phase) {
  if (phase === 'night') {
    // An owl glides low over the treetops.
    const ot = (t % 56) - 8;
    if (ot > 0 && ot < 20)
      bird(
        out,
        W + 12 - (ot / 20) * (W + 24),
        HORIZON - 52 + 6 * Math.sin(ot * 0.8),
        6,
        ot * 5.5,
        [208, 200, 184],
      );
    // A shooting star now and then.
    const st = (t % 41) - 6;
    if (st > 0 && st < 0.8)
      for (let j = 0; j < 12; j++)
        put(
          out,
          FOCUS - 70 + st * 130 - j * 1.6,
          70 + st * 54 - j * 0.66,
          mix([18, 30, 62], [255, 255, 236], (1 - j / 12) * (1 - st / 0.8)),
        );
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

let mistRow = new Float32Array(0);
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
  if (mistRow.length !== (W >> 2) + 2) mistRow = new Float32Array((W >> 2) + 2);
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

/** One full-size picture to draw an animal on before it is moved to the animals' layer. */
let stage: Buf = new Uint8ClampedArray(0);
/** Per animal on the animals' layer: left, top, right, bottom (canvas dots, right and bottom exclusive), row of its feet. */
export const BOX = 5;

/**
 * Draws one animal. Its shadow goes on the meadow; the animal goes on its own layer with its number in the
 * alpha channel, and `boxes` records where it is, so the shader can slide each animal as one rigid piece
 * by the amount the ground slides at its feet (the meadow itself slides more toward the viewer).
 */
function animal(
  near: Buf,
  actors: Buf,
  boxes: Float32Array,
  id: number,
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
  groundShadow(near, st.x, baseline, halfLen * scale, s.light);
  if (id >= MAX_ACTORS) return;
  const top = VISTA.actorsTop;
  const x0 = Math.max(0, Math.floor(st.x - 64 * scale)),
    x1 = Math.min(W, Math.ceil(st.x + 64 * scale)),
    y0 = Math.max(top, Math.floor(baseline - 84 * scale)),
    y1 = Math.min(H, baseline + 4);
  if (x1 <= x0) return;
  if (stage.length !== W * H * 4) stage = new Uint8ClampedArray(W * H * 4);
  for (let y = y0; y < y1; y++) stage.fill(0, (y * W + x0) * 4, (y * W + x1) * 4);
  drawAnimal(stage, parts(Math.abs(st.x) / scale), o);
  let minX = W,
    maxX = -1,
    minY = H,
    maxY = -1;
  const mark = 255 - id * 24;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      if (!stage[i + 3]) continue;
      const j = ((y - top) * W + x) * 4;
      actors[j] = stage[i];
      actors[j + 1] = stage[i + 1];
      actors[j + 2] = stage[i + 2];
      actors[j + 3] = mark;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  if (maxX >= 0) boxes.set([minX, minY, maxX + 1, maxY + 1, baseline], id * BOX);
}

function paintAnimals(near: Buf, actors: Buf, boxes: Float32Array, s: Scenery, mats: Mats, t: number) {
  type Job = {y: number; run: (id: number) => void};
  const jobs: Job[] = [];
  const doeV = visit(DOE, 1, t);
  if (doeV) {
    const doe = doeV.st;
    jobs.push({
      y: doeV.baseline,
      run: id =>
        animal(
          near,
          actors,
          boxes,
          id,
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
      run: id =>
        animal(
          near,
          actors,
          boxes,
          id,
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
      run: id =>
        animal(
          near,
          actors,
          boxes,
          id,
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
      run: id =>
        animal(
          near,
          actors,
          boxes,
          id,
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
      run: id =>
        animal(
          near,
          actors,
          boxes,
          id,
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
  // Farthest first, so a nearer animal is drawn over it and gets the higher number.
  jobs.sort((a, b) => a.y - b.y);
  actors.fill(0);
  boxes.fill(0);
  jobs.forEach((j, id) => j.run(id));
}

function paintAir(near: Buf, front: Buf, t: number, season: Season, phase: Phase, weather: Weather) {
  const night = phase === 'night';
  if (season === 'winter') {
    if (weather !== 'snow') return;
    const far = grade(hex('#e8f0fa'), phase, 0),
      close = night ? ([214, 226, 246] as RGB) : grade(hex('#ffffff'), phase, 0);
    for (let i = 0; i < 330; i++) {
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
    const n = season === 'autumn' ? 92 : 72;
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
    for (let i = 0; i < 70; i++) {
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
      const x = FOCUS - 90 + i * 58 + 34 * Math.sin(t * 0.23 + i * 2) + 9 * Math.sin(t * 1.1 + i);
      const y = HORIZON + 40 + (i % 2) * 22 + 12 * Math.sin(t * 0.37 + i * 1.3) + 3 * Math.sin(t * 2.3 + i);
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
    for (let i = 0; i < 54; i++) {
      // Pollen drifting up through the light.
      const span = 120;
      const y = H - 10 - ((hash(i + 40) * span + t * (2 + hash(i) * 2)) % span);
      put(near, hash(i + 90) * W + 6 * Math.sin(t * 0.4 + i), y, [255, 252, 214]);
    }
}

let farKey = '';
let actorsBefore = true;
/**
 * Paints one frame into the layer buffers: far, trees, near and front (canvas size), then the animals' layer
 * (canvas width, rows from VISTA.actorsTop down). Returns where the animals are, and whether the far layer
 * was repainted: it only holds sky, slow clouds and the mountains, so it is redone three times a second.
 */
export function paintDotScene(buffers: Buf[], t: number, season: Season, phase: Phase, weather: Weather) {
  const key = season + phase;
  if (cache?.key !== key) cache = {key, scenery: buildScenery(season, phase), mats: materials(season, phase)};
  const {scenery: s, mats} = cache;
  const [far, trees, near, front, actors] = buffers;
  const boxes = new Float32Array(MAX_ACTORS * BOX);
  // The page sends the same buffers back each tick, so the far picture from last time is still in them.
  const nextFar = key + Math.floor(t * 3);
  const farChanged = farKey !== nextFar;
  if (farChanged) paintFar(far, s, t, phase);
  farKey = nextFar;
  swayCopy(trees, s.trees, s.treeSway, t, 2.2);
  paintMist(trees, s, t, season, phase);
  paintSkyLife(trees, t, phase);
  near.set(s.near);
  paintWater(near, s, t);
  paintAnimals(near, actors, boxes, s, mats, t);
  swayCopy(front, s.front, s.frontSway, t, 3.2);
  paintAir(near, front, t, season, phase, weather);
  // With no animal about, now or last tick, the animals' layer is still empty and need not be sent again.
  const actorsNow = boxes.some(v => v > 0);
  const skip = [...(farChanged ? [] : [0]), ...(actorsNow || actorsBefore ? [] : [4])];
  actorsBefore = actorsNow;
  return {boxes, skip};
}
