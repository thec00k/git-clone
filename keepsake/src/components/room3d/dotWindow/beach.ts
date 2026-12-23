/**
 * Beachfront scene for the dot-grid window: a wide view out to sea (see `VISTAS.beachfront` in gfx.ts and
 * docs/woodland-dot-window.md). Back to front: sky, clouds and hazy far headlands; the lighthouse on its
 * rock, its beam and the gulls; the sea and the beach, which slide more the nearer they are; the sloop, the
 * abandoned rowboat and the shore animals, each a rigid piece on the animals' layer; and a near dune with
 * marram grass and an old sand fence close to the glass.
 */
import type {Phase} from '../../room/RoomFurniture';
import {bird, swayCopy, visit, type Visitor} from './actors';
import {cap, dot, drawAnimal, ell, footfall, groundShadow, type DrawOpts, type Part} from './creatures';
import {
  bayer,
  clamp,
  grade,
  H,
  hash,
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
  rot,
  stars,
  type Stops,
  type Weather,
} from './kit';

const VISTA = VISTAS.beachfront!;
const HZ = VISTA.horizon; // the sea horizon: it never moves
/** Per actor on the animals' layer: left, top, right, bottom (right and bottom exclusive), row it stands on. */
const BOX = 5;
/** The lighthouse: tower column, the row its rock tops out at, and the lamp. */
const TOWER = 260,
  ROCK_TOP = HZ - 11,
  LAMP = HZ - 39;
/** The abandoned rowboat: stern column, length, row of the keel. */
const ROWBOAT = {x: 268, len: 60, keel: HZ + 56};
/** The old fence post the gull likes: column and top row. */
const POST = {x: 338, top: HZ - 6};
/** The reef the seal hauls out on: its biggest rock. */
const REEF = {x: 482, y: HZ + 18};
/** Mean waterline. The beach curves away to the far headland on the left; level at both canvas edges. */
const shore = (x: number) =>
  HZ +
  29 -
  17 * smooth(260, 0, x) ** 1.4 +
  2 * Math.cos((x * 6 * Math.PI) / VISTA.w) +
  5 * smooth(400, 640, x);
const lap = (t: number, x: number) => 4 * Math.sin(t * 0.7 + x * 0.02) + 1.5 * Math.sin(t * 1.3 + x * 0.07);
/** Crest of the near dune (front layer): high on the left, low in the middle, rising again on the right. */
const dune = (x: number) =>
  HZ +
  88 -
  36 * smooth(330, 150, x) -
  22 * smooth(420, 540, x) +
  3 * noise1(x * 0.05) -
  5 * noise1(x * 0.017);
const SUN: Record<Phase, [number, number, number, number]> = {
  day: [388, HZ - 104, 7, 34],
  dusk: [222, HZ - 9, 11, 66],
  night: [380, HZ - 92, 6, 30],
};

const SKY: Record<Phase, Stops> = {
  day: [
    [0, '#2f7fd0'],
    [0.6, '#74b8ec'],
    [1, '#d2ecf6'],
  ],
  dusk: [
    [0, '#3a3a78'],
    [0.45, '#b4588c'],
    [0.8, '#f89a5c'],
    [1, '#ffd98a'],
  ],
  night: [
    [0, '#070b22'],
    [0.7, '#14244c'],
    [1, '#284a70'],
  ],
};
const SEA: Record<Season, string[]> = {
  spring: ['#a6e4dc', '#58bcc4', '#2c8cae', '#1e6090'],
  summer: ['#8fe6e0', '#3fb6c9', '#1f86b4', '#165a94'],
  autumn: ['#9fd0d0', '#5aa0b0', '#32749a', '#234c7c'],
  winter: ['#b4c8d0', '#7c9cac', '#50748c', '#34506c'],
};
const GRASS: Record<Season, string[]> = {
  spring: ['#c0d888', '#8cb060', '#5f8a4a', '#3c6238'],
  summer: ['#d0d890', '#9cb464', '#6c8c4c', '#44643a'],
  autumn: ['#ecd080', '#c8a458', '#9c7a44', '#6c5434'],
  winter: ['#dcd0a8', '#b0a480', '#847a60', '#5c5648'],
};
const BLOOM: Record<Season, string[]> = {
  spring: ['#ff9ec4', '#ffffff', '#b48cf0', '#ffe066'],
  summer: ['#ffe066', '#ff8a2e', '#ff6f8e', '#ffffff'],
  autumn: [],
  winter: [],
};
/** Marram clumps on the near dune: column and size. Sparse and low in the middle, where the view is. */
const CLUMPS: [number, number][] = [
  [22, 1],
  [84, 1.25],
  [150, 0.9],
  [232, 0.7],
  [292, 0.4],
  [372, 0.6],
  [446, 0.7],
  [504, 1.15],
  [566, 1.3],
  [618, 0.9],
];

