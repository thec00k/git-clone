/**
 * Sky Castle scene for the dot-grid window: a wide view over a sea of cloud to a far citadel, with floating
 * islands at several distances and the animals of the high air. It is painted for the vista shader
 * (`VISTAS` in gfx.ts): there is no ground, so depth comes from air. The far sky never slides, the citadel
 * slides a little, the middle air and the cloud sea more (the sea sheared by row), two islands each at their
 * own rate on the animals' layer, and a near ledge and a hanging rock most.
 */
import type {Phase} from '../../room/RoomFurniture';
import {bird, swayCopy} from './actors';
import {cap, dot, drawAnimal, ell, type DrawOpts, type Part} from './creatures';
import {
  grade,
  H,
  hash,
  hash2,
  hex,
  line,
  MAX_ACTORS,
  mix,
  newBuf,
  noise1,
  noise2,
  put,
  ramp,
  smooth,
  tint,
  VISTAS,
  W,
  type Buf,
  type Ramp,
  type RGB,
  type Season,
} from './gfx';
import {
  at,
  ball,
  cloud,
  gradient,
  LIGHTS,
  orb,
  pick,
  rect,
  stars,
  type Light,
  type Stops,
  type Weather,
} from './kit';

const V = VISTAS['sky-castle']!;
/** Far edge of the cloud sea (canvas row). */
const E = V.horizon;
/** Column of the citadel's great spire: the room's opening view looks here. */
const KEEP = 208;
/** Height of that spire above the cloud sea. */
const SPIRE = 72;
/** The near ledge the heron lands on: centre column, top row, half width, seed. */
const LEDGE = [331, E + 9, 96, 17] as const;
/** Column where the large island's waterfall leaves its edge. */
const FALL = 115;
/** The sun and moon stand to the right of the citadel at every hour, so the light always comes from there. */
const LIGHT: Record<Phase, Light> = {...LIGHTS, dusk: [0.75, -0.4]};
/** The sea is lit more softly, so each billow shows a bright crest over a shaded body, not a white disc. */
const SEA_LIGHT = {
  day: [0.34, -0.5],
  dusk: [0.52, -0.28],
  night: [0.31, -0.48],
} as const;
const SKY: Record<Phase, Stops> = {
  day: [
    [0, '#2c6fd0'],
    [0.55, '#5ea8ec'],
    [0.88, '#a2cef4'],
    [1, '#d8eafa'],
  ],
  dusk: [
    [0, '#2c2c6c'],
    [0.4, '#8c4c94'],
    [0.72, '#f08c7c'],
    [1, '#ffd89c'],
  ],
  night: [
    [0, '#05081c'],
    [0.6, '#101c48'],
    [1, '#2c4878'],
  ],
};
const CROWN: Record<Season, string[][]> = {
  spring: [
    ['#ffd6e6', '#f6a8c8', '#d87ca8', '#a85884'],
    ['#c4e89c', '#8cc86c', '#5c9c54', '#3a7048'],
  ],
  summer: [
    ['#a8dc7c', '#6cb858', '#448c4c', '#2c6444'],
    ['#c8e88c', '#8cc464', '#5c984c', '#3c6c44'],
  ],
  autumn: [
    ['#ffc45c', '#f08c34', '#c45c2c', '#883c2c'],
    ['#ffe07c', '#e8b044', '#b87c34', '#80542c'],
  ],
  winter: [
    ['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'],
    ['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'],
  ],
};
const TURF: Record<Season, string[]> = {
  spring: ['#b8e488', '#84c464', '#589850', '#3a6c48'],
  summer: ['#a4d874', '#70b454', '#488848', '#30603c'],
  autumn: ['#dcc870', '#b49c50', '#88743c', '#5c5034'],
  winter: ['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'],
};
const VINE: Record<Season, string[]> = {
  spring: ['#d8b8ff', '#b088f0', '#8460cc', '#5c4498'],
  summer: ['#a4d874', '#70b454', '#488848', '#30603c'],
  autumn: ['#ffb050', '#e87038', '#b84430', '#7c2c2c'],
  winter: ['#ffffff', '#e0ecf8', '#b8cce4', '#8ca4c4'],
};
const ROCK = ['#d8c8b8', '#a8988c', '#786c6c', '#504854'];

type Scenery = {
  far: Buf;
  keep: Buf;
  sea: Buf;
  front: Buf;
  frontSway: Uint8Array;
  /** The two middle islands on the animals' layer, and where they are (DotGridWindow `BOX`). */
  actors: Buf;
  boxes: Float32Array;
  cloudRamp: Ramp;
  seaRamp: Ramp;
  farCloud: Ramp;
  fall: Ramp;
  koi: Ramp[];
  whale: Ramp[];
  heron: Ramp[];
  outline: RGB;
};
let cache: {key: string; s: Scenery} | null = null;

type Tools = {
  phase: Phase;
  season: Season;
  light: Light;
  rock: Ramp;
  turf: Ramp;
  snowy: boolean;
};

/** Row of an island's grassy top at column x. */
const lipAt = (x: number, cx: number, top: number, half: number, seed: number) =>
  top + 3 * ((x - cx) / half) ** 2 + noise1(x * 0.15 + seed) * 2;

/** A floating island: turf on top, rock tapering to a ragged point underneath. */
function island(
  buf: Buf,
  cx: number,
  top: number,
  half: number,
  depth: number,
  seed: number,
  k: Tools,
  roots = true,
) {
  for (let x = Math.round(cx - half); x <= cx + half; x++) {
    const u = (x - cx) / half;
    const lip = lipAt(x, cx, top, half, seed);
    const bottom =
      lip +
      4 +
      depth *
        (1 - Math.abs(u) ** 1.5) *
        (0.55 + 0.6 * noise1(x * 0.11 + seed * 3)) *
        (0.8 + 0.3 * noise1(x * 0.5 + seed));
    for (let y = Math.round(lip); y <= bottom; y++) {
      const d = y - lip;
      if (d < 3.5 + 1.5 * noise1(x * 0.7 + seed)) {
        put(buf, x, y, pick(k.turf, 0.15 + d * 0.2 - u * 0.15, x, y, 0.3));
        continue;
      }
      const strata = noise2(x * 0.12 + seed, y * 0.4) * 0.35;
      put(buf, x, y, pick(k.rock, 0.2 + (d / (depth + 6)) * 0.6 - u * 0.2 + strata, x, y, 0.3));
    }
    // Roots and trailing plants under the lip.
    if (roots && hash(x * 3.7 + seed) > 0.86 && Math.abs(u) < 0.9)
      for (let j = 0; j < 4 + hash(x + seed) * 9; j++)
        put(buf, x + Math.round(Math.sin(j * 0.6 + x)), bottom + j, k.turf[3]);
  }
}

