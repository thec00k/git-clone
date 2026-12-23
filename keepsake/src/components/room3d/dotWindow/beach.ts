/**
 * Beachfront scene for the dot-grid window: a wide view out to sea (see `VISTAS.beachfront` in gfx.ts and
 * docs/woodland-dot-window.md). Back to front: sky, clouds and hazy far headlands; the lighthouse on its
 * rock, its beam and the gulls; the sea and the beach, which slide more the nearer they are; the sloop, the
 * abandoned rowboat and the shore animals, each a rigid piece on the animals' layer; and a near dune with
 * marram grass and an old sand fence close to the glass.
 */
import type {Phase} from '../../room/RoomFurniture';
import {bird, swayCopy, visit, type Visitor} from './actors';
import {
  buildBeach,
  HZ,
  LIT,
  LAMP,
  POST,
  ROWBOAT,
  shore,
  stamp,
  SUN,
  TOWER,
  VISTA,
  type Scenery,
} from './beachScenery';
import {cap, dot, drawAnimal, ell, footfall, groundShadow, type DrawOpts, type Part} from './creatures';
import {
  bayer,
  clamp,
  grade,
  H,
  hash,
  hex,
  MAX_ACTORS,
  mix,
  noise1,
  put,
  smooth,
  tint,
  W,
  type Buf,
  type Ramp,
  type RGB,
  type Season,
} from './gfx';
import {cloud, rot, stars, type Weather} from './kit';

/** Per actor on the animals' layer: left, top, right, bottom (right and bottom exclusive), row it stands on. */
const BOX = 5;
const lap = (t: number, x: number) => 4 * Math.sin(t * 0.7 + x * 0.02) + 1.5 * Math.sin(t * 1.3 + x * 0.07);
let cache: {key: string; s: Scenery} | null = null;
/** The row where open water ends in each column this tick (the surf sets it). */
const lim = new Float32Array(VISTA.w);

function piperParts(travel: number, moving: number, peck: number, t: number): Part[] {
  const parts: Part[] = [];
  for (const [off, sh] of [
    [0.5, 1],
    [0, 0],
  ]) {
    const foot = footfall(travel / 5 + off, 0, 5, 0.5, 1.6, moving);
    parts.push(
      cap([0, 3.6], [foot[0] * 0.5, 1.8], 0.45, 0.4, 2, sh),
      cap([foot[0] * 0.5, 1.8], [foot[0], foot[1] + 0.3], 0.4, 0.35, 2, sh),
    );
  }
  const bob = moving * 0.4 * Math.sin(travel * 1.3) + (1 - moving) * 0.15 * Math.sin(t * 2);
  const hx = 3.2 + peck * 1.4,
    hy = 8 + bob - peck * 4.2;
  parts.push(
    ell([0, 5.5 + bob * 0.5], 3.7, 2.4, 0.15 - peck * 0.3, 0),
    ell([0.5, 4.7 + bob * 0.5], 2.8, 1.5, 0.1, 1),
    cap([2, 6.5], [hx, hy], 1.2, 1.4, 0),
    ell([hx, hy], 1.6, 1.5, 0, 0),
    cap([hx + 1.2, hy - 0.2 - peck], [hx + 4.4 - peck * 1.6, hy - 0.8 - peck * 2.6], 0.5, 0.3, 2, 0, 2),
    dot([hx + 0.5, hy + 0.4], 2, 3, 0.5),
  );
  return parts;
}

function crabParts(travel: number, moving: number, t: number): Part[] {
  const parts: Part[] = [];
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const w = moving * Math.sin(travel * 1.6 + i * 2.1 + (s > 0 ? 0 : 3.1));
      parts.push(
        cap([s * 2.6, 2.6], [s * (5 + i * 0.8 + w * 0.8), 0.4 + Math.max(0, w) * 1.2], 0.55, 0.4, 0, 1),
      );
    }
  const wave = (1 - moving) * (0.5 + 0.5 * Math.sin(t * 3.2));
  for (const s of [-1, 1]) {
    const cx = s * (5.6 + wave * 0.6),
      cy = 4.6 + wave * 3 * (s > 0 ? 1 : 0.4);
    parts.push(cap([s * 3.2, 3.6], [cx, cy], 0.8, 1, 0), ell([cx + s * 0.6, cy + 0.9], 1.7, 1.3, s * 0.6, 0));
    parts.push(cap([s * 1.4, 4.8], [s * 1.6, 6.4], 0.35, 0.35, 0), dot([s * 1.6, 6.8], 2, 3, 0.6));
  }
  parts.push(ell([0, 3.2], 4.3, 2.6, 0, 0));
  return parts;
}