type Mats = {
  piper: Ramp[];
  crab: Ramp[];
  dolphin: Ramp[];
  seal: Ramp[];
  turtle: Ramp[];
  gull: Ramp[];
  outline: RGB;
};
type Scenery = {
  far: Buf;
  mid: Buf;
  near: Buf;
  front: Buf;
  frontSway: Uint8Array;
  /** The sea without the sand over it, for the water the surf uncovers. */
  water: Buf;
  /** The reef alone, to put back over the swell. */
  reef: Buf;
  /** The rowboat, drawn once. */
  rowboat: Buf;
  /** Still noise for the swell, one value per sea pixel row/column. */
  swell: Float32Array;
  sea: Ramp;
  foam: RGB;
  cloudRamp: Ramp;
  hazeRamp: Ramp;
  sealAt: [number, number];
  mats: Mats;
  rough: boolean;
};
let cache: {key: string; s: Scenery} | null = null;

/**
 * One grass blade as an arc: it leaves the ground at `lean` (radians from upright) and bends by `bend` along
 * its length. `sway` marks how far each dot leans in a gust. `head` is the colour of a seed head at the tip.
 */
function blade(
  front: Buf,
  sway: Uint8Array,
  x: number,
  y: number,
  len: number,
  lean: number,
  bend: number,
  c: RGB,
  edge: RGB | null,
  head: RGB | null = null,
) {
  for (let k = 0; k <= len; k++) {
    const u = k / len,
      a = lean + bend * u * u;
    x += Math.sin(a);
    y -= Math.cos(a);
    const px = Math.round(x),
      py = Math.round(y);
    if (px < 1 || px >= W - 1 || py < 0 || py >= H) continue;
    const seed = head && k > len - 8,
      wide = seed ? k < len - 1 && k > len - 7 : edge && u < 0.5;
    put(front, px, py, seed ? head : c);
    sway[py * W + px] = Math.round(255 * u * u);
    if (!wide) continue;
    put(front, px + 1, py, seed ? head : edge!);
    sway[py * W + px + 1] = Math.round(255 * u * u);
  }
}

/** Copies the painted dots of the reef over a layer. */
function stamp(out: Buf, reef: Buf) {
  for (let y = REEF.y - 12; y < REEF.y + 10; y++)
    for (let i = (y * W + REEF.x - 36) * 4; i < (y * W + REEF.x + 56) * 4; i += 4)
      if (reef[i + 3]) {
        out[i] = reef[i];
        out[i + 1] = reef[i + 1];
        out[i + 2] = reef[i + 2];
      }
}