function tree(buf: Buf, x: number, base: number, h: number, crown: Ramp, k: Tools, seed: number) {
  const trunk = ramp(['#a88464', '#7c5c48', '#583e38', '#38282c'], k.phase);
  const girth = h > 36 ? 1 : 0;
  for (let j = 0; j < h; j++) {
    put(buf, x, base - j, trunk[1]);
    put(buf, x + 1, base - j, trunk[2]);
    if (girth) put(buf, x + 2, base - j, trunk[3]);
    if (j < h * 0.3 || girth) put(buf, x - 1, base - j, trunk[0]);
  }
  if (k.season === 'winter') {
    for (let b = 0; b < 7; b++) {
      const a = -1.57 + (b - 3) * 0.42,
        len = h * (0.35 + hash(seed + b) * 0.3),
        y0 = base - h * (0.55 + (b % 3) * 0.14);
      line(buf, x, y0, x + Math.cos(a) * len, y0 + Math.sin(a) * len, trunk[2]);
      ball(buf, x + Math.cos(a) * len, y0 + Math.sin(a) * len - 1, 2.4 + girth, 1.4 + girth, crown, k.light);
    }
    return;
  }
  const r = h * 0.42;
  for (const [dx, dy, s] of [
    [-0.7, 0.25, 0.7],
    [0.75, 0.2, 0.72],
    [0, 0.05, 0.9],
    [-0.35, -0.45, 0.7],
    [0.4, -0.5, 0.66],
  ])
    ball(
      buf,
      x + dx * r + (hash(seed + dx) - 0.5) * 2,
      base - h - dy * r + r * 0.4,
      r * s,
      r * s * 0.9,
      crown,
      k.light,
    );
}

/** Blends `c` over a layer pixel by `k`. An empty pixel stays see-through, so the layers behind show. */
function veil(out: Buf, x: number, y: number, c: RGB, k: number) {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H || k <= 0) return;
  const i = (y * W + x) * 4,
    a = out[i + 3] / 255,
    both = a + k * (1 - a);
  for (let j = 0; j < 3; j++) out[i + j] = (out[i + j] * a * (1 - k) + c[j] * k) / both;
  out[i + 3] = 255 * both;
}

/**
 * The far citadel: one great cluster of pearl needles rising out of mist where the cloud sea ends, uneven in
 * height, with a thin halo behind the tallest. Deliberately plain: a few large shapes, slit windows and one
 * tall gate.
 */
function castle(buf: Buf, cx: number, base: number, k: Tools, haze: RGB, lit: boolean) {
  // After dark the stone keeps a light of its own.
  const pearl = ramp(['#ffffff', '#eef0ff', '#ccd4f8', '#a4b0e8'], k.phase, 0.18, haze).map(c =>
    k.phase === 'night' ? mix(c, hex('#cfdcff'), 0.3) : c,
  ) as unknown as Ramp;
  const mist = ramp(['#ffffff', '#f0f4ff', '#d8e0f8', '#b8c4ec'], k.phase, 0.35, haze);
  const halo = grade(hex('#fff4c4'), k.phase, 0);
  const glow: RGB = lit ? [255, 232, 160] : pearl[3];
  const TALL = SPIRE + 2,
    mainX = cx - 3;
  // The halo first, so the spires stand in front of it: a fine ring and a fainter dotted one outside.
  const hy = base - TALL + 25;
  for (let y = -30; y <= 30; y++)
    for (let x = -30; x <= 30; x++) {
      const d = Math.hypot(x, y);
      if (Math.abs(d - 22) < 0.7) veil(buf, mainX + x, hy + y, halo, 0.85);
      else if (Math.abs(d - 26.5) < 0.6 && (x + y) & 1) veil(buf, mainX + x, hy + y, halo, 0.5);
    }
  /** A needle that swells smoothly from its point to its foot, fading into mist at the bottom. */
  const needle = (dx: number, foot: number, h: number) => {
    const mx = cx + dx,
      top = base - h;
    for (let y = top; y <= base; y++) {
      const f = (y - top) / h,
        hw = foot * (0.1 + 0.9 * f ** 1.3);
      for (let x = Math.round(mx - hw); x <= mx + hw; x++) {
        const v = (mx - x) / (hw + 0.5); // the right faces are lit
        put(buf, x, y, pearl[(v < -0.3 ? 0 : v < 0.4 ? 1 : 2) + (f > 0.55 && v >= 0.4 ? 1 : 0)]);
        tint(buf, x, y, haze, smooth(0.7, 1, f) * 0.6);
      }
    }
    // Slit windows in two columns, only where the needle is wide enough.
    for (let y = top + Math.round(h * 0.35); y < base - 9; y += 8)
      for (const u of [-0.4, 0.3]) {
        const hw = foot * (0.1 + 0.9 * ((y - top) / h) ** 1.3);
        if (hw >= 3) rect(buf, Math.round(mx + u * hw), y, Math.round(mx + u * hw), y + 2, glow);
      }
    line(buf, mx, top, mx, top - 4, halo);
  };
  for (const [dx, foot, h] of [
    [-29, 3.5, 19],
    [27, 4, 25],
    [-21, 5.5, 31],
    [20, 6, 39],
    [-13, 7.5, 48],
    [10, 8, 60],
    [-3, 11.5, TALL],
  ])
    needle(dx, foot, h);
  // One tall pointed gate in the great spire.
  for (let j = 0; j < 15; j++) {
    const half = Math.min(2, Math.floor(j / 2));
    rect(buf, mainX - half, base - 18 + j, mainX + half, base - 3, glow);
  }
  // Mist pooled round the foot, thinning to a veil at its edges.
  for (let i = 0; i < 11; i++)
    ball(
      buf,
      cx - 50 + i * 10 + hash(i * 3.3) * 6,
      base - 2 + hash(i * 1.7) * 3,
      7 + hash(i * 5.1) * 6,
      4,
      mist,
      k.light,
      base,
    );
  for (let y = base - 10; y <= base; y++)
    for (let x = cx - 70; x <= cx + 66; x++) {
      const thick = (1 - Math.abs(x - cx) / 70) * smooth(base - 10, base - 1, y);
      if (hash2(x, y) < thick && !buf[(y * W + x) * 4 + 3]) put(buf, x, y, mist[1]);
    }
}