function dolphinParts(angle: number): Part[] {
  const r = (x: number, y: number) => rot([x, y], angle);
  return [
    cap(r(-12, 0), r(-15.5, 2.8), 1, 0.5, 0, 1),
    cap(r(-12, 0), r(-15.5, -2.4), 1, 0.5, 0, 1),
    cap(r(-8, 0), r(-12, 0), 2, 1, 0),
    cap(r(0.5, 2.6), r(-2.6, 6.6), 1.7, 0.5, 0, 1),
    cap(r(-8, 0), r(4, 0.2), 2.2, 3.5, 0),
    cap(r(4, 0.2), r(9, 0), 3.5, 2, 0),
    cap(r(-4, -1.4), r(8, -1.3), 1.2, 1.4, 1),
    cap(r(9, -0.4), r(12.8, -0.8), 1, 0.6, 0),
    cap(r(4, -2.6), r(1, -5.6), 1.2, 0.5, 0, 1),
    dot(r(8.6, 0.8), 2, 3, 0.55),
  ];
}

function sealParts(up: number, t: number): Part[] {
  const breathe = 0.2 * Math.sin(t * 1.1);
  const hx = 9.5 - up * 2,
    hy = 6.4 + up * 6.5;
  return [
    cap([-9, 3.2], [-14, 2.6 + 1.2 * Math.max(0, Math.sin(t * 0.7))], 2.2, 0.9, 0, 1),
    cap([-14, 2.8], [-16.5, 4.6], 0.9, 0.5, 0, 1),
    cap([-9, 3.2], [3.5, 4.2 + breathe], 3, 4.4, 0),
    cap([3.5, 4.2], [hx - 1.5, hy - 1], 4, 2.7, 0),
    ell([hx, hy], 2.7, 2.4, 0.2, 0),
    cap([hx + 1.5, hy - 0.4], [hx + 3.3, hy - 0.8], 1.3, 0.9, 0),
    dot([hx + 3.9, hy - 0.5], 2, 3, 0.6),
    dot([hx + 1.1, hy + 0.8], 2, 3, 0.55),
    cap([2.5, 2.6], [6, 0.6], 1.5, 0.8, 0, 1),
    cap([-2, 2.4], [5, 2.2], 1.5, 1.6, 1),
  ];
}

function turtleParts(travel: number, moving: number): Part[] {
  const s = moving * Math.sin(travel * 0.9);
  return [
    cap([3.4, 2.2], [6 + s * 1.8, 0.4], 1.4, 0.7, 1, 1),
    cap([-3.6, 2], [-6.4 - s * 1.2, 0.5], 1.2, 0.6, 1, 1),
    cap([-5.5, 2.6], [-7.4, 2.2], 0.7, 0.4, 1),
    cap([5, 3], [8, 3.8 + s * 0.3], 1.4, 1.4, 1),
    dot([8.5, 4.3], 2, 3, 0.5),
    ell([0, 3.6], 5.8, 3.5, 0, 0),
    ell([0, 2.2], 5.2, 1.2, 0, 1, 1),
  ];
}

function gullParts(look: number, t: number): Part[] {
  const hx = 3.2 + look * 0.5;
  return [
    cap([0.4, 3], [0.6, 0.2], 0.4, 0.4, 3, 0, 2),
    cap([-0.6, 3], [-0.6, 0.2], 0.4, 0.4, 3, 0, 2),
    cap([-3, 5.6], [-7, 4.6], 1.6, 0.5, 2),
    ell([0, 5.2], 4.4, 2.7, 0.12, 0),
    ell([-1.2, 5.8], 3.6, 1.8, 0.1, 1),
    ell([hx, 8.6 + 0.15 * Math.sin(t * 1.4)], 1.9, 1.8, 0, 0),
    cap([hx + 1.5, 8.5], [hx + 3.8, 8], 0.6, 0.35, 3, 0, 1),
    dot([hx + 0.7, 9], 2, 3, 0.5),
  ];
}