function build(season: Season, phase: Phase, weather: Weather): Scenery {
  const far = newBuf(),
    mid = newBuf(),
    near = newBuf(),
    front = newBuf(),
    water = newBuf(),
    reef = newBuf(),
    rowboat = newBuf(),
    frontSway = new Uint8Array(W * H);
  const light = LIGHTS[phase];
  const grey = weather !== 'clear',
    winter = season === 'winter';
  const dull = (c: RGB, k = 0.5): RGB =>
    grey
      ? mix(c, grade(hex('#8f9aa6'), phase), k)
      : winter
        ? mix(c, grade(hex('#a8b4c0'), phase), k * 0.4)
        : c;

  // Sky, sun or moon.
  gradient(far, SKY[phase], 6, HZ, 0, HZ);
  if (grey || winter)
    for (let y = 0; y < HZ; y++)
      for (let x = 0; x < W; x++) tint(far, x, y, dull([0, 0, 0], 1), grey ? 0.6 : 0.25);
  const [sunX, sunY, sunR, sunGlow] = SUN[phase];
  if (!grey)
    orb(
      far,
      sunX,
      sunY,
      sunR,
      sunGlow,
      hex(phase === 'night' ? '#f2f4e8' : phase === 'dusk' ? '#fff0b0' : '#fffbe6'),
      hex(phase === 'night' ? '#9db4dc' : phase === 'dusk' ? '#ffc46a' : '#fff6d0'),
      phase === 'night' ? 0.5 : 0.8,
    );
  const sea = ramp(SEA[season], phase).map(c => dull(c, 0.45)) as unknown as Ramp;
  const skyLow = dull(at(SKY[phase], 1), 0.6);
  for (let y = HZ; y < H; y++) for (let x = 0; x < W; x++) put(far, x, y, mix(sea[3], skyLow, 0.35));
  // Far headlands, pale with distance: two ridges where the coast runs out on the left, one on the right.
  const landHex = winter
    ? ['#b8c0c0', '#8e9aa0', '#66747e', '#465460']
    : ['#9cb890', '#74967c', '#527468', '#385458'];
  const ridge = (x0: number, x1: number, top: (x: number) => number, haze: number) => {
    const r = ramp(landHex, phase, haze, skyLow);
    for (let x = x0; x < x1; x++) {
      const h = top(x);
      for (let y = Math.round(HZ - h); y < HZ; y++)
        put(
          far,
          x,
          y,
          pick(r, 0.3 + (y - HZ + h) / 40 + (light[0] > 0 ? 0.25 : 0) * (1 - x / W), x, y, 0.25),
        );
    }
  };
  ridge(0, 208, x => 27 * smooth(208, 30, x) * (0.78 + 0.22 * noise1(x * 0.045)), 0.74);
  ridge(0, 150, x => 15 * smooth(150, 6, x) * (0.72 + 0.28 * noise1(x * 0.08 + 5)), 0.52);
  ridge(500, W, x => 11 * smooth(500, 615, x) * (0.78 + 0.22 * noise1(x * 0.06 + 2)), 0.72);

  // The lighthouse rock, the keeper's cottage and the tower (second layer; the sea covers it below the horizon).
  const rock = ramp(['#b4b0a8', '#8a8888', '#62626c', '#42424e'], phase, 0.16, skyLow);
  const turf = ramp(landHex, phase, 0.16, skyLow);
  const white = ramp(['#ffffff', '#e8ecf0', '#c0c8d4', '#8e98ac'], phase, 0.08, skyLow);
  const red = ramp(['#e8604c', '#d0443c', '#a43436', '#7a2a36'], phase, 0.08, skyLow);
  const lit = phase !== 'day';
  const lampGlow: RGB = [255, 226, 150];
  const crag = (x: number) =>
    x > 306
      ? 5 * smooth(306, 309, x) * smooth(316, 312, x) // a stack standing off the point
      : 12 * smooth(238, 248, x) * (1 - 0.8 * smooth(272, 300, x)) * smooth(304, 296, x) +
        1.6 * noise1(x * 0.33) * smooth(238, 244, x);
  for (let x = 236; x < 318; x++) {
    const h = crag(x);
    if (h < 0.5) continue;
    for (let y = Math.round(HZ - h); y < HZ; y++) {
      const d = y - (HZ - h),
        face = crag(x + 2) - crag(x - 2); // which way the rock faces
      const v = 0.42 - face * 0.09 * Math.sign(light[0]) + d * 0.035 + (noise2(x * 0.3, y * 0.5) - 0.5) * 0.3;
      put(mid, x, y, d < 1.6 && x > 246 && x < 288 ? turf[d < 0.6 ? 1 : 2] : pick(rock, v, x, y, 0.3));
    }
  }
  // Cottage: white wall, slate roof, a chimney; its window is lit after dark.
  rect(mid, TOWER + 7, ROCK_TOP - 4, TOWER + 17, ROCK_TOP, white[1]);
  rect(mid, TOWER + 7, ROCK_TOP - 4, TOWER + 9, ROCK_TOP, white[light[0] > 0 ? 2 : 0]);
  for (let j = 0; j < 4; j++)
    rect(mid, TOWER + 5 + j, ROCK_TOP - 5 - j, TOWER + 19 - j, ROCK_TOP - 5 - j, rock[3]);
  rect(mid, TOWER + 15, ROCK_TOP - 10, TOWER + 16, ROCK_TOP - 8, red[2]);
  rect(mid, TOWER + 12, ROCK_TOP - 3, TOWER + 13, ROCK_TOP - 2, lit ? lampGlow : rock[3]);
  // Tower: tapered, red and white bands, shaded round; gallery, lantern and a red cap.
  const tall = 24;
  for (let j = 0; j <= tall; j++) {
    const half = 2.5 + j * 0.06,
      y = ROCK_TOP - tall + j;
    for (let x = Math.round(TOWER - half); x <= TOWER + half; x++) {
      const side = ((x - TOWER) / half) * Math.sign(light[0]);
      const tone = side > 0.3 ? 0 : side > -0.45 ? 1 : 2;
      put(mid, x, y, ((j + 1) % 10 < 5 ? red : white)[tone]);
    }
  }
  rect(mid, TOWER, ROCK_TOP - 2, TOWER, ROCK_TOP, rock[3]); // door
  put(mid, TOWER - 1, ROCK_TOP - 10, rock[3]);
  put(mid, TOWER + 1, ROCK_TOP - 18, rock[3]);
  const iron = grade(hex('#3a4654'), phase);
  rect(mid, TOWER - 4, ROCK_TOP - tall - 1, TOWER + 4, ROCK_TOP - tall - 1, iron); // gallery
  for (const dx of [-4, -2, 2, 4]) put(mid, TOWER + dx, ROCK_TOP - tall - 2, iron);
  rect(
    mid,
    TOWER - 2,
    LAMP - 2,
    TOWER + 2,
    LAMP + 1,
    lit ? [255, 244, 190] : grade(hex('#bcd8e8'), phase, 0),
  );
  for (const dx of [-2, 0, 2]) rect(mid, TOWER + dx, LAMP - 2, TOWER + dx, LAMP + 1, iron);
  if (lit) rect(mid, TOWER - 1, LAMP - 1, TOWER + 1, LAMP, [255, 250, 214]);
  rect(mid, TOWER - 3, LAMP - 3, TOWER + 3, LAMP - 3, red[2]);
  rect(mid, TOWER - 2, LAMP - 4, TOWER + 2, LAMP - 4, red[1]);
  rect(mid, TOWER - 1, LAMP - 5, TOWER + 1, LAMP - 5, red[light[0] > 0 ? 1 : 0]);
  put(mid, TOWER, LAMP - 6, iron);
  put(mid, TOWER, LAMP - 7, iron);

  // Sea: darker and bluer at the horizon, pale and green toward the sand. Sand from just above the highest
  // waterline down, paler and hazier where the beach runs away to the left.
  const swell = new Float32Array(W * H);
  const sand = ramp(
    winter ? ['#f0e8d0', '#dccfae', '#bca88a', '#94846c'] : ['#f8e8be', '#e8d09c', '#cbae7c', '#a2865e'],
    phase,
  ).map(c => dull(c, 0.3)) as unknown as Ramp;
  for (let x = 0; x < W; x++) {
    const sh = shore(x),
      top = Math.round(sh) - 7;
    for (let y = HZ; y < H; y++) {
      if (y <= sh + 8) {
        const k = clamp((y - HZ) / (sh - HZ));
        swell[y * W + x] = noise2(x * 0.03, y * 0.12);
        const c = pick(sea, 0.86 - 0.8 * k ** 0.8 + (noise2(x * 0.05, y * 0.3) - 0.5) * 0.25, x, y, 0.35);
        put(water, x, y, mix(c, skyLow, 0.34 * (1 - k) ** 3));
      }
      if (y < top) {
        const i = (y * W + x) * 4;
        put(near, x, y, [water[i], water[i + 1], water[i + 2]]);
        continue;
      }
      const d = y - sh,
        depth = clamp((y - HZ) / 100);
      const ripple = 0.5 + 0.5 * Math.sin(y * 0.9 + noise2(x * 0.04, y * 0.1) * 9);
      const c = pick(sand, 0.2 + 0.14 * ripple * noise2(x * 0.1, y * 0.2) + clamp(d / 84) * 0.5, x, y, 0.3);
      put(near, x, y, mix(c, skyLow, 0.3 * (1 - depth * 2.6) ** 2 * (depth < 0.385 ? 1 : 0)));
    }
  }
  // The foot of the lighthouse rock in the water, with a line of foam.
  const foamHi = grade(hex('#ffffff'), phase, 0);
  for (let x = 236; x < 318; x++) {
    const h = crag(x);
    if (h < 0.5) continue;
    const foot = 2 + Math.min(3, h * 0.4) + noise1(x * 0.4 + 7);
    for (let j = 0; j < foot; j++) put(near, x, HZ + j, rock[j < 1 ? 2 : 3]);
    if (hash(x * 1.9) > 0.3) put(near, x, HZ + Math.round(foot), mix(foamHi, sea[1], 0.25));
    for (let j = 1; j < 5; j++) tint(near, x, HZ + Math.round(foot) + j, rock[3], 0.3 - j * 0.06);
  }
  // Dunes behind the beach where it curves away to the left, with marram that gets smaller with distance.
  const g = ramp(GRASS[season], phase).map(c => dull(c, 0.25)) as unknown as Ramp;
  const dry = ramp(['#f4dfae', '#e2c68e', '#c29e6a', '#96784e'], phase).map(c =>
    dull(c, 0.3),
  ) as unknown as Ramp;
  const back = (x: number) => shore(x) + 4 + 72 * (x / 260) ** 2.2 - 3 * noise1(x * 0.08);
  const nearness = (y: number) => clamp((y - HZ) / 100, 0.08, 1);
  for (let x = 0; x < 280; x++)
    for (let y = Math.round(back(x)); y < H; y++) {
      const size = nearness(y),
        hummock = noise2((x * 0.045) / (0.25 + size), (y * 0.11) / (0.25 + size));
      const c = pick(dry, 0.2 + hummock * 0.5 - (y - back(x) < 2 ? 0.2 : 0), x, y, 0.3);
      put(near, x, y, mix(c, skyLow, 0.36 * (1 - size) ** 2));
    }
  for (let i = 0; i < 190; i++) {
    const x = hash(i * 2.9 + 4) * 272,
      y = back(x) + 1 + hash(i * 6.3) ** 1.3 * (H - back(x));
    if (y >= H) continue;
    const size = nearness(y);
    for (let b = 0; b < 5; b++) {
      const len = (3 + hash(i + b * 3.1) * 8) * size + 2,
        lean = (b - 2) * 0.35;
      for (let k = 0; k < len; k++)
        put(near, x + lean * k, y - k, mix(g[b % 2 ? 2 : 1], skyLow, 0.36 * (1 - size) ** 2));
    }
  }
  // Strand line: weed, shells, a starfish, driftwood.
  const weed = grade(hex('#4c6a44'), phase),
    wood = ramp(['#b89c7c', '#927a60', '#6c5848', '#463a34'], phase);
  for (let i = 0; i < 40; i++) {
    const x = 150 + hash(i * 3.1) * (W - 150),
      y = shore(x) + 9 + hash(i * 7.7) * 4;
    for (let k = 0; k < 5; k++) put(near, x + hash(i + k * 3) * 6, y + hash(i * 2 + k) * 2.4, weed);
  }
  for (let i = 0; i < 110; i++) {
    const x = 120 + hash(i * 5.3 + 2) * (W - 120),
      y = shore(x) + 7 + hash(i * 2.9) ** 1.5 * 56;
    put(near, x, y, grade(hex(['#ffffff', '#ffd8d0', '#f0e0ff', '#fff4d8'][i % 4]), phase, 0));
  }
  const star = grade(hex('#f08a4c'), phase);
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, -1],
    [-1, 1],
    [1, 1],
    [2, 0],
    [-2, 0],
    [0, -2],
  ])
    put(near, 366 + dx, shore(366) + 17 + dy, star);
  for (let i = 0; i <= 34; i++) {
    const x = 440 + i,
      y = HZ + 64 - i * 0.14;
    for (let j = -2; j <= 2; j++)
      put(near, x, y + j, pick(wood, 0.3 + (j + 2) * 0.17 + (i % 7 === 0 ? 0.2 : 0), x, y + j));
    tint(near, x + 2, y + 3, sand[3], 0.4);
  }
  line(near, 456, HZ + 60, 451, HZ + 54, wood[2]);
  // A reef off the beach on the right, where the seal hauls out. The swell is kept off it (see paintBeach).
  const boulder = ramp(['#b4b0a8', '#8a8888', '#62626c', '#42424e'], phase);
  const rocks: [number, number, number, number][] = [
    [REEF.x, REEF.y, 21, 10],
    [REEF.x + 27, REEF.y + 3, 13, 6],
    [REEF.x - 25, REEF.y + 4, 8, 4],
    [REEF.x + 46, REEF.y + 5, 6, 3],
  ];
  for (const [x, y, rx, ry] of rocks) {
    ball(reef, x, y, rx, ry, boulder, light, y + ry * 0.45);
    if (weather === 'snow' || (winter && grey))
      ball(
        reef,
        x,
        y - ry * 0.55,
        rx * 0.8,
        ry * 0.4,
        ramp(['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'], phase),
        light,
      );
    // Wet and dark along the waterline, with broken foam.
    for (let dx = -rx - 2; dx <= rx + 2; dx++) {
      const wy = Math.round(y + ry * 0.45);
      if (Math.abs(dx) < rx) put(reef, x + dx, wy, boulder[3]);
      if (hash(x + dx * 2.7) > 0.35) put(reef, x + dx, wy + 1, mix(foamHi, sea[1], 0.2));
      tint(near, x + dx, wy + 2, boulder[3], 0.3);
      tint(near, x + dx, wy + 3, boulder[3], 0.15);
    }
  }
  stamp(near, reef);

  // An abandoned rowboat, hauled up long ago and left: listing, paint peeling, half sunk in the sand.
  {
    const paint = ramp(['#9cd0c4', '#64a4a0', '#3c7878', '#28525c'], phase),
      inside = ramp(['#8c7460', '#6c5848', '#4c3c38', '#34282c'], phase);
    const {x: bx, len: L} = ROWBOAT,
      keel = (x: number) => ROWBOAT.keel + (x - bx - L) * 0.1; // she lies slightly stern-down
    for (let i = 0; i <= L; i++) {
      const u = i / L,
        x = bx + i,
        rim = keel(x) - 12 - 5 * u ** 3 - 2 * (1 - u) ** 4, // sheer: the bow sweeps up
        depth = 12 * Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.06)) ** 0.45;
      // Far gunwale and the hollow of the boat, seen over the near side.
      if (u > 0.05 && u < 0.93) {
        put(rowboat, x, rim - 5, wood[1]);
        for (let j = -4; j < 0; j++)
          put(rowboat, x, rim + j, inside[i % 17 === 6 || i % 17 === 7 ? 0 : j === -4 ? 3 : 2]);
      }
      // Near side: clinker planks, paint flaked back to bare wood in patches.
      for (let j = 0; j <= depth; j++) {
        const bare = noise2(x * 0.22, j * 0.6 + 9) > 0.62;
        const v = 0.15 + (j / 12) * 0.7 + (j % 4 === 3 ? 0.2 : 0);
        put(rowboat, x, rim + j, pick(bare ? wood : paint, v, x, Math.round(rim + j), 0.25));
      }
      put(rowboat, x, rim, wood[0]);
    }
    // A gap where a plank has sprung, a trailing painter, and one oar left lying beside her.
    rect(rowboat, bx + 22, keel(bx + 22) - 7, bx + 29, keel(bx + 22) - 7, inside[3]);
    for (let i = 0; i < 14; i++) put(rowboat, bx + L + 1 + i, keel(bx + L) - 13 + (i * i) / 11, wood[2]);
    line(rowboat, bx - 12, keel(bx) + 6, bx + 26, keel(bx) + 2, wood[1]);
    rect(rowboat, bx - 17, keel(bx) + 5, bx - 12, keel(bx) + 7, wood[0]);
    // Sand drifted against the hull, and her shadow on the beach.
    for (let x = bx - 2; x <= bx + L + 2; x++) {
      const drift = 2.6 * noise1(x * 0.13 + 3) + (x < bx + 18 ? 3 : 0);
      for (let j = 0; j < 3; j++)
        tint(near, x - 3 * Math.sign(light[0]), keel(x) + 1 + j, sand[3], 0.4 - j * 0.1);
      for (let j = 0; j < drift; j++)
        put(rowboat, x, keel(x) - j, pick(sand, 0.3 + j * 0.08, x, Math.round(keel(x)) - j, 0.3));
    }
  }

  // Close to the glass: a dune with marram grass and what is left of a sand fence.
  for (let x = 0; x < W; x++) {
    const top = dune(x),
      face = (dune(x + 4) - dune(x - 4)) * 0.035 * Math.sign(light[0]);
    for (let y = Math.round(top); y < H; y++) {
      const v = 0.14 + clamp((y - HZ - 48) / 52) * 0.42 + (noise2(x * 0.021, y * 0.06) - 0.5) * 0.3;
      put(front, x, y, pick(dry, v + face - (y - top < 2 ? 0.18 : 0), x, y, 0.3));
    }
  }
  const blooms = BLOOM[season];
  // Short grass in patches along the crest.
  for (let i = 0; i < 420; i++) {
    const x0 = hash(i * 2.3 + 1) * W,
      crest = dune(x0);
    if (noise1(x0 * 0.045 + 3) < (crest > HZ + 80 ? 0.62 : 0.4)) continue;
    const len = 6 + hash(i * 4.1) ** 1.5 * 14,
      lean = (hash(i * 7.7) - 0.5) * 1.1,
      y0 = crest + 3 + hash(i * 6.1) * 6;
    const bloom =
      blooms.length && hash(i * 3.3) > 0.84 ? grade(hex(blooms[i % blooms.length]), phase, 0) : null;
    blade(front, frontSway, x0, y0, len, lean, lean * 1.4, g[1 + Math.floor(hash(i * 5.9) * 2.4)], null);
    if (bloom) blade(front, frontSway, x0, y0 - len * 0.5, 6, lean, 0, bloom, bloom);
  }
  // The fence: three posts leaning their own ways, a rope sagging between them.
  const postAt: [number, number, number, number][] = [
    [POST.x, POST.top, 6, 1],
    [POST.x + 40, HZ + 9, 5, -2],
    [POST.x + 76, HZ + 21, 4, 3],
  ];
  const rope = grade(hex('#b9a27c'), phase),
    ropeDark = grade(hex('#7c6a54'), phase);
  const head = ([x, top, , lean]: (typeof postAt)[number]): [number, number] => [x + lean + 2, top + 7];
  for (let i = 0; i < 2; i++) {
    const [ax, ay] = head(postAt[i]),
      [bx, by] = head(postAt[i + 1]);
    for (let x = ax; x <= bx; x++) {
      const u = (x - ax) / (bx - ax),
        y = ay + (by - ay) * u + 22 * u * (1 - u);
      put(front, x, y, rope);
      put(front, x, y + 1, ropeDark);
    }
  }
  for (const [x, top, w, lean] of postAt) {
    const bottom = Math.round(dune(x)) + 8;
    for (let y = top; y < bottom; y++) {
      const cx = x + Math.round((lean * (bottom - y)) / (bottom - top));
      for (let i = 0; i < w; i++) {
        const side = light[0] > 0 ? w - 1 - i : i;
        const crack = noise2((x + i) * 1.7, y * 0.07) > 0.7 ? 0.3 : 0;
        put(
          front,
          cx + i,
          y,
          pick(wood, 0.12 + (side / (w - 1)) * 0.62 + crack + (y === top ? -0.3 : 0), cx + i, y, 0.2),
        );
      }
    }
    const [hx, hy] = head([x, top, w, lean]);
    rect(front, hx - 3, hy - 1, hx + w - 2, hy, rope);
    rect(front, hx - 3, hy + 1, hx + w - 2, hy + 1, ropeDark);
  }
  // A frayed end hangs from the first post.
  for (let k = 0; k < 13; k++)
    put(front, POST.x - 1 + Math.round(Math.sin(k * 0.5) * 1.2), POST.top + 8 + k, k > 10 ? rope : ropeDark);
  // Marram: tall arcing blades in clumps, the back ones darker, straw seed heads on some.
  for (const [cx, size] of CLUMPS) {
    const n = Math.round(24 * size + 6);
    for (let i = 0; i < n; i++) {
      const h = hash(cx + i * 3.7),
        h2 = hash(cx * 1.3 + i * 9.1),
        x0 = cx + (h - 0.5) * 30 * size;
      const tone = i < n * 0.4 ? 3 : i < n * 0.75 ? 2 : 1;
      blade(
        front,
        frontSway,
        x0,
        dune(x0) + 7,
        (20 + 52 * h2 ** 1.3) * size,
        (h - 0.5) * 1.2,
        (h - 0.5) * 2.4 + 0.3 + (hash(i * 5.9 + cx) - 0.5) * 0.8,
        g[tone],
        tone < 3 && size > 0.6 ? g[tone + 1] : null,
        tone < 3 && h2 > 0.6 ? g[0] : null,
      );
    }
  }

  const dark = ramp(['#4c4444', '#383034', '#282228', '#1a161c'], phase);
  const pale = ramp(['#ffffff', '#eef0f0', '#ccd2da', '#9ea8b8'], phase);
  return {
    far,
    mid,
    near,
    front,
    frontSway,
    water,
    reef,
    rowboat,
    swell,
    sea,
    foam: foamHi,
    cloudRamp: grey
      ? ramp(['#c4ccd4', '#a0aab6', '#7c8898', '#5c687c'], phase)
      : ramp(['#ffffff', '#eef2f8', '#cfdcec', '#a9bcd8'], phase),
    hazeRamp: ramp(
      grey ? ['#c4ccd4', '#a0aab6', '#7c8898', '#5c687c'] : ['#ffffff', '#eef2f8', '#cfdcec', '#a9bcd8'],
      phase,
      0.45,
      skyLow,
    ),
    sealAt: [REEF.x - 1, REEF.y - 8],
    rough: grey || winter,
    mats: {
      piper: [ramp(['#c8b094', '#a48c70', '#7c6850', '#544638'], phase), pale, dark],
      crab: [ramp(['#ff8a5c', '#e85c3c', '#b83c2c', '#7c2824'], phase), pale, dark],
      dolphin: [ramp(['#a8bccc', '#7c94ac', '#566e8c', '#3a4c68'], phase), pale, dark],
      seal: [ramp(['#b4b4b8', '#8c8c94', '#66666e', '#44444e'], phase), pale, dark],
      turtle: [
        ramp(['#9cb070', '#74884c', '#52643a', '#36442c'], phase),
        ramp(['#c8c088', '#a09c68', '#787850', '#54563c'], phase),
        dark,
      ],
      gull: [
        pale,
        ramp(['#c4ccd8', '#a0aaba', '#7c8698', '#5a6478'], phase),
        dark,
        ramp(['#ffd24c', '#f0b030', '#c88a24', '#946420'], phase),
      ],
      outline: grade(hex('#262030'), phase, 3),
    },
  };
}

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
    p = (t * 1.1 + 86) % (2 * span),
    along = p < span ? p : 2 * span - p;
  // Seen end-on as she turns: `s` is her length on the canvas, negative when the bow points left.
  return {x: 190 + along, s: (p < span ? 1 : -1) * clamp(Math.min(along, span - along) / 6, 0.25, 1)};
}