function build(season: Season, phase: Phase, weather: Weather): Scenery {
  const far = newBuf(),
    keep = newBuf(),
    sea = newBuf(),
    front = newBuf(),
    frontSway = new Uint8Array(W * H);
  const light = LIGHT[phase],
    grey = weather !== 'clear',
    snowy = season === 'winter' || weather === 'snow';
  const overcast = grade(hex('#8690a0'), phase);
  const haze = mix(at(SKY[phase], 0.8), overcast, grey ? 0.6 : 0);
  const turf = snowy ? TURF.winter : TURF[season];
  const k: Tools = {phase, season, light, snowy, rock: ramp(ROCK, phase), turf: ramp(turf, phase)};
  const hazed = (by: number): Tools => ({
    ...k,
    rock: ramp(ROCK, phase, by, haze),
    turf: ramp(turf, phase, by * 0.9, haze),
  });
  const cloudRamp = grey
    ? ramp(['#c8d0d8', '#a4aebc', '#808c9c', '#606c80'], phase)
    : ramp(['#ffffff', '#e8f0fa', '#c4d6ee', '#9cb8e0'], phase);
  const farCloud = cloudRamp.map(c => mix(c, haze, 0.5)) as unknown as Ramp;
  // The sea is shaded a step deeper than the clouds above it, so its billows keep their form.
  const seaRamp = grey ? cloudRamp : ramp(['#ffffff', '#d8e5f7', '#aac3e8', '#86a4d6'], phase);
  const crowns = CROWN[snowy ? 'winter' : season];

  // Far: the sky, the sun or moon, cloud towers standing on the horizon and a few islets almost lost in haze.
  // Rows above 24 are one flat colour, because the shader carries the top row on upward.
  gradient(far, SKY[phase], 24, E, 0, H, 32);
  if (grey) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tint(far, x, y, overcast, 0.6);
  else
    orb(
      far,
      phase === 'dusk' ? 236 : phase === 'day' ? 248 : 250,
      phase === 'dusk' ? E - 24 : phase === 'day' ? E - 168 : E - 150,
      phase === 'dusk' ? 13 : phase === 'day' ? 9 : 10,
      phase === 'dusk' ? 80 : 40,
      hex(phase === 'night' ? '#f4f6ea' : phase === 'dusk' ? '#fff0b0' : '#fffbe6'),
      hex(phase === 'night' ? '#9db4dc' : phase === 'dusk' ? '#ffc070' : '#fff6d0'),
      phase === 'night' ? 0.5 : 0.8,
    );
  // Each tower is drawn from its top tier down, so a lower, wider tier hides the flat base of the one above.
  for (const [x, y, w, seed] of [
    [440, -104, 46, 1],
    [418, -80, 84, 2],
    [436, -54, 112, 3],
    [398, -28, 156, 4],
    [414, 4, 236, 5],
    [66, -30, 56, 6],
    [22, -16, 96, 7],
    [48, 4, 176, 8],
  ])
    cloud(far, x, E + y, w, farCloud, light, seed * 13);
  for (const [x, y, half, depth, seed] of [
    [240, -70, 8, 10, 21],
    [318, -128, 13, 14, 33],
    [486, -196, 11, 12, 45],
    [36, -214, 9, 10, 57],
  ])
    island(far, x, E + y, half, depth, seed, hazed(0.74), false);

  // The citadel, alone on its layer.
  castle(keep, KEEP + 3, E + 2, k, haze, phase !== 'day');

  // The cloud sea: billows that shrink and pale toward the horizon. Every dot from the horizon down is
  // filled, because the rows slide against each other.
  const rows = H - E;
  for (let y = E - 1; y < H; y++)
    for (let x = 0; x < W; x++) put(sea, x, y, mix(seaRamp[2], haze, 0.8 * (1 - (y - E) / rows)));
  for (let d = 0, band = 0; d < 1.3; band++) {
    const r = 2.2 + 29 * d ** 1.15,
      wide = 3.2 - 1.6 * Math.min(1, d * 2.5), // far billows are squashed flat by the low view
      tones = seaRamp.map(c => mix(c, haze, 0.62 * (1 - Math.min(1, d)) ** 2)) as unknown as Ramp;
    for (let x = -r * hash(band * 3.1), i = 0; x < W + r * wide; i++) {
      const big = 0.75 + 0.9 * hash(band * 7.7 + i) ** 2;
      ball(
        sea,
        x,
        E + 1.5 + rows * d + (hash(band * 5.3 + i) - 0.5) * r * 0.6 - (big - 1) * r,
        r * wide * big,
        r * big,
        tones,
        SEA_LIGHT[phase],
      );
      x += r * wide * (0.9 + hash(band * 1.9 + i) * 0.8);
    }
    d += (0.55 * r) / rows;
  }

  // Two islands in the middle air, each one rigid piece on the animals' layer so it slides at its own rate:
  // the large one with the waterfall nearer, the small one farther and paler.
  const actors = new Uint8ClampedArray(W * (H - V.actorsTop) * 4),
    boxes = new Float32Array(MAX_ACTORS * 5);
  const stamp = (id: number, feet: number, paint: (stage: Buf) => void) => {
    const stage = newBuf();
    paint(stage);
    let x0 = W,
      x1 = 0,
      y0 = H,
      y1 = 0;
    for (let y = V.actorsTop; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (!stage[i + 3]) continue;
        actors.set(stage.subarray(i, i + 3), ((y - V.actorsTop) * W + x) * 4);
        actors[((y - V.actorsTop) * W + x) * 4 + 3] = 255 - id * 24;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    boxes.set([x0, y0, x1 + 1, y1 + 1, feet], id * 5);
  };
  stamp(0, E + 10, stage => {
    const kk = hazed(0.28),
      pale = crowns.map(c => ramp(c, phase, 0.25, haze));
    island(stage, 428, E - 86, 24, 26, 11, kk);
    tree(stage, 423, E - 86, 24, pale[0], kk, 4);
    tree(stage, 438, E - 85, 16, pale[1], kk, 5);
  });
  stamp(1, E + 20, stage => {
    const kk = hazed(0.1),
      crown = crowns.map(c => ramp(c, phase, 0.08, haze));
    island(stage, 75, E - 40, 44, 40, 3, kk);
    tree(stage, 53, E - 40, 26, crown[0], kk, 1);
    tree(stage, 75, E - 41, 34, crown[1], kk, 2);
    tree(stage, 95, E - 39, 22, crown[0], kk, 3);
    // A little shrine.
    const stone = ramp(['#f4f0ff', '#d8d4ec', '#b0acd0', '#8884b0'], phase);
    rect(stage, 105, E - 48, 106, E - 40, stone[1]);
    rect(stage, 111, E - 48, 112, E - 40, stone[2]);
    rect(stage, 103, E - 51, 114, E - 49, stone[0]);
    for (let j = 0; j < 4; j++)
      rect(stage, 105 + j, E - 55 + j, 112 - j, E - 55 + j, grade(hex('#648cd4'), phase));
    // Room in the box for the waterfall, which is painted every tick.
    put(stage, FALL + 6, E + 30, kk.rock[3]);
  });

  // Front: the near ledge with its tree, and a rock hanging overhead with vines trailing from it.
  const nearK: Tools = {...k, rock: ramp(['#c8b8a8', '#988878', '#685c60', '#443c4c'], phase)};
  const [lx, ly, lhalf, lseed] = LEDGE;
  island(front, lx, ly, lhalf, 34, lseed, nearK);
  tree(front, 379, ly + 2, 46, ramp(crowns[1], phase), nearK, 8);
  tree(front, 411, ly + 4, 30, ramp(crowns[0], phase), nearK, 9);
  const blooms =
    season === 'spring'
      ? ['#ff9ec4', '#ffffff', '#b48cf0']
      : season === 'summer'
        ? ['#ffe066', '#ff8a2e', '#7fa8f5']
        : [];
  if (!snowy)
    for (let i = 0; i < 40; i++) {
      const x = Math.round(lx - lhalf + 6 + hash(i * 3.1) * (2 * lhalf - 12)),
        y = lipAt(x, lx, ly, lhalf, lseed) + hash(i * 1.3) * 2;
      put(front, x, y - 1, k.turf[i % 2]);
      put(
        front,
        x,
        y - 2,
        blooms.length && i % 2 ? grade(hex(blooms[i % blooms.length]), phase, 0) : k.turf[0],
      );
    }
  island(front, 404, E - 252, 78, 50, 29, nearK);
  const vine = ramp(VINE[snowy ? 'winter' : season], phase),
    stem = grade(hex('#5c4838'), phase);
  for (let i = 0; i < 13; i++) {
    const x0 = Math.round(404 + (hash(i * 3.3) - 0.5) * 132);
    // Each vine starts where the rock ends above it.
    let y0 = E - 180;
    while (y0 > 0 && !front[(y0 * W + x0) * 4 + 3]) y0--;
    const len = 30 + hash(i * 5.7) * 58;
    for (let j = 0; j < len; j++) {
      const x = Math.round(x0 + Math.sin(j * 0.16 + i) * 2.5),
        y = y0 + j;
      put(front, x, y, stem);
      frontSway[y * W + x] = Math.min(255, j * 4);
      if (j % 3 === i % 3 && j > 5) {
        const s = hash(i * 9 + j) > 0.5 ? 1 : -1;
        if (season === 'winter' && hash(i + j) > 0.5) continue;
        ball(front, x + s * 2, y + 1, 2.3, 1.6, vine, light);
        for (let yy = y - 2; yy <= y + 4; yy++)
          for (let xx = x - 3; xx <= x + 5; xx++)
            if (front[(yy * W + xx) * 4 + 3]) frontSway[yy * W + xx] = Math.min(255, j * 4);
      }
    }
    // Spring wisteria hangs in tapering clusters from the vine tips.
    if (season === 'spring' && !snowy)
      for (let j = 0; j < 9; j++) {
        const y = Math.round(y0 + len + j);
        ball(front, x0 + Math.sin(len * 0.16 + i) * 2.5, y, 3 - j * 0.24, 1.6, vine, light);
        for (let xx = x0 - 4; xx <= x0 + 4; xx++) frontSway[y * W + xx] = 255;
      }
  }
  return {
    far,
    keep,
    sea,
    front,
    frontSway,
    actors,
    boxes,
    cloudRamp,
    seaRamp,
    farCloud,
    fall: ramp(['#ffffff', '#c4e4ff', '#8cc4f0', '#5c9cd8'], phase),
    // The sky spirit glows with its own light, so its colours are not darkened at dusk or night.
    koi: [
      ['#f4fffc', '#b8f8ec', '#7ce4e0', '#58c0dc'],
      ['#ece4ff', '#c0b0fc', '#9484f0', '#7060d8'],
      ['#ffffff', '#d4fff6', '#a0f0e8', '#78d4e0'],
      ['#ffffff', '#ffffff', '#f0fffc', '#d8fff8'],
    ].map(c => c.map(hex) as unknown as Ramp),
    // The heron is moon-pale and keeps some of its own light after dark.
    heron: (
      [
        ['#ffffff', '#eef2ff', '#ccd6f4', '#a0b0dc'],
        ['#dce6fc', '#b4c4ec', '#8c9cd0', '#6c78b0'],
        ['#fff0b0', '#f4cc68', '#cc9c44', '#987030'],
        ['#ffffff', '#ffffff', '#2c2840', '#2c2840'],
      ] as const
    ).map(c => ramp(c, phase).map(v => (phase === 'day' ? v : mix(v, hex(c[0]), 0.4))) as unknown as Ramp),
    whale: [
      ramp(['#8ca4cc', '#6c84b4', '#506494', '#3a4a74'], phase, 0.5, haze),
      ramp(['#e8f0ff', '#c8d4ec', '#a4b4d4', '#8494b8'], phase, 0.4, haze),
    ],
    outline: grade(hex('#28243c'), phase, 3),
  };
}

function whaleParts(t: number): Part[] {
  const tail = Math.sin(t * 0.9) * 3,
    fin = Math.sin(t * 0.9 + 1) * 2;
  return [
    cap([-22, 2 + tail * 0.5], [-28, 6 + tail], 2, 0.8, 0, 1),
    cap([-22, 2 + tail * 0.5], [-28, -1 + tail], 2, 0.8, 0, 1),
    cap([-10, 1], [-22, 2 + tail * 0.5], 5, 1.6, 0),
    cap([-10, 1], [8, 0], 6, 8.5, 0),
    cap([8, 0], [17, -0.5], 8.5, 5.5, 0),
    cap([-6, -4], [15, -4.5], 3.4, 4, 1),
    cap([4, -5], [-4, -12 + fin], 2.4, 0.8, 0, 1),
    cap([15, 2], [15, 2], 0.7, 0.7, 0, 0, 3),
  ];
}

/** One full-size picture to draw a creature on before it is blended, thinly, into its layer. */
let stage: Buf = new Uint8ClampedArray(0);
/**
 * Draws a creature and blends it into `out` by `alpha`. The spirit and the phoenix are things of light and
 * fire: near the canvas edges they fade in and out of being, so neither is cut off where its layer ends.
 */
function apparition(out: Buf, parts: Part[], o: DrawOpts, reach: number, alpha: number) {
  if (stage.length !== W * H * 4) stage = new Uint8ClampedArray(W * H * 4);
  const x0 = Math.max(0, o.x - reach),
    x1 = Math.min(W, o.x + reach),
    y0 = Math.max(0, o.baseline - 60),
    y1 = Math.min(H, o.baseline + 60);
  if (x1 <= x0) return;
  for (let y = y0; y < y1; y++) stage.fill(0, (y * W + x0) * 4, (y * W + x1) * 4);
  drawAnimal(stage, parts, o);
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * 4;
      if (stage[i + 3]) veil(out, x, y, [stage[i], stage[i + 1], stage[i + 2]], alpha * shown(x));
    }
}
const shown = (x: number) => smooth(0, 70, x) * smooth(W, W - 70, x);

