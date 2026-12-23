/**
 * The still parts of the Beachfront dot-grid scene, painted once per season, time of day and weather: sky and
 * far headlands, the lighthouse on its rock, sea and sand, the rowboat, and the near dune with its marram and
 * sand fence. beach.ts adds everything that moves.
 */
import type {Phase} from '../../room/RoomFurniture';
import {
  bayer,
  clamp,
  grade,
  H,
  hash,
  hex,
  line,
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
import {at, ball, gradient, LIGHTS, orb, pick, rect, type Light, type Stops, type Weather} from './kit';

export const VISTA = VISTAS.beachfront!;
export const HZ = VISTA.horizon; // the sea horizon: it never moves
/** The lighthouse: tower column, the row its rock tops out at, and the lamp. */
const ROCK_TOP = HZ - 11;
export const TOWER = 260,
  LAMP = HZ - 39;
/** The abandoned rowboat: stern column, length, row of the keel. */
export const ROWBOAT = {x: 268, len: 60, keel: HZ + 56};
/** The old fence post the gull likes: column and top row. */
export const POST = {x: 338, top: HZ - 6};
/** The reef the seal hauls out on: its biggest rock. */
export const REEF = {x: 482, y: HZ + 18};
/** Mean waterline. The beach curves away to the far headland on the left; level at both canvas edges. */
export const shore = (x: number) =>
  HZ +
  29 -
  17 * smooth(260, 0, x) ** 1.4 +
  2 * Math.cos((x * 6 * Math.PI) / VISTA.w) +
  5 * smooth(400, 640, x);
/** Crest of the near dune (front layer): high on the left, low in the middle, rising again on the right. */
const dune = (x: number) =>
  HZ +
  88 -
  36 * smooth(330, 150, x) -
  22 * smooth(420, 540, x) +
  3 * noise1(x * 0.05) -
  5 * noise1(x * 0.017);
/** At dusk the sun goes down behind the low end of the lighthouse rock, so the light comes from the right all day. */
export const LIT: Record<Phase, Light> = {...LIGHTS, dusk: [0.75, -0.4]};
export const SUN: Record<Phase, [number, number, number, number]> = {
  day: [388, HZ - 104, 7, 34],
  dusk: [281, HZ - 10, 11, 66],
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
export type Scenery = {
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
export function stamp(out: Buf, reef: Buf) {
  for (let y = REEF.y - 12; y < REEF.y + 10; y++)
    for (let i = (y * W + REEF.x - 36) * 4; i < (y * W + REEF.x + 56) * 4; i += 4)
      if (reef[i + 3]) {
        out[i] = reef[i];
        out[i + 1] = reef[i + 1];
        out[i + 2] = reef[i + 2];
      }
}

export function buildBeach(season: Season, phase: Phase, weather: Weather): Scenery {
  const far = newBuf(),
    mid = newBuf(),
    near = newBuf(),
    front = newBuf(),
    water = newBuf(),
    reef = newBuf(),
    rowboat = newBuf(),
    frontSway = new Uint8Array(W * H);
  const light = LIT[phase];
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
  // High, thin cloud, so the tall sky seen from close to the glass is not empty.
  if (!grey) {
    const wisp = grade(hex('#ffffff'), phase, 0);
    for (let y = 4; y < HZ - 64; y++)
      for (let x = 0; x < W; x++) {
        const v = noise2(x * 0.011 + y * 0.03, y * 0.09) * smooth(HZ - 64, HZ - 90, y) * smooth(0, 14, y);
        if (v > 0.54 + bayer(x, y) * 0.22) tint(far, x, y, wisp, phase === 'night' ? 0.08 : 0.22);
      }
  }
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
        // No blade reaches the horizon, where its seed head would hang in the sky like a stray mark.
        Math.min((20 + 52 * h2 ** 1.3) * size, dune(x0) - HZ - 3),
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