function paintSea(out: Buf, s: Scenery, t: number, phase: Phase, lim: Float32Array) {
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
  // Glitter on the water under the sun or moon.
  if (!s.rough) {
    const tick = Math.floor(t * 4),
      sunX = SUN[phase][0];
    for (let i = 0; i < 90; i++) {
      const y = HZ + 1 + Math.floor(hash(i * 3.3 + tick * 0.37) ** 1.8 * 27);
      const spread = 3 + (y - HZ) * 0.3;
      const x = Math.round(sunX + (hash(i * 9.1 + tick * 1.3) - 0.5) * 2 * spread);
      if (y < lim[x]) tint(out, x, y, phase === 'dusk' ? [255, 226, 160] : [255, 255, 255], 0.75);
    }
  }
}

/**
 * The wave that runs up the sand and slides back, with a foam edge and a wet sheen behind it. `lim` gets the
 * row where open water ends in each column.
 */
function paintSurf(out: Buf, s: Scenery, t: number, lim: Float32Array) {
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
    light: LIGHTS[phase],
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
  for (let j = 0; j < 12; j++)
    for (let i = -8; i <= 6; i++)
      if (hash(i * 3.1 + j * 7.7 + Math.floor(t * 3)) > 0.55 + j * 0.03)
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
  const light = LIGHTS[phase];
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
  if (phase === 'night' && weather === 'clear') stars(far, t, 420, HZ - 10);
  const grey = weather !== 'clear';
  for (let i = 0; i < 9; i++) {
    // Low over the horizon: small, slow and hazy. Higher up: the big ones.
    const low = i > 3;
    const w = low ? 34 + hash(i * 3.3) * 30 : 64 + hash(i * 3.3) * 54,
      x = ((hash(i * 7.1) * (W + 220) + t * (low ? 0.22 : 0.45 + hash(i) * 0.4)) % (W + 220)) - 110,
      base = low ? HZ - 13 - hash(i * 5.7) * 24 : HZ - 66 - hash(i * 5.7) * 62;
    cloud(
      far,
      x,
      base + (grey ? -6 : 0),
      w * (grey ? 1.6 : 1),
      low ? s.hazeRamp : s.cloudRamp,
      LIGHTS[phase],
      i * 13,
    );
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
const lim = new Float32Array(VISTA.w);
/**
 * Paints one frame into the layer buffers: far, the lighthouse's layer, sea and sand, front (canvas size),
 * then the animals' layer (canvas width, rows from VISTA.actorsTop down). Returns where the actors are and
 * which layers were left as they were: the far layer is redone three times a second, the lighthouse's layer
 * six times, and the animals' layer only while something on it moves.
 */
export function paintBeach(buffers: Buf[], t: number, season: Season, phase: Phase, weather: Weather) {
  const key = season + phase + weather;
  if (cache?.key !== key) cache = {key, s: build(season, phase, weather)};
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
  paintSurf(near, s, t, lim);
  paintSea(near, s, t, phase, lim);
  stamp(near, s.reef);
  paintDolphins(near, s, t, season, phase);
  const boxes = new Float32Array(MAX_ACTORS * BOX);
  const moving = paintActors(near, actors, boxes, s, t, season, phase, weather);
  const nextActors = moving ? '' : key;
  if (nextActors && actorsKey === nextActors) skip.push(4);
  actorsKey = nextActors;

  swayCopy(front, s.front, s.frontSway, t, 3.6);
  // A gull on the fence post.
  if (hash(Math.floor(t / 58) * 3.7 + 2) < 0.7) {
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