const KOI_LOOP = 80,
  KOI_SPEED = 15;
/** When in loop n the sky spirit sets out, or -1 for a loop it sits out. Its wait is different every loop. */
const koiStart = (n: number) => (hash(n * 5.1 + 3) > 0.75 ? -1 : 1 + hash(n * 4.4) * 26);
/** Whether the sky spirit is in view at time t. */
function koiOut(t: number) {
  const start = koiStart(Math.floor(t / KOI_LOOP)),
    time = (t % KOI_LOOP) - start;
  return start >= 0 && time >= 0 && time * KOI_SPEED <= W + 190;
}

/**
 * Sky spirit: a long, see-through fish of light that swims past close by, on the front layer, so it crosses
 * the citadel quickly as you walk. The body is a chain of segments, each following the head along the same
 * wavy path a moment later, with trailing fins and whiskers. It is blended in thinly, with lights running
 * down its spine.
 */
function paintKoi(out: Buf, s: Scenery, t: number, light: Light, phase: Phase) {
  const N = 15,
    n = Math.floor(t / KOI_LOOP),
    time = (t % KOI_LOOP) - koiStart(n);
  if (!koiOut(t)) return;
  const dir = hash(n * 2.7) < 0.5 ? 1 : -1,
    base = E - 72 + hash(n * 9.3) * 46;
  const P = (at: number): [number, number] => [
    dir > 0 ? -60 + at * KOI_SPEED : W + 60 - at * KOI_SPEED,
    base + 15 * Math.sin(at * 0.55 + n + 1) + 6 * Math.sin(at * 1.3 + 1),
  ];
  const head = P(time),
    lag = 4 / KOI_SPEED;
  // Points along the spine in the fish's own space (x right, y up), relative to the head.
  const pts: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const p = P(time - i * lag);
    pts.push([p[0] - head[0], -(p[1] - head[1])]);
  }
  const unit = (a: [number, number], b: [number, number]): [number, number] => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  };
  const add = (
    p: [number, number],
    d: [number, number],
    k: number,
    e: [number, number] = [0, 0],
    j = 0,
  ): [number, number] => [p[0] + d[0] * k + e[0] * j, p[1] + d[1] * k + e[1] * j];
  const r = (i: number) => (i < 3 ? 4 + i * 0.5 : 1.3 + 4.2 * (1 - (i - 3) / (N - 3)) ** 0.8);
  const fwd = unit(pts[1], pts[0]),
    back = unit(pts[N - 1], pts[N]);
  const up: [number, number] = [-fwd[1] * dir, fwd[0] * dir]; // the side of the spine that faces the sky
  const wave = Math.sin(t * 2.2 + 1);
  const parts: Part[] = [
    // Tail: two long veils.
    cap(pts[N], add(pts[N], back, 11, up, 4.5 + 2.5 * wave), 1.3, 0.4, 2),
    cap(pts[N], add(pts[N], back, 12, up, -4 + 2.5 * Math.sin(t * 2.2 + 2.2)), 1.3, 0.4, 2),
    cap(pts[N], add(pts[N], back, 7, up, 0.5 * wave), 1.2, 0.5, 2),
    // Pectoral fins.
    cap(pts[3], add(pts[3], back, 6, up, -6 - 1.5 * wave), 1.5, 0.5, 2, 1),
    cap(pts[8], add(pts[8], back, 4, up, -4 - wave), 1.1, 0.4, 2, 1),
  ];
  for (let i = 4; i < 10; i++)
    parts.push(cap(add(pts[i], up, r(i) * 0.7), add(pts[i + 1], up, r(i + 1) + 2), 0.9, 0.4, 2));
  for (let i = N - 1; i >= 0; i--)
    parts.push(cap(pts[i + 1], pts[i], r(i + 1), r(i), hash(i * 3.7 + 5 + n) > 0.55 ? 1 : 0));
  parts.push(
    cap(pts[0], add(pts[0], fwd, 2.6), 3.4, 2.6, 0),
    cap(add(pts[0], fwd, 4.6, up, -1), add(pts[0], fwd, 1, up, -6 - wave), 0.45, 0.3, 2),
    cap(add(pts[0], fwd, 4.6, up, 0.5), add(pts[0], fwd, 0.5, up, 5 + wave), 0.45, 0.3, 2),
    cap(add(pts[0], fwd, 2, up, 1.3), add(pts[0], fwd, 2, up, 1.3), 0.6, 0.6, 3, 0, 3),
  );
  const o: DrawOpts = {
    x: Math.round(head[0]),
    baseline: Math.round(head[1]),
    scale: 1,
    flip: false,
    light,
    mats: s.koi,
    // By day a deeper edge keeps it readable against the bright sky and the pale castle.
    outline: phase === 'day' ? [44, 112, 176] : [150, 236, 232],
  };
  apparition(out, parts, o, 100, phase === 'day' ? 0.8 : 0.68);
  // Lights travel from head to tail along the spine.
  for (let i = 1; i < N; i++)
    if (Math.sin(t * 3 - i * 0.9) > 0.2 && shown(head[0] + pts[i][0]) > 0.5)
      put(out, head[0] + pts[i][0], head[1] - pts[i][1], [255, 255, 255]);
}