// Routes are [time, column, what to do there]. The stops are where the room's opening view looks.
const PIPER: Visitor = {
  chance: 0.8,
  loop: 46,
  baseline: HZ + 38,
  route: [
    [2, -10, 'walk'],
    [11, 238, 'walk'],
    [14, 238, 'graze'],
    [17, 318, 'walk'],
    [20, 318, 'graze'],
    [32, 652, 'walk'],
  ],
};
/** The crab comes up out of the sand ('alert'), scuttles and stops, and digs itself in again ('graze'). */
const CRAB: Visitor = {
  chance: 0.75,
  loop: 43,
  baseline: HZ + 61,
  route: [
    [3, 372, 'walk'],
    [4.5, 372, 'alert'],
    [10, 318, 'walk'],
    [14, 318, 'still'],
    [20, 250, 'walk'],
    [24, 250, 'still'],
    [29, 216, 'walk'],
    [30.5, 216, 'graze'],
  ],
};
const TURTLE: Visitor = {
  chance: 0.6,
  loop: 200,
  baseline: HZ + 68,
  route: [
    [4, -16, 'walk'],
    [70, 250, 'walk'],
    [80, 250, 'still'],
    [178, 656, 'walk'],
  ],
};

/** Where the sloop is: she beats up and down the open water, coming about at each end. */
function sloopAt(t: number) {
  const span = 232,
    p = (t * 1.1 + 36) % (2 * span),
    along = p < span ? p : 2 * span - p;
  // Seen end-on as she turns: `s` is her length on the canvas, negative when the bow points left.
  return {x: 190 + along, s: (p < span ? 1 : -1) * clamp(Math.min(along, span - along) / 6, 0.25, 1)};
}

function paintSea(out: Buf, s: Scenery, t: number) {
  const crest = mix(s.sea[0], s.foam, 0.6);
  const cut = s.rough ? 0.72 : 0.86;
  for (let y = HZ + 1; y < HZ + 48; y++) {
    const d = y - HZ,
      ph = 30 * Math.log(1 + d / 6) - t * 0.9;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      if (y >= lim[x]) continue;
      const v = Math.sin(ph + s.swell[row + x] * 7);
      if (v > cut) tint(out, x, y, crest, (v - cut) * (s.rough ? 2.4 : 3.2));
      else if (v < -0.9) tint(out, x, y, s.sea[3], 0.3);
    }
  }
}

/**
 * The wave that runs up the sand and slides back, with a foam edge and a wet sheen behind it. `lim` gets the
 * row where open water ends in each column.
 */
function paintSurf(out: Buf, s: Scenery, t: number) {
  for (let x = 0; x < W; x++) {
    const far = clamp((shore(x) - HZ - 10) / 16, 0.25, 1); // the far end of the beach: smaller waves
    const top = Math.round(shore(x)) - 7,
      edge = shore(x) + lap(t, x) * far,
      reach = shore(x) + 6.5 * far;
    lim[x] = edge - 1.5;
    for (let y = top; y <= reach; y++) {
      if (y < edge - 1.5) {
        // open water
        const i = (y * W + x) * 4;
        out[i] = s.water[i];
        out[i + 1] = s.water[i + 1];
        out[i + 2] = s.water[i + 2];
      } else if (y <= edge + 1.5 * far)
        put(out, x, y, hash(x * 3.1 + Math.floor(t * 3)) > 0.2 ? s.foam : s.sea[0]);
      else {
        tint(out, x, y, s.sea[2], 0.3 * (1 - (y - edge) / (reach - edge + 1)));
        // Lacy foam left behind as the wave slides back.
        if (y < edge + 5 && hash(x * 1.7 + y * 9.1) > 0.8) tint(out, x, y, s.foam, 0.7);
      }
    }
    // Breakers further out.
    if (far < 0.9) continue;
    const by = shore(x) - 12 + 2 * Math.sin(t * 0.7 + x * 0.05 + 2);
    if (noise1(x * 0.11 + t * 0.3) > 0.42) tint(out, x, by, s.foam, 0.85);
    const by2 = shore(x) - 19 + 1.5 * Math.sin(t * 0.6 + x * 0.04);
    if (noise1(x * 0.07 - t * 0.2 + 40) > 0.6) tint(out, x, by2, s.foam, 0.6);
  }
}