const FIRE: Ramp[] = [
  ['#fff6c8', '#ffd060', '#ff9838', '#e85c30'],
  ['#ffe890', '#ffa840', '#f06830', '#c03c38'],
  ['#fff0b0', '#ffb858', '#f07848', '#d04870'],
  ['#ffffff', '#ffffff', '#3c2030', '#3c2030'],
].map(c => c.map(hex) as unknown as Ramp);

const FIRE_LOOP = 90,
  FIRE_SPAN = 36;
/** How far along its crossing (0..1) the phoenix is at time t, or -1 while it is away. */
function phoenixAt(t: number) {
  const n = Math.floor(t / FIRE_LOOP),
    start = 3 + hash(n * 3.7 + 1) * 48,
    u = ((t % FIRE_LOOP) - start) / FIRE_SPAN;
  if (hash(n * 6.7 + 9) > 0.8 || u < 0 || u > 1) return -1;
  // It mostly stays away while the sky spirit is out, so the two are rarely seen together.
  const t0 = n * FIRE_LOOP + start;
  if ((koiOut(t0 + 2) || koiOut(t0 + 18) || koiOut(t0 + 34)) && hash(n * 9.9 + 2) > 0.12) return -1;
  return u;
}

/** Phoenix: a firebird that crosses the sky by the citadel now and then, trailing long plumes and embers. */
function paintPhoenix(out: Buf, t: number, u: number, light: Light, phase: Phase) {
  const n = Math.floor(t / FIRE_LOOP),
    dir = hash(n * 1.9 + 5) < 0.5 ? 1 : -1,
    high = E - 132 + hash(n * 8.3) * 74;
  const P = (v: number): [number, number] => [
    dir > 0 ? -50 + v * (W + 100) : W + 50 - v * (W + 100),
    high + 12 * Math.sin(v * 9 + n),
  ];
  const [x, y] = P(u);
  const a = Math.sin(t * 4.2),
    b = Math.sin(t * 4.2 - 0.9);
  const wing = (dx: number, shift: number): Part[] => [
    cap([2 + dx, 1], [-3 + dx, 1 + 11 * a], 3, 2, 1, shift),
    cap([-3 + dx, 1 + 11 * a], [-11 + dx, 1 + 10 * a + 9 * b], 2, 0.4, 1, shift),
  ];
  const parts: Part[] = [...wing(2, 1)];
  // Three tail plumes that ripple behind.
  for (const k of [-1, 0, 1]) {
    const pt = (i: number): [number, number] => [
      -5 - i * 4,
      (2.2 * Math.sin(t * 2.6 - i * 0.7 + k) + k * 4) * (i / 10) - i * 0.25,
    ];
    for (let i = 0; i < 10; i++) parts.push(cap(pt(i), pt(i + 1), 1.5 - i * 0.12, 1.38 - i * 0.12, 2));
  }
  parts.push(
    cap([-5, 0], [5, 1], 2.2, 2.8, 0),
    cap([5, 1], [9, 3], 1.7, 1.5, 0),
    cap([8, 4.2], [4.5, 7], 0.5, 0.2, 2),
    cap([10, 3], [12.5, 2.6], 0.6, 0.2, 1, 0, 2),
    dot([9.2, 3.5], 3, 3),
    ...wing(0, 0),
  );
  if (phase !== 'day')
    for (let yy = -12; yy <= 12; yy++)
      for (let xx = -14; xx <= 14; xx++) {
        const d = Math.hypot(xx * 0.85, yy);
        if (d < 12) veil(out, x + xx, y + yy, [255, 190, 110], 0.32 * (1 - d / 12) * shown(x + xx));
      }
  // Embers shed along the path it has just flown.
  for (let i = 1; i <= 12; i++) {
    const [ex, ey] = P(u - i * 0.008);
    if (hash(i * 3.3 + Math.floor(t * 3)) > 0.35)
      veil(
        out,
        ex + (hash(i * 7.1) - 0.5) * 6,
        ey + i * 0.5 + (hash(i * 2.9) - 0.5) * 6,
        [255, 206, 120],
        (1 - i / 13) * shown(ex),
      );
  }
  const o: DrawOpts = {
    x: Math.round(x),
    baseline: Math.round(y),
    scale: 1.2,
    flip: dir < 0,
    light,
    mats: FIRE,
    outline: [176, 64, 48],
  };
  apparition(out, parts, o, 64, 1);
}

/**
 * Moon heron: flies down to the near ledge, stands a while turning its head and stooping, then flies on.
 * It is painted on the front layer, so it slides with the ledge it stands on.
 */
function paintHeron(out: Buf, s: Scenery, t: number, light: Light) {
  const LOOP = 96,
    n = Math.floor(t / LOOP),
    tt = (t % LOOP) - 2 - hash(n * 2.3 + 6) * 36;
  if (hash(n * 4.9 + 7) > 0.65 || tt < 0 || tt > 57) return;
  // Each visit it picks a side to come from and a spot near the tip of the ledge.
  const fromLeft = hash(n * 7.9 + 1) < 0.5,
    spot = 244 + Math.round(hash(n * 5.3 + 8) * 16),
    ground = Math.round(lipAt(spot, ...LEDGE)) + 1;
  const o: DrawOpts = {
    x: spot,
    baseline: ground,
    scale: 1,
    flip: !fromLeft,
    light,
    mats: s.heron,
    outline: s.outline,
  };
  if (tt >= 11 && tt <= 46) {
    // Standing. Every so often it stoops slowly toward the grass and rises again.
    const stoop = smooth(0.55, 0.95, Math.sin(tt * 0.42 - 1)),
      turn = Math.sin(tt * 0.9) * 0.8;
    const head: [number, number] = [7 + 4 * stoop + turn, 25.5 - 13 * stoop];
    const n1: [number, number] = [6.5 + 2 * stoop, 17.5 - 3 * stoop],
      n2: [number, number] = [5.2 + 4 * stoop + turn * 0.5, 22 - 8 * stoop];
    drawAnimal(
      out,
      [
        cap([2, 0], [1.4, 9.5], 0.45, 0.5, 1, 0, 3),
        cap([2, 0], [3.4, 0], 0.4, 0.3, 1, 0, 3),
        cap([0, 0], [0.4, 9.5], 0.45, 0.5, 1, 0, 3),
        cap([0, 0], [1.6, 0], 0.4, 0.3, 1, 0, 3),
        cap([-4, 11.5], [-10, 8], 1.8, 0.4, 1),
        ell([0, 12.5], 6, 3.7, 0.3, 0),
        cap([-4, 13], [3, 12.2], 2.6, 2.1, 1),
        cap([4.5, 13.5], n1, 1.5, 1.05, 0),
        cap(n1, n2, 1.05, 0.9, 0),
        cap(n2, head, 0.9, 1, 0),
        cap([head[0] - 1, head[1] + 0.6], [head[0] - 6.5, head[1] - 1.5], 0.4, 0.15, 1),
        cap(head, [head[0] + 1, head[1]], 1.5, 1.3, 0),
        cap([head[0] + 2, head[1] - 0.2], [head[0] + 8, head[1] - 1.4 - stoop], 0.7, 0.15, 2),
        dot([head[0] + 0.8, head[1] + 0.4], 3, 3),
      ],
      o,
    );
    return;
  }
  // Flying in from one side, or away to the other: slow wingbeats, neck folded, legs trailing.
  const arriving = tt < 11,
    v = arriving ? smooth(0, 11, tt) : smooth(46, 57, tt);
  const edge = fromLeft ? -30 : W + 30;
  o.x = Math.round(arriving ? edge + v * (spot - edge) : spot + (fromLeft ? 1 : -1) * v * 310);
  o.baseline = Math.round(arriving ? E - 92 + v * (ground - 12 - E + 92) : ground - 12 - v * 96);
  const a = Math.sin(t * 3.4),
    b = Math.sin(t * 3.4 - 0.9);
  const wing = (dx: number, shift: number): Part[] => [
    cap([1 + dx, 1], [-2 + dx, 1 + 11 * a], 3, 2.2, 1, shift),
    cap([-2 + dx, 1 + 11 * a], [-7 + dx, 1 + 10 * a + 9 * b], 2.2, 0.5, 1, shift),
  ];
  drawAnimal(
    out,
    [
      ...wing(2, 1),
      cap([-6, 0], [-18, -1.5], 0.5, 0.3, 1, 0, 3),
      cap([-6, 0], [5, 0], 2.6, 2.5, 0),
      cap([5, 0.5], [8, 2.2], 1.3, 1.1, 0),
      cap([8, 2.2], [9.5, 2.2], 1.4, 1.3, 0),
      cap([10.5, 2], [16.5, 1.2], 0.7, 0.15, 2),
      dot([9.4, 2.6], 3, 3),
      ...wing(0, 0),
    ],
    o,
  );
}