/** One full-size picture to draw an actor on before it is moved to the animals' layer. */
let stage: Buf = new Uint8ClampedArray(0);
/** Clears a part of the stage and returns it, clipped to the rows the animals' layer has. */
function clearStage(x0: number, y0: number, x1: number, y1: number): [number, number, number, number] {
  if (stage.length !== W * H * 4) stage = new Uint8ClampedArray(W * H * 4);
  x0 = Math.max(0, Math.floor(x0));
  x1 = Math.min(W, Math.ceil(x1));
  y0 = Math.max(VISTA.actorsTop, Math.floor(y0));
  y1 = Math.min(H, Math.ceil(y1));
  for (let y = y0; y < y1 && x1 > x0; y++) stage.fill(0, (y * W + x0) * 4, (y * W + x1) * 4);
  return [x0, y0, x1, y1];
}
/**
 * Moves what `src` holds inside a box onto the animals' layer as actor `id`, with its number in the alpha
 * channel, and records where it is and the row it stands on. The shader then slides it as one rigid piece
 * by the amount the sea or sand slides at that row.
 */
function place(
  actors: Buf,
  boxes: Float32Array,
  id: number,
  feet: number,
  src: Buf,
  [x0, y0, x1, y1]: [number, number, number, number],
) {
  if (id >= MAX_ACTORS) return;
  const top = VISTA.actorsTop,
    mark = 255 - id * 24;
  let minX = W,
    maxX = -1,
    minY = H,
    maxY = -1;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      if (!src[i + 3]) continue;
      const j = ((y - top) * W + x) * 4;
      actors[j] = src[i];
      actors[j + 1] = src[i + 1];
      actors[j + 2] = src[i + 2];
      actors[j + 3] = mark;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  if (maxX >= 0) boxes.set([minX, minY, maxX + 1, maxY + 1, feet], id * BOX);
}

function actor(
  out: Buf,
  s: Scenery,
  phase: Phase,
  mats: Ramp[],
  parts: Part[],
  x: number,
  baseline: number,
  scale: number,
  flip: boolean,
) {
  const o: DrawOpts = {
    x: Math.round(x),
    baseline,
    scale,
    flip,
    light: LIT[phase],
    mats,
    outline: s.mats.outline,
  };
  drawAnimal(out, parts, o);
}

/** A pod of dolphins crossing the open water in a few leaps, now and then. They are part of the sea layer. */
function paintDolphins(sea: Buf, s: Scenery, t: number, season: Season, phase: Phase) {
  const n = Math.floor(t / 37),
    tt = t % 37;
  if (season === 'winter' || hash(n * 5.3 + 1) >= 0.6) return;
  const dir = hash(n * 2.1) < 0.5 ? 1 : -1,
    x0 = dir > 0 ? 250 + hash(n) * 40 : 432 - hash(n) * 40,
    start = 2 + hash(n * 7.7) * 14,
    surf = HZ + 14 + Math.round(hash(n * 3.9) * 5);
  for (let d = 0; d < 3; d++)
    for (let j = 0; j < 3; j++) {
      const u = (tt - start - j * 2.3 - d * 0.5) / 1.5;
      if (u < -0.1 || u > 1.15) continue;
      const sy = surf + d * 3,
        xs = x0 + dir * (j * 50 - d * 13);
      if (u >= 0 && u <= 1) {
        const x = xs + dir * u * 42,
          y = sy + 3 - 19 * Math.sin(Math.PI * u);
        const ang = Math.atan2(19 * Math.PI * Math.cos(Math.PI * u), 42);
        actor(sea, s, phase, s.mats.dolphin, dolphinParts(ang), x, y, 0.85, dir < 0);
        // Hide whatever is still under the surface.
        for (let yy = sy; yy < sy + 16; yy++)
          for (let xx = Math.round(x) - 18; xx <= x + 18; xx++) {
            const i = (yy * W + xx) * 4;
            sea[i] = s.near[i];
            sea[i + 1] = s.near[i + 1];
            sea[i + 2] = s.near[i + 2];
          }
      }
      // Spray where it leaves and re-enters the water.
      for (const [at0, ex] of [
        [0, xs],
        [1, xs + dir * 42],
      ]) {
        const k = (u - at0) / 0.28;
        if (k < 0 || k > 1) continue;
        for (let p = 0; p < 9; p++) {
          const a = (p / 8 - 0.5) * 2.2;
          put(sea, ex + Math.sin(a) * 7 * k, sy - Math.cos(a) * 7 * k * (1 - k) * 3, s.foam);
        }
        for (let xx = -5; xx <= 5; xx++) tint(sea, ex + xx, sy, s.foam, 0.7 * (1 - k));
      }
    }
}

/**
 * A small sloop working along the coast: hull, cabin, mainsail and jib, rocking on the swell. She is drawn on
 * the stage (to become an actor); her reflection, bow wave and wake go on the sea.
 */
function paintBoat(sea: Buf, x: number, y: number, s: number, t: number, phase: Phase) {
  const lean = Math.sin(t * 0.9 + 1) * 0.04; // the mast tips a little as she rocks
  const c = (h: string, tone = 0.5) => grade(hex(h), phase, tone);
  const sail = c('#fff6e0', 0),
    shade = c('#e4d4b4', 0.2),
    spar = c('#5c3c2c');
  /** A dot of the boat, `o` dots forward of the mast foot. */
  const P = (o: number, row: number, col: RGB) => put(stage, x + Math.round(o * s), row, col);
  const span = (o0: number, o1: number, row: number, col: RGB) => {
    for (let o = o0; o <= o1; o++) P(o, row, col);
  };
  // Reflection first, on the water.
  for (let j = 0; j < 8; j++)
    for (let i = -8; i <= 6; i++)
      if (hash(i * 3.1 + j * 7.7 + Math.floor(t * 3)) > 0.55 + j * 0.045)
        tint(sea, x + Math.round(i * s + Math.sin(t * 2 + j) * 1.2), y + 6 + j, sail, 0.3);
  // Sails: the mainsail aft of the mast, the jib forward of it.
  const mastTop = y - 30;
  for (let k = 0; k < 26; k++) {
    const row = mastTop + 2 + k,
      m = 1 + (26 - k) * lean * 6;
    for (let i = 0; i <= k * 0.5; i++)
      P(m - 1 - i, row, k % 7 === 6 || i === Math.floor(k * 0.5) ? shade : sail);
    if (k > 3) for (let i = 0; i <= (k - 3) * 0.48; i++) P(m + 2 + i, row, i > (k - 3) * 0.3 ? sail : shade);
    P(m, row, spar);
  }
  const top = 1 + 26 * lean * 6;
  P(top, mastTop, spar);
  P(top, mastTop + 1, spar);
  const fly = Math.sin(t * 5) > 0 ? 0 : 1;
  span(top - 3, top - 1, mastTop + fly, c('#d0443c'));
  span(-13, 0, y - 3, spar); // boom
  // Cabin with a porthole, lit after dark.
  const lit = phase !== 'day';
  span(-6, 3, y - 2, c('#f0ece0', 0.2));
  span(-6, 3, y - 1, c('#f0ece0', 0.2));
  span(-6, 3, y - 3, c('#7a4c38'));
  P(-3, y - 1, lit ? [255, 222, 140] : c('#2c3c50'));
  P(0, y - 1, lit ? [255, 222, 140] : c('#2c3c50'));
  // Hull: a white rail, a navy side and a red boot, with a raked bow and a counter stern.
  for (let j = 0; j < 5; j++)
    span(-13 + j, 14 - j * 1.6, y + j, j === 0 ? c('#f4f0e4', 0.2) : j < 3 ? c('#2c4a6c') : c('#8c342c'));
  P(15, y, c('#f4f0e4', 0.2));
  span(14, 18, y - 1, spar); // bowsprit
  if (lit) {
    P(top, mastTop, [255, 236, 170]);
    P(top, mastTop - 1, [255, 226, 150]);
  }
  // Bow wave and a broken wake astern.
  const foam: RGB = grade([255, 255, 255], phase, 0);
  for (let i = 0; i < 4; i++) put(sea, x + Math.round((12 - i) * s), y + 4 + (i > 1 ? 1 : 0), foam);
  for (let i = 0; i < 16; i++)
    if (hash(i * 5.3 + Math.floor(t * 4)) > 0.4)
      put(sea, x + Math.round((-12 - i * 1.5) * s), y + 4 + (i & 1), foam);
}

/**
 * The sloop, the rowboat and the shore animals. Each goes on the animals' layer as one rigid piece, farthest
 * first, so a nearer one is drawn over it and gets the higher number; shadows and wakes stay on the sea and
 * sand. Returns whether anything on the layer moves.
 */