/** Moon moths: pale wings that open and close, each in a soft halo. */
function paintMoths(out: Buf, t: number) {
  const wing: RGB = [214, 255, 226],
    body: RGB = [255, 252, 236];
  for (let i = 0; i < 6; i++) {
    const x = Math.round(236 + 96 * Math.sin(t * 0.11 + i * 1.7) + 9 * Math.sin(t * 0.7 + i)),
      y = Math.round(E - 34 + 52 * Math.sin(t * 0.14 + i * 2.3) + 5 * Math.sin(t * 0.9 + i * 3));
    const open = Math.abs(Math.sin(t * 4 + i * 1.3));
    const span = 2 + Math.round(open * 3);
    for (let yy = -4; yy <= 4; yy++)
      for (let xx = -5; xx <= 5; xx++) {
        const d = Math.hypot(xx * 0.8, yy);
        if (d < 4) veil(out, x + xx, y + yy, wing, 0.33 * (1 - d / 4));
      }
    for (const sd of [-1, 1])
      for (let dx = 1; dx <= span; dx++) {
        put(out, x + sd * dx, y - 1 - (dx > 1 ? 1 : 0), wing);
        put(out, x + sd * dx, y - (dx > 2 ? 1 : 0), wing);
        if (dx <= 2) put(out, x + sd * dx, y + 1, wing);
      }
    // Long tails on the hind wings.
    put(out, x - 1, y + 2, wing);
    put(out, x + 1, y + 2, wing);
    put(out, x - 2, y + 3, wing);
    put(out, x + 2, y + 3, wing);
    put(out, x, y - 1, body);
    put(out, x, y, body);
    put(out, x, y + 1, body);
  }
}

/** The far layer: stars and aurora, the slow far clouds, and rarely a whale of the upper air. */
function paintFar(far: Buf, s: Scenery, t: number, season: Season, phase: Phase, weather: Weather) {
  const light = LIGHT[phase],
    clear = weather === 'clear';
  far.set(s.far);
  if (phase === 'night' && clear) {
    stars(far, t, 400, E - 8);
    far.set(s.far.subarray(0, W * 8), 0); // the top row carries on upward, so it holds no star
    if (season === 'winter')
      // Aurora: slow green and violet curtains.
      for (let x = 0; x < W; x++) {
        const y0 = E - 236 + 16 * Math.sin(x * 0.03 + t * 0.12) + 8 * Math.sin(x * 0.09 - t * 0.2),
          len = 30 + 18 * noise1(x * 0.07 + t * 0.3);
        for (let j = 0; j < len; j++)
          tint(
            far,
            x,
            y0 + j,
            j < len * 0.55 ? [120, 255, 190] : [170, 130, 255],
            0.26 *
              Math.sin((Math.PI * j) / len) *
              (0.35 + 0.65 * hash(x * 1.3)) *
              (0.4 + 0.6 * noise1(x * 0.05 + t * 0.3)),
          );
      }
  }
  const wn = Math.floor(t / 150),
    wu = ((t % 150) - 10) / 100;
  if (clear && hash(wn * 7.3 + 2) < 0.45 && wu > 0 && wu < 1) {
    const dir = hash(wn * 3.1) < 0.5 ? 1 : -1;
    const o: DrawOpts = {
      x: Math.round(dir > 0 ? -40 + wu * (W + 80) : W + 40 - wu * (W + 80)),
      baseline: Math.round(E - 150 + 10 * Math.sin(wu * 5)),
      scale: 1,
      flip: dir < 0,
      light,
      mats: s.whale,
      outline: s.whale[0][2],
    };
    drawAnimal(far, whaleParts(t), o);
  }
  for (let i = 0; i < 6; i++) {
    const w = 30 + hash(i * 3.3) * 44,
      x = ((hash(i * 7.1) * (W + 140) + t * (0.35 + hash(i) * 0.4)) % (W + 140)) - 70;
    cloud(far, x, E - 236 + hash(i * 5.7) * 136, w, s.farCloud, light, i * 13);
  }
  // Lightning inside the storm now and then.
  if (lightning(t, weather))
    for (let y = 0; y < E; y++)
      for (let x = (y & 1) * 2; x < W; x += 2) tint(far, x, y, [240, 244, 255], 0.5);
}
const lightning = (t: number, weather: Weather) =>
  weather === 'rain' && hash(Math.floor(t * 6) * 1.7) > 0.985;

/** The middle air and the cloud sea: drifting clouds, birds, and the weather. */
function paintSea(sea: Buf, s: Scenery, t: number, season: Season, phase: Phase, weather: Weather) {
  const light = LIGHT[phase];
  sea.set(s.sea);
  for (let i = 0; i < 4; i++) {
    const x = ((hash(i * 9.1 + 4) * (W + 180) + t * (0.9 + i * 0.3)) % (W + 180)) - 90;
    cloud(sea, x, E - [12, 122, 206, 164][i], 48 + i * 14, s.cloudRamp, light, 50 + i * 9);
  }
  // Cloud tops rolling slowly past, close below.
  for (let i = 0; i < 9; i++) {
    const x = ((hash(i * 4.3 + 1) * (W + 120) + t * (1.2 + hash(i) * 1.4)) % (W + 120)) - 60;
    const r = 15 + hash(i * 2.7) * 12;
    ball(
      sea,
      x,
      E + 44 + hash(i * 6.1) * 16 + 2 * Math.sin(t * 0.4 + i),
      r * 1.6,
      r,
      s.seaRamp,
      SEA_LIGHT[phase],
    );
  }
  if (phase !== 'night') {
    // Doves in the middle air, and a loose line of cranes high up.
    for (let q = 0; q < 4; q++) {
      const loop = 44 + q * 9,
        u = ((t + q * 11) % loop) / loop;
      if (hash(Math.floor((t + q * 11) / loop) * 3.9 + q) > 0.6) continue;
      bird(
        sea,
        q % 2 ? -20 + u * (W + 40) : W + 20 - u * (W + 40),
        E - 122 + q * 24 + 14 * Math.sin(u * 15 + q),
        5,
        t * 5 + q,
        grade(hex('#fafafa'), phase, 0),
      );
    }
    const u = (t % 90) / 90;
    if (hash(Math.floor(t / 90) * 2.3 + 4) < 0.7)
      for (let q = 0; q < 6; q++)
        bird(
          sea,
          -30 + u * (W + 90) - q * 9,
          E - 214 + q * 4 + 6 * Math.sin(u * 13),
          4,
          t * 3.2 + q * 0.7,
          grade(hex('#ffffff'), phase, 0),
        );
  }
  // This room has no rain or snow of its own outside, so the scene paints it.
  if (weather === 'rain')
    for (let i = 0; i < 230; i++) {
      const x = (hash(i * 1.3) * W + t * 30) % W,
        y = (hash(i * 7.7) * H + t * (150 + hash(i) * 60)) % H;
      for (let j = 0; j < 5; j++) tint(sea, x + j * 0.3, y + j, [214, 230, 244], 0.6, true);
    }
  if (weather === 'snow' || (season === 'winter' && weather === 'clear'))
    for (let i = 0; i < (weather === 'snow' ? 280 : 100); i++)
      put(
        sea,
        (hash(i * 1.3) * W + 7 * Math.sin(t * 0.5 + i)) % W,
        (hash(i * 7.7) * H + t * (9 + hash(i) * 9)) % H,
        [255, 255, 255],
      );
}

/** The front layer: the ledge and the hanging vines in the wind, the spirit, the heron, and small things near. */
function paintFront(front: Buf, s: Scenery, t: number, season: Season, phase: Phase, clear: boolean) {
  swayCopy(front, s.front, s.frontSway, t, 2.6);
  paintKoi(front, s, t, LIGHT[phase], phase);
  paintHeron(front, s, t, LIGHT[phase]);
  if (!clear) return;
  // Butterflies over the ledge by day; moon moths and drifting motes of light after dark.
  if (phase === 'day' && (season === 'spring' || season === 'summer'))
    for (let i = 0; i < 5; i++) {
      const x = 318 + 44 * Math.sin(t * 0.21 + i * 2.1) + 10 * Math.sin(t * 0.9 + i),
        y = E - 4 + 10 * Math.sin(t * 0.33 + i * 1.3) + 4 * Math.sin(t * 1.3 + i);
      const c = hex(['#ffd24c', '#ffffff', '#ff9ec4', '#9ad0ff', '#c8a0ff'][i]);
      put(front, x, y, c);
      if (Math.sin(t * 9 + i) > 0) {
        put(front, x - 1, y - 1, c);
        put(front, x + 1, y - 1, c);
      } else {
        put(front, x - 1, y, c);
        put(front, x + 1, y, c);
      }
    }
  if (phase === 'day') return;
  paintMoths(front, t);
  for (let i = 0; i < 16; i++) {
    const glow = Math.sin(t * (0.6 + hash(i)) + i * 2);
    if (glow > 0.1)
      veil(
        front,
        80 + hash(i * 3.3) * 360 + 8 * Math.sin(t * 0.2 + i),
        E - 150 + hash(i * 5.1) * 190 - ((t * 2 + i * 9) % 30),
        [255, 240, 180],
        glow,
      );
  }
}

let farKey = '',
  keepKey = '';
/**
 * Paints one frame into the layer buffers: far, the citadel, the middle air and cloud sea, and front (canvas
 * size), then the animals' layer (canvas width, rows from `actorsTop` down), which here holds the two middle
 * islands. Returns where those are and which layers were left as they were: the far sky and the citadel are
 * only redone three times a second, the citadel every tick while the phoenix is crossing.
 */
export function paintSkyCastle(buffers: Buf[], t: number, season: Season, phase: Phase, weather: Weather) {
  const key = season + phase + weather;
  if (cache?.key !== key) cache = {key, s: build(season, phase, weather)};
  const s = cache.s;
  const [far, keep, sea, front, actors] = buffers;
  const clear = weather === 'clear',
    skip: number[] = [];
  // The page sends the same buffers back each tick, so a layer that is skipped still holds its last picture.
  const farNow = key + (lightning(t, weather) ? 'flash' + t : Math.floor(t * 3));
  if (farKey === farNow) skip.push(0);
  else paintFar(far, s, t, season, phase, weather);
  farKey = farNow;

  const flight = clear ? phoenixAt(t) : -1;
  const keepNow = key + (flight < 0 ? Math.floor(t * 3) : 'fire' + t);
  if (keepKey === keepNow) skip.push(1);
  else {
    keep.set(s.keep);
    // The star on the great spire.
    if (phase !== 'day')
      for (let y = -5; y <= 5; y++)
        for (let x = -5; x <= 5; x++) {
          const d = Math.hypot(x, y) / (3 + 2 * Math.abs(Math.sin(t * 1.3)));
          if (d < 1)
            veil(keep, KEEP + x, E - SPIRE - 4 + y, [255, 244, 190], d < 0.25 ? 1 : 0.8 * (1 - d) ** 2);
        }
    if (flight >= 0) paintPhoenix(keep, t, flight, LIGHT[phase], phase);
  }
  keepKey = keepNow;

  paintSea(sea, s, t, season, phase, weather);
  paintFront(front, s, t, season, phase, clear);

  actors.set(s.actors);
  // Waterfall off the large island, breaking into mist before it reaches the clouds.
  for (let y = E - 36; y < E + 30; y++) {
    const spread = 2.5 + (y - E + 36) * 0.05;
    for (let x = Math.round(FALL - spread); x <= FALL + spread; x++) {
      const v = hash(x * 5.3 + Math.floor(y * 0.5 - t * 9) * 1.3);
      const fade = smooth(E + 30, E - 6, y);
      if (v >= fade) continue;
      const i = ((y - V.actorsTop) * W + x) * 4;
      actors.set(s.fall[v > 0.6 * fade ? 2 : v > 0.25 * fade ? 1 : 0], i);
      actors[i + 3] = 255 - 24;
    }
  }
  return {skip, boxes: s.boxes};
}