function paintActors(
  sea: Buf,
  actors: Buf,
  boxes: Float32Array,
  s: Scenery,
  t: number,
  season: Season,
  phase: Phase,
  weather: Weather,
) {
  const light = LIT[phase];
  let id = 0,
    moving = false;
  const animal = (feet: number, box: [number, number, number, number], draw: () => void, burrow = H) => {
    const at = clearStage(...box);
    draw();
    at[3] = Math.min(at[3], burrow);
    place(actors, boxes, id++, feet, stage, at);
    moving = true;
  };
  actors.fill(0);
  // Glitter on the water under the sun or moon. It has to stay under it, so it rides here, not on the sea.
  if (!s.rough) {
    const tick = Math.floor(t * 4),
      sunX = SUN[phase][0],
      first = phase === 'dusk' ? 7 : 1, // at dusk it starts in front of the lighthouse rock
      spark = mix(s.sea[0], phase === 'dusk' ? [255, 226, 160] : [255, 255, 255], 0.75);
    animal(HZ, [sunX - 13, HZ + 1, sunX + 14, HZ + 29], () => {
      for (let i = 0; i < 90; i++) {
        const y = HZ + first + Math.floor(hash(i * 3.3 + tick * 0.37) ** 1.8 * (28 - first));
        const x = Math.round(sunX + (hash(i * 9.1 + tick * 1.3) - 0.5) * 2 * (3 + (y - HZ) * 0.3));
        if (y < lim[x]) put(stage, x, y, spark);
      }
    });
  }
  // A sloop along the coast in fair weather.
  if (weather === 'clear' && season !== 'winter') {
    const {x, s: len} = sloopAt(t),
      y = HZ + 12 + Math.round(0.9 * Math.sin(t * 0.9));
    animal(HZ + 15, [x - 24, y - 34, x + 24, y + 6], () => paintBoat(sea, Math.round(x), y, len, t, phase));
  }
  // A seal hauled out on the rocks in the cold months.
  if ((season === 'winter' || season === 'autumn') && hash(Math.floor(t / 120) + 5) < 0.8) {
    const up = smooth(0.55, 0.8, Math.sin(t * 0.23)) * (0.8 + 0.2 * Math.sin(t * 2.1));
    const [x, y] = s.sealAt;
    animal(y, [x - 26, y - 24, x + 26, y + 3], () =>
      actor(stage, s, phase, s.mats.seal, sealParts(up, t), x, y, 1.15, true),
    );
  }
  // Sandpipers run the waterline in a little group, stopping to probe the sand.
  const pipers = [0, 1, 2].map(i => visit(PIPER, 1, t, i * 0.7));
  const lead = pipers.find(v => v);
  if (lead)
    animal(lead.baseline, [lead.st.x - 50, lead.baseline - 22, lead.st.x + 50, lead.baseline + 6], () =>
      pipers.forEach((v, i) => {
        if (!v) return;
        const st = v.st,
          x = st.x - st.dir * i * 9,
          base = v.baseline + i * 3 - 3;
        groundShadow(sea, x, base, 4 * 1.15, light);
        actor(
          stage,
          s,
          phase,
          s.mats.piper,
          piperParts(Math.abs(st.x), st.moving, st.graze * (0.5 + 0.5 * Math.sin(t * 9 + i)), t),
          x,
          base,
          1.15,
          st.dir < 0,
        );
      }),
    );
  // The rowboat lies where she was left.
  const {x: bx, len, keel} = ROWBOAT;
  place(actors, boxes, id++, keel, s.rowboat, [bx - 18, keel - 28, bx + len + 18, keel + 9]);
  const crab = visit(CRAB, 2, t);
  if (crab && season !== 'winter') {
    const {st, baseline} = crab;
    // Coming up out of the sand, or digging in: the part below the surface is cut off.
    const sunk = st.stop === 'alert' ? 1 - st.u / st.dur : st.stop === 'graze' ? st.u / st.dur : 0;
    const base = baseline + Math.round(sunk * 11);
    if (!sunk) groundShadow(sea, st.x, baseline, 5 * 1.25, light);
    animal(
      baseline,
      [st.x - 14, baseline - 16, st.x + 14, base + 3],
      () =>
        actor(stage, s, phase, s.mats.crab, crabParts(Math.abs(st.x), st.moving, t), st.x, base, 1.25, false),
      sunk ? baseline + 1 : H,
    );
  }
  // On summer evenings a sea turtle hauls itself along the beach.
  const turtle = season === 'summer' && phase !== 'day' ? visit(TURTLE, 3, t) : null;
  if (turtle) {
    const {st, baseline} = turtle;
    groundShadow(sea, st.x, baseline, 6 * 1.4, light);
    animal(baseline, [st.x - 18, baseline - 16, st.x + 18, baseline + 4], () =>
      actor(
        stage,
        s,
        phase,
        s.mats.turtle,
        turtleParts(Math.abs(st.x), st.moving),
        st.x,
        baseline,
        1.4,
        st.dir < 0,
      ),
    );
  }
  return moving;
}

/** Adds light to the see-through second layer: it tints a painted dot and leaves a faint one on empty sky. */
function glow(buf: Buf, x: number, y: number, c: RGB, k: number) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  if (buf[i + 3] === 255) return tint(buf, x, y, c, k);
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
  buf[i + 3] = Math.max(buf[i + 3], 255 * k);
}

/**
 * The lighthouse at work: the lamp turns once every 12 seconds or so. Seen from the side its beam is a long
 * wedge that shortens as it swings toward or away from the window, and it flares as it points straight at us.
 */
function paintBeam(mid: Buf, t: number, phase: Phase) {
  const warm: RGB = [255, 240, 176];
  const turn = t * 0.52,
    side = Math.cos(turn),
    toward = Math.sin(turn);
  const strength = phase === 'night' ? 0.55 : 0.32;
  const len = Math.abs(side) * 170,
    dir = side > 0 ? 1 : -1;
  for (let d = 3; d < len; d++) {
    const half = 0.6 + d * 0.075,
      fade = (1 - d / len) * strength;
    for (let j = -Math.ceil(half); j <= half; j++) {
      const x = TOWER + dir * d,
        y = Math.round(LAMP + j - d * 0.03);
      const k = fade * (1 - Math.abs(j) / (half + 1));
      if (k > bayer(x, y) * 0.25) glow(mid, x, y, warm, k);
    }
  }
  // The lamp itself always glows; it flares when the beam sweeps across the window.
  const flare = Math.max(0, toward) ** 8,
    r = 5 + Math.round(flare * 16);
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const q = Math.floor((1 - Math.hypot(x, y) / r) ** 2 * 5 + bayer(TOWER + x, LAMP + y)) / 5;
      if (q > 0 && Math.hypot(x, y) < r) glow(mid, TOWER + x, LAMP + y, warm, q * (0.5 + 0.5 * flare));
    }
}

/** Sky, clouds and the far headlands. Painted three times a second: nothing here moves fast. */
function paintFar(far: Buf, s: Scenery, t: number, phase: Phase, weather: Weather) {
  far.set(s.far);
  if (phase === 'night' && weather === 'clear') stars(far, t, 400, HZ - 28);
  // The top row carries on upward in the window, so it stays plain sky.
  far.set(s.far.subarray(0, W * 4));
  const grey = weather !== 'clear';
  for (let i = 0; i < 9; i++) {
    // Low over the horizon: small, slow and hazy. Higher up: the big ones.
    const low = i > 3,
      x = (hash(i * 7.1) * W + t * (low ? 0.22 : 0.45 + hash(i) * 0.4)) % W,
      base = low ? HZ - 13 - hash(i * 5.7) * 24 : HZ - 62 - hash(i * 5.7) * (grey ? 30 : 48);
    // A cloud forms as it leaves one edge of the canvas and thins out before the other, so none is ever
    // cut in half by its own mirror image there.
    const w =
      (low ? 34 + hash(i * 3.3) * 30 : 64 + hash(i * 3.3) * 46) *
      (grey ? 1.6 : 1) *
      smooth(0, 110, x) *
      smooth(W, W - 110, x);
    if (w > 12) cloud(far, x, base + (grey ? -6 : 0), w, low ? s.hazeRamp : s.cloudRamp, LIT[phase], i * 13);
  }
}

/** Gulls wheeling over the water; geese heading south in autumn. They share the lighthouse's layer. */
function paintBirds(mid: Buf, t: number, season: Season, phase: Phase) {
  if (phase === 'night') return;
  const wing = grade(hex('#f4f6f8'), phase, 0),
    darkWing = grade(hex('#39404c'), phase);
  for (let i = 0; i < 3; i++) {
    const a = t * (0.1 + i * 0.023) + i * 2.3,
      near = 0.5 + 0.5 * Math.sin(a); // the low side of its circle is the near side
    bird(
      mid,
      168 + i * 128 + (66 + i * 10) * Math.cos(a),
      HZ - 52 - i * 17 + (9 + i * 3) * Math.sin(a),
      4 + i + 2 * near,
      // It glides most of the way round and beats its wings on the climb.
      Math.cos(a) > 0.2 ? t * 3.4 + i : 0.6 + 0.3 * Math.sin(t * 0.8 + i),
      i % 2 ? darkWing : wing,
    );
  }
  if (season === 'autumn') {
    const u = (t % 97) / 97;
    if (hash(Math.floor(t / 97) + 9) < 0.7)
      for (let k = -4; k <= 4; k++)
        bird(
          mid,
          W + 40 - u * (W + 110) + Math.abs(k) * 7,
          HZ - 96 + Math.abs(k) * 3 + (k < 0 ? 0 : 1),
          3,
          t * 5 + k,
          darkWing,
        );
  }
}

let farKey = '',
  midKey = '',
  actorsKey = '';
/**
 * Paints one frame into the layer buffers: far, the lighthouse's layer, sea and sand, front (canvas size),
 * then the animals' layer (canvas width, rows from VISTA.actorsTop down). Returns where the actors are and
 * which layers were left as they were: the far layer is redone three times a second, the lighthouse's layer
 * six times, and the animals' layer only while something on it moves.
 */
export function paintBeach(buffers: Buf[], t: number, season: Season, phase: Phase, weather: Weather) {
  const key = season + phase + weather;
  if (cache?.key !== key) cache = {key, s: buildBeach(season, phase, weather)};
  const s = cache.s;
  const [far, mid, near, front, actors] = buffers;
  const skip: number[] = [];
  // The page sends the same buffers back each tick, so a layer that is skipped still holds its last picture.
  const nextFar = key + Math.floor(t * 3);
  if (farKey === nextFar) skip.push(0);
  else paintFar(far, s, t, phase, weather);
  farKey = nextFar;
  const nextMid = key + Math.floor(t * 6);
  if (midKey === nextMid) skip.push(1);
  else {
    mid.set(s.mid);
    if (phase !== 'day') paintBeam(mid, t, phase);
    paintBirds(mid, t, season, phase);
  }
  midKey = nextMid;

  near.set(s.near);
  paintSurf(near, s, t);
  paintSea(near, s, t);
  stamp(near, s.reef);
  paintDolphins(near, s, t, season, phase);
  const boxes = new Float32Array(MAX_ACTORS * BOX);
  const moving = paintActors(near, actors, boxes, s, t, season, phase, weather);
  const nextActors = moving ? '' : key;
  if (nextActors && actorsKey === nextActors) skip.push(4);
  actorsKey = nextActors;

  swayCopy(front, s.front, s.frontSway, t, 3.6);
  // A gull on the fence post.
  if (hash(Math.floor(t / 58) * 3.7 + 1) < 0.7) {
    const look = Math.sin(t * 0.5) > 0.3 ? 1 : 0;
    actor(
      front,
      s,
      phase,
      s.mats.gull,
      gullParts(look, t),
      POST.x + 2,
      POST.top - 1,
      1.3,
      Math.sin(t * 0.17) > 0,
    );
  }
  // Spring petals or summer fireflies close to the glass.
  if (season === 'spring' && phase === 'day')
    for (let i = 0; i < 22; i++) {
      const u = (t * (0.03 + hash(i) * 0.025) + hash(i * 3)) % 1;
      put(front, u * (W + 20) - 10, HZ + 6 + hash(i * 7) * 80 + 6 * Math.sin(t + i), [255, 214, 228]);
    }
  if (season === 'summer' && phase !== 'day')
    for (let i = 0; i < 26; i++) {
      const glint = Math.sin(t * (1 + hash(i)) + i * 2);
      if (glint > 0.2)
        tint(
          front,
          hash(i * 3.3) * W + 5 * Math.sin(t * 0.3 + i),
          HZ + 40 + hash(i * 5.1) * 50 + 3 * Math.sin(t * 0.5 + i),
          [236, 255, 150],
          glint,
          true,
        );
    }
  return {boxes, skip};
}
