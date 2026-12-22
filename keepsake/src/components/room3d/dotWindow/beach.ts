/**
 * Beachfront scene for the dot-grid window (`?window=dots`): sea, headland and lighthouse, a strip of sand and
 * dune grass, with shore animals. Same four layers and canvas as the Woodland scene; the Beachfront window is
 * shorter, so the picture is composed for the middle band of rows (see DotGridWindow).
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
  mix,
  newBuf,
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

const HZ = 135; // horizon row
const shore = (x: number) => 190 + 8 * Math.sin(x * 0.018 + 1) + (x - 124) * 0.05;
const lap = (t: number, x: number) => 4 * Math.sin(t * 0.7 + x * 0.02) + 1.5 * Math.sin(t * 1.3 + x * 0.07);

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
  /** Still noise for the swell, one value per sea pixel row/column. */
  swell: Float32Array;
  sea: Ramp;
  foam: RGB;
  cloudRamp: Ramp;
  sunX: number;
  mats: Mats;
  rough: boolean;
};
let cache: {key: string; s: Scenery} | null = null;

function build(season: Season, phase: Phase, weather: Weather): Scenery {
  const far = newBuf(),
    mid = newBuf(),
    near = newBuf(),
    front = newBuf(),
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

  // Sky, sun or moon, the far sea.
  gradient(far, SKY[phase], 20, HZ, 0, HZ);
  if (grey || winter)
    for (let y = 0; y < HZ; y++)
      for (let x = 0; x < W; x++) tint(far, x, y, dull([0, 0, 0], 1), grey ? 0.6 : 0.25);
  const sunX = phase === 'dusk' ? 150 : phase === 'day' ? 176 : 168,
    sunY = phase === 'dusk' ? HZ - 10 : phase === 'day' ? 70 : 78;
  if (!grey)
    orb(
      far,
      sunX,
      sunY,
      phase === 'dusk' ? 10 : 6,
      phase === 'dusk' ? 60 : 30,
      hex(phase === 'night' ? '#f2f4e8' : phase === 'dusk' ? '#fff0b0' : '#fffbe6'),
      hex(phase === 'night' ? '#9db4dc' : phase === 'dusk' ? '#ffc46a' : '#fff6d0'),
      phase === 'night' ? 0.5 : 0.8,
    );
  const sea = ramp(SEA[season], phase).map(c => dull(c, 0.45)) as unknown as Ramp;
  const skyLow = dull(at(SKY[phase], 1), 0.6);
  for (let y = HZ; y < H; y++) for (let x = 0; x < W; x++) put(far, x, y, mix(sea[3], skyLow, 0.35));
  // Headland with a lighthouse.
  const land = ramp(
    winter ? ['#b8c0c0', '#8e9aa0', '#66747e', '#465460'] : ['#9cb890', '#74967c', '#527468', '#385458'],
    phase,
    0.3,
    skyLow,
  );
  for (let x = 0; x < 104; x++) {
    const top = HZ - 20 * smooth(104, 20, x) * (0.75 + 0.25 * noise1(x * 0.09)) - 1;
    for (let y = Math.round(top); y < HZ; y++)
      put(
        far,
        x,
        y,
        pick(land, clamp((y - top) / 22 + 0.15 + (light[0] > 0 ? 0.2 : 0) * (x / 104)), x, y, 0.3),
      );
  }
  const lhX = 58,
    lhBase = Math.round(HZ - 20 * smooth(104, 20, lhX) * 0.85);
  const white = ramp(['#ffffff', '#e8ecf0', '#c0c8d4', '#8e98ac'], phase);
  for (let y = lhBase - 17; y <= lhBase; y++) {
    const half = 1.4 + (y - (lhBase - 17)) * 0.07;
    for (let x = Math.round(lhX - half); x <= lhX + half; x++)
      put(
        far,
        x,
        y,
        (y - lhBase + 17) % 8 >= 5
          ? grade(hex('#d0443c'), phase)
          : white[x < lhX ? (light[0] > 0 ? 2 : 0) : light[0] > 0 ? 0 : 2],
      );
  }
  rect(far, lhX - 2, lhBase - 21, lhX + 2, lhBase - 18, grade(hex('#3a4654'), phase));
  rect(far, lhX - 1, lhBase - 23, lhX + 1, lhBase - 22, grade(hex('#d0443c'), phase));

  // Sea: darker and bluer at the horizon, pale and green toward the sand.
  const swell = new Float32Array(W * H);
  for (let y = HZ; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = clamp((y - HZ) / 62);
      swell[y * W + x] = noise2(x * 0.03, y * 0.12);
      const c = pick(sea, 0.86 - 0.8 * k ** 0.8 + (noise2(x * 0.05, y * 0.3) - 0.5) * 0.25, x, y, 0.35);
      put(mid, x, y, mix(c, skyLow, 0.3 * (1 - k) ** 3));
    }

  // Sand, from just above the highest waterline down.
  const sand = ramp(
    winter ? ['#f0e8d0', '#dccfae', '#bca88a', '#94846c'] : ['#f8e8be', '#e8d09c', '#cbae7c', '#a2865e'],
    phase,
  );
  for (let x = 0; x < W; x++)
    for (let y = Math.round(shore(x)) - 7; y < H; y++) {
      const d = y - shore(x);
      const ripple = 0.5 + 0.5 * Math.sin(y * 0.9 + noise2(x * 0.04, y * 0.1) * 9);
      put(
        near,
        x,
        y,
        pick(sand, 0.22 + 0.14 * ripple * noise2(x * 0.1, y * 0.2) + clamp(d / 160) * 0.5, x, y, 0.3),
      );
    }
  // Strand line: weed, shells, a starfish, driftwood.
  const weed = grade(hex('#4c6a44'), phase),
    wood = ramp(['#b89c7c', '#927a60', '#6c5848', '#463a34'], phase);
  for (let i = 0; i < 16; i++) {
    const x = hash(i * 3.1) * W,
      y = shore(x) + 9 + hash(i * 7.7) * 5;
    for (let k = 0; k < 5; k++) put(near, x + hash(i + k * 3) * 6, y + hash(i * 2 + k) * 2.4, weed);
  }
  for (let i = 0; i < 46; i++) {
    const x = hash(i * 5.3 + 2) * W,
      y = shore(x) + 6 + hash(i * 2.9) * 44;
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
    put(near, 150 + dx, shore(150) + 24 + dy, star);
  for (let i = 0; i <= 30; i++) {
    const x = 66 + i,
      y = shore(66) + 34 - i * 0.12;
    for (let j = -2; j <= 2; j++)
      put(near, x, y + j, pick(wood, 0.3 + (j + 2) * 0.17 + (i % 7 === 0 ? 0.2 : 0), x, y + j));
  }
  line(near, 80, shore(66) + 30, 76, shore(66) + 24, wood[2]);
  // An abandoned rowboat, hauled up long ago and left: listing, paint peeling, half sunk in the sand.
  {
    const paint = ramp(['#9cd0c4', '#64a4a0', '#3c7878', '#28525c'], phase),
      inside = ramp(['#8c7460', '#6c5848', '#4c3c38', '#34282c'], phase);
    const bx = 118,
      L = 46,
      keel = (x: number) => shore(bx) + 31 + (x - bx) * 0.1; // she lies slightly stern-down
    for (let i = 0; i <= L; i++) {
      const u = i / L,
        x = bx + i,
        rim = keel(x) - 9 - 4 * u ** 3 - 1.5 * (1 - u) ** 4, // sheer: the bow sweeps up
        depth = 9 * Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.06)) ** 0.45;
      // Far gunwale and the hollow of the boat, seen over the near side.
      if (u > 0.05 && u < 0.93) {
        put(near, x, rim - 4, wood[1]);
        for (let j = -3; j < 0; j++)
          put(near, x, rim + j, inside[i % 13 === 5 || i % 13 === 6 ? 0 : j === -3 ? 3 : 2]);
      }
      // Near side: clinker planks, paint flaked back to bare wood in patches.
      for (let j = 0; j <= depth; j++) {
        const bare = noise2(x * 0.22, j * 0.6 + 9) > 0.62;
        const v = 0.15 + (j / 9) * 0.7 + (j % 3 === 2 ? 0.2 : 0);
        put(near, x, rim + j, pick(bare ? wood : paint, v, x, Math.round(rim + j), 0.25));
      }
      put(near, x, rim, wood[0]);
    }
    // A gap where a plank has sprung, a trailing painter, and one oar left lying beside her.
    rect(near, bx + 17, keel(bx + 17) - 5, bx + 22, keel(bx + 17) - 5, inside[3]);
    for (let i = 0; i < 14; i++) put(near, bx + L + 1 + i, keel(bx + L) - 10 + (i * i) / 14, wood[2]);
    line(near, bx - 10, keel(bx) + 5, bx + 20, keel(bx) + 2, wood[1]);
    rect(near, bx - 14, keel(bx) + 4, bx - 10, keel(bx) + 6, wood[0]);
    // Sand drifted against the hull, and its shadow.
    for (let x = bx - 2; x <= bx + L + 2; x++) {
      const drift = 2.2 * noise1(x * 0.13 + 3) + (x < bx + 14 ? 2.5 : 0);
      for (let j = 0; j < 3; j++) tint(near, x, keel(x) + 1 + j, sand[3], 0.35 - j * 0.1);
      for (let j = 0; j < drift; j++)
        put(near, x, keel(x) - j, pick(sand, 0.3 + j * 0.08, x, Math.round(keel(x)) - j, 0.3));
    }
  }
  // Rocks at the water's edge on the right.
  const rock = ramp(['#b4b0a8', '#8a8888', '#62626c', '#42424e'], phase);
  const rocks: [number, number, number, number][] = [
    [206, 196, 15, 9],
    [224, 200, 12, 8],
    [190, 201, 9, 5],
    [238, 204, 9, 6],
  ];
  for (const [x, y, rx, ry] of rocks) ball(near, x, y, rx, ry, rock, light, y + ry * 0.7);
  if (weather === 'snow' || (winter && grey)) {
    const snow = ramp(['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'], phase);
    for (const [x, y, rx, ry] of rocks) ball(near, x, y - ry * 0.55, rx * 0.8, ry * 0.4, snow, light);
  }

  // Dunes and grass along the sill.
  const g = ramp(GRASS[season], phase);
  const dune = (x: number) => 240 - 12 * smooth(80, 0, x) - 14 * smooth(160, 248, x) + 3 * noise1(x * 0.05);
  for (let x = 0; x < W; x++)
    for (let y = Math.round(dune(x)); y < H; y++)
      put(
        front,
        x,
        y,
        pick(sand, 0.3 + clamp((y - dune(x)) / 30) * 0.5 + (light[0] > 0 ? -0.1 : 0.1), x, y, 0.3),
      );
  const blooms = BLOOM[season];
  for (let i = 0; i < 300; i++) {
    const x0 = hash(i * 2.3 + 1) * W;
    if (x0 > 84 && x0 < 160 && hash(i * 1.7) > 0.3) continue; // keep the middle of the view open
    const len = 9 + hash(i * 4.1) ** 1.5 * 20,
      lean = (hash(i * 7.7) - 0.5) * 10;
    const c = g[Math.floor(hash(i * 5.9) * 3) + (hash(i) > 0.8 ? 1 : 0)];
    const y0 = dune(x0) + 3;
    for (let k = 0; k <= len; k++) {
      const u = k / len,
        x = Math.round(x0 + lean * u * u),
        y = Math.round(y0 - k);
      put(front, x, y, c);
      frontSway[y * W + x] = Math.round(255 * u * u);
      if (k === Math.round(len) && hash(i * 9.1) > 0.55) {
        // Seed head, or a flower in spring and summer.
        const head =
          blooms.length && hash(i * 3.3) > 0.5 ? grade(hex(blooms[i % blooms.length]), phase, 0) : g[0];
        for (const [dx, dy] of [
          [0, 0],
          [0, -1],
          [1, -1],
          [0, -2],
        ]) {
          put(front, x + dx, y + dy, head);
          if (y + dy >= 0) frontSway[(y + dy) * W + x + dx] = 255;
        }
      }
    }
  }
  // A weathered post for the gull.
  for (let y = 222; y < 262; y++)
    for (let x = 36; x <= 40; x++)
      put(front, x, y, pick(wood, 0.25 + (x - 36) * 0.17 + noise1(y * 0.6) * 0.2, x, y));

  const dark = ramp(['#4c4444', '#383034', '#282228', '#1a161c'], phase);
  const pale = ramp(['#ffffff', '#eef0f0', '#ccd2da', '#9ea8b8'], phase);
  return {
    far,
    mid,
    near,
    front,
    frontSway,
    swell,
    sea,
    foam: grade(hex('#ffffff'), phase, 0),
    cloudRamp: grey
      ? ramp(['#c4ccd4', '#a0aab6', '#7c8898', '#5c687c'], phase)
      : ramp(['#ffffff', '#eef2f8', '#cfdcec', '#a9bcd8'], phase),
    sunX,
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

const PIPER: Visitor = {
  chance: 0.8,
  loop: 31,
  baseline: 214,
  route: [
    [2, -10, 'walk'],
    [5, 70, 'walk'],
    [8, 70, 'graze'],
    [10.5, 130, 'walk'],
    [13.5, 130, 'graze'],
    [17, 262, 'walk'],
  ],
};
const CRAB: Visitor = {
  chance: 0.75,
  loop: 43,
  baseline: 236,
  route: [
    [4, 262, 'walk'],
    [10, 200, 'walk'],
    [14, 200, 'still'],
    [19, 156, 'walk'],
    [23, 156, 'still'],
    [33, -12, 'walk'],
  ],
};
const TURTLE: Visitor = {
  chance: 0.6,
  loop: 96,
  baseline: 226,
  route: [
    [4, -14, 'walk'],
    [40, 112, 'walk'],
    [48, 112, 'still'],
    [90, 262, 'walk'],
  ],
};

function paintSea(out: Buf, s: Scenery, t: number, phase: Phase) {
  const crest = mix(s.sea[0], s.foam, 0.6);
  const cut = s.rough ? 0.72 : 0.86;
  for (let y = HZ + 1; y < 206; y++) {
    const d = y - HZ,
      ph = 30 * Math.log(1 + d / 6) - t * 0.9;
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const v = Math.sin(ph + s.swell[row + x] * 7);
      if (v > cut) tint(out, x, y, crest, (v - cut) * (s.rough ? 2.4 : 3.2));
      else if (v < -0.9) tint(out, x, y, s.sea[3], 0.3);
    }
  }
  // Glitter on the water under the sun or moon.
  if (!s.rough) {
    const tick = Math.floor(t * 4);
    for (let i = 0; i < 70; i++) {
      const y = HZ + 1 + Math.floor(hash(i * 3.3 + tick * 0.37) ** 1.6 * 52);
      const spread = 3 + (y - HZ) * 0.22;
      const x = s.sunX + (hash(i * 9.1 + tick * 1.3) - 0.5) * 2 * spread;
      tint(out, x, y, phase === 'dusk' ? [255, 226, 160] : [255, 255, 255], 0.75);
    }
  }
}

/** The wave that runs up the sand and slides back, with a foam edge and a wet sheen behind it. */
function paintSurf(out: Buf, s: Scenery, t: number) {
  for (let x = 0; x < W; x++) {
    const top = Math.round(shore(x)) - 7,
      edge = shore(x) + lap(t, x),
      reach = shore(x) + 6.5;
    for (let y = top; y <= reach; y++) {
      if (y < edge - 1.5)
        out[(y * W + x) * 4 + 3] = 0; // open water: let the sea layer show
      else if (y <= edge + 1.5) put(out, x, y, hash(x * 3.1 + Math.floor(t * 3)) > 0.2 ? s.foam : s.sea[0]);
      else {
        tint(out, x, y, s.sea[2], 0.3 * (1 - (y - edge) / (reach - edge + 1)));
        // Lacy foam left behind as the wave slides back.
        if (y < edge + 5 && hash(x * 1.7 + y * 9.1) > 0.8) tint(out, x, y, s.foam, 0.7);
      }
    }
    // A breaker further out.
    const by = shore(x) - 13 + 2 * Math.sin(t * 0.7 + x * 0.05 + 2);
    if (noise1(x * 0.11 + t * 0.3) > 0.42) {
      tint(out, x, by, s.foam, 0.85, false);
    }
  }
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
  shadow = 0,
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
  if (shadow) groundShadow(out, x, baseline, shadow * scale, LIGHTS[phase]);
  drawAnimal(out, parts, o);
}

function paintWildlife(mid: Buf, near: Buf, front: Buf, s: Scenery, t: number, season: Season, phase: Phase) {
  // Dolphins: a pod crossing in a few leaps, now and then.
  const n = Math.floor(t / 37),
    tt = t % 37;
  if (season !== 'winter' && hash(n * 5.3 + 1) < 0.6) {
    const dir = hash(n * 2.1) < 0.5 ? 1 : -1,
      x0 = dir > 0 ? 20 + hash(n) * 40 : W - 20 - hash(n) * 40,
      start = 2 + hash(n * 7.7) * 14,
      surf = HZ + 20 + Math.round(hash(n * 3.9) * 10);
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
          actor(mid, s, phase, s.mats.dolphin, dolphinParts(ang), x, y, 0.85, dir < 0);
          // Hide whatever is still under the surface.
          for (let yy = sy; yy < sy + 16; yy++)
            for (let xx = Math.round(x) - 18; xx <= x + 18; xx++)
              if (xx >= 0 && xx < W) {
                const i = (yy * W + xx) * 4;
                mid[i] = s.mid[i];
                mid[i + 1] = s.mid[i + 1];
                mid[i + 2] = s.mid[i + 2];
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
            put(mid, ex + Math.sin(a) * 7 * k, sy - Math.cos(a) * 7 * k * (1 - k) * 3, s.foam);
          }
          for (let xx = -5; xx <= 5; xx++) tint(mid, ex + xx, sy, s.foam, 0.7 * (1 - k));
        }
      }
  }
  // A seal hauled out on the rocks in the cold months.
  if ((season === 'winter' || season === 'autumn') && hash(Math.floor(t / 120) + 5) < 0.8) {
    const up = smooth(0.55, 0.8, Math.sin(t * 0.23)) * (0.8 + 0.2 * Math.sin(t * 2.1));
    actor(near, s, phase, s.mats.seal, sealParts(up, t), 207, 189, 1.15, true);
  }
  // Sandpipers run the waterline in a little group, stopping to probe the sand.
  for (let i = 0; i < 3; i++) {
    const v = visit(PIPER, 1, t, i * 0.7);
    if (!v) continue;
    const st = v.st,
      base = v.baseline + i * 4 - 2;
    actor(
      near,
      s,
      phase,
      s.mats.piper,
      piperParts(Math.abs(st.x), st.moving, st.graze * (0.5 + 0.5 * Math.sin(t * 9 + i)), t),
      st.x - st.dir * i * 9,
      base,
      1.15,
      st.dir < 0,
      4,
    );
  }
  const crab = visit(CRAB, 2, t);
  if (crab && season !== 'winter')
    actor(
      near,
      s,
      phase,
      s.mats.crab,
      crabParts(Math.abs(crab.st.x), crab.st.moving, t),
      crab.st.x,
      crab.baseline,
      1.25,
      false,
      5,
    );
  // On summer evenings a sea turtle hauls itself along the beach.
  const turtle = season === 'summer' && phase !== 'day' ? visit(TURTLE, 3, t) : null;
  if (turtle)
    actor(
      near,
      s,
      phase,
      s.mats.turtle,
      turtleParts(Math.abs(turtle.st.x), turtle.st.moving),
      turtle.st.x,
      turtle.baseline,
      1.4,
      turtle.st.dir < 0,
      6,
    );
  // A gull on the post.
  if (hash(Math.floor(t / 58) * 3.7 + 2) < 0.7) {
    const look = Math.sin(t * 0.5) > 0.3 ? 1 : 0;
    actor(front, s, phase, s.mats.gull, gullParts(look, t), 38, 221, 1.3, Math.sin(t * 0.17) > 0);
  }
}

/** Paints one frame into the four layer buffers. */
/**
 * The lighthouse at work: the lamp turns once every 12 seconds or so. Seen from the side its beam is a long
 * wedge that shortens as it swings toward or away from the window, and it flares as it points straight at us.
 */
function paintBeam(far: Buf, t: number, phase: Phase) {
  const LX = 58,
    LY = HZ - 37,
    warm: RGB = [255, 240, 176];
  const turn = t * 0.52,
    side = Math.cos(turn),
    toward = Math.sin(turn);
  const strength = phase === 'night' ? 0.55 : 0.32;
  const len = Math.abs(side) * 120,
    dir = side > 0 ? 1 : -1;
  for (let d = 2; d < len; d++) {
    const half = 0.6 + d * 0.075,
      fade = (1 - d / len) * strength;
    for (let j = -Math.ceil(half); j <= half; j++) {
      const x = LX + dir * d,
        y = LY + j - d * 0.03;
      const k = fade * (1 - Math.abs(j) / (half + 1));
      if (k > bayer(x, Math.round(y)) * 0.25) tint(far, x, y, warm, k);
    }
  }
  // The lamp itself always glows; it flares when the beam sweeps across the window.
  const flare = Math.max(0, toward) ** 8;
  orb(far, LX, LY, 1, 4 + Math.round(flare * 16), [255, 250, 214], warm, 0.5 + 0.5 * flare);
}

/** A small sloop working along the coast: hull, cabin, mainsail and jib, rocking on the swell. */
function paintBoat(mid: Buf, t: number, phase: Phase) {
  const x = Math.round(((t * 0.8 + 90) % (W + 90)) - 45),
    y = HZ + 10 + Math.round(0.9 * Math.sin(t * 0.9)),
    lean = Math.sin(t * 0.9 + 1) * 0.04; // the mast tips a little as she rocks
  const c = (h: string, tone = 0.5) => grade(hex(h), phase, tone);
  const sail = c('#fff6e0', 0),
    shade = c('#e4d4b4', 0.2),
    spar = c('#5c3c2c');
  // Reflection first, so the hull sits over it.
  for (let j = 0; j < 12; j++)
    for (let i = -8; i <= 6; i++)
      if (hash(i * 3.1 + j * 7.7 + Math.floor(t * 3)) > 0.55 + j * 0.03)
        tint(mid, x + i + Math.round(Math.sin(t * 2 + j) * 1.2), y + 6 + j, sail, 0.3);
  // Sails: the mainsail aft of the mast, the jib forward of it.
  const mastTop = y - 30;
  for (let k = 0; k < 26; k++) {
    const row = mastTop + 2 + k,
      mx = x + 1 + Math.round((26 - k) * lean * 6);
    for (let i = 0; i <= k * 0.5; i++)
      put(mid, mx - 1 - i, row, k % 7 === 6 || i === Math.floor(k * 0.5) ? shade : sail);
    if (k > 3)
      for (let i = 0; i <= (k - 3) * 0.48; i++) put(mid, mx + 2 + i, row, i > (k - 3) * 0.3 ? sail : shade);
    put(mid, mx, row, spar);
  }
  const top = x + 1 + Math.round(26 * lean * 6);
  rect(mid, top, mastTop, top, mastTop + 1, spar);
  const fly = Math.sin(t * 5) > 0 ? 0 : 1;
  rect(mid, top - 3, mastTop + fly, top - 1, mastTop + fly, c('#d0443c'));
  rect(mid, x - 13, y - 3, x, y - 3, spar); // boom
  // Cabin with a porthole, lit after dark.
  rect(mid, x - 6, y - 2, x + 3, y - 1, c('#f0ece0', 0.2));
  rect(mid, x - 6, y - 3, x + 3, y - 3, c('#7a4c38'));
  const lit = phase !== 'day';
  put(mid, x - 3, y - 1, lit ? [255, 222, 140] : c('#2c3c50'));
  put(mid, x, y - 1, lit ? [255, 222, 140] : c('#2c3c50'));
  // Hull: a white rail, a navy side and a red boot, with a raked bow to the right and a counter stern.
  for (let j = 0; j < 5; j++) {
    const col = j === 0 ? c('#f4f0e4', 0.2) : j < 3 ? c('#2c4a6c') : c('#8c342c');
    for (let i = x - 13 + j; i <= x + 14 - j * 1.6; i++) put(mid, i, y + j, col);
  }
  put(mid, x + 15, y, c('#f4f0e4', 0.2));
  rect(mid, x + 14, y - 1, x + 18, y - 1, spar); // bowsprit
  // Bow wave and a broken wake astern.
  const foam: RGB = grade([255, 255, 255], phase, 0);
  for (let i = 0; i < 4; i++) put(mid, x + 12 - i, y + 4 + (i > 1 ? 1 : 0), foam);
  for (let i = 0; i < 16; i++)
    if (hash(i * 5.3 + Math.floor(t * 4)) > 0.4) put(mid, x - 12 - i * 1.5, y + 4 + (i & 1), foam);
  if (lit) orb(mid, top, mastTop, 0, 4, [255, 236, 170], [255, 226, 150], 0.6);
}

export function paintBeach(buffers: Buf[], t: number, season: Season, phase: Phase, weather: Weather) {
  const key = season + phase + weather;
  if (cache?.key !== key) cache = {key, s: build(season, phase, weather)};
  const s = cache.s;
  const [far, mid, near, front] = buffers;
  far.set(s.far);
  if (phase === 'night' && weather === 'clear') stars(far, t, 130, HZ - 12);
  if (phase !== 'day') paintBeam(far, t, phase);
  for (let i = 0; i < 4; i++) {
    const w = 30 + hash(i * 3.3) * 34,
      x = ((hash(i * 7.1) * (W + 120) + t * (0.5 + hash(i) * 0.6)) % (W + 120)) - 60;
    cloud(
      far,
      x,
      72 + hash(i * 5.7) * 44 + (weather !== 'clear' ? -8 : 0),
      w * (weather !== 'clear' ? 1.6 : 1),
      s.cloudRamp,
      LIGHTS[phase],
      i * 13,
    );
  }
  // Gulls wheeling; geese heading south in autumn.
  const wing = grade(hex('#f4f6f8'), phase, 0),
    darkWing = grade(hex('#39404c'), phase);
  if (phase !== 'night')
    for (let i = 0; i < 5; i++) {
      const loop = 26 + i * 7,
        u = ((t + i * 11) % loop) / loop;
      if (hash(Math.floor((t + i * 11) / loop) * 3.1 + i) > 0.6) continue;
      const dir = i % 2 ? 1 : -1;
      const x = dir > 0 ? -20 + u * (W + 40) : W + 20 - u * (W + 40),
        y = 62 + i * 13 + 10 * Math.sin(u * 9 + i);
      bird(far, x, y, 4 + (i % 3), t * (3 + i * 0.4) + i, i % 2 ? wing : darkWing);
    }
  if (season === 'autumn' && phase !== 'night') {
    const u = (t % 61) / 61;
    if (hash(Math.floor(t / 61) + 9) < 0.7)
      for (let k = -4; k <= 4; k++)
        bird(
          far,
          W + 30 - u * (W + 90) + Math.abs(k) * 7,
          50 + Math.abs(k) * 3 + (k < 0 ? 0 : 1),
          3,
          t * 5 + k,
          darkWing,
        );
  }

  mid.set(s.mid);
  paintSea(mid, s, t, phase);
  // A sloop along the coast in fair weather.
  if (weather === 'clear' && season !== 'winter') paintBoat(mid, t, phase);
  near.set(s.near);
  paintSurf(near, s, t);
  swayCopy(front, s.front, s.frontSway, t, 3);
  paintWildlife(mid, near, front, s, t, season, phase);
  // Blown sand, spindrift or spring petals close to the glass.
  if (season === 'spring' && phase === 'day')
    for (let i = 0; i < 10; i++) {
      const u = (t * (0.05 + hash(i) * 0.04) + hash(i * 3)) % 1;
      put(front, u * (W + 20) - 10, 150 + hash(i * 7) * 90 + 6 * Math.sin(t + i), [255, 214, 228]);
    }
  if (season === 'summer' && phase !== 'day')
    for (let i = 0; i < 12; i++) {
      const glow = Math.sin(t * (1 + hash(i)) + i * 2);
      if (glow > 0.2)
        tint(
          front,
          hash(i * 3.3) * W + 5 * Math.sin(t * 0.3 + i),
          222 + hash(i * 5.1) * 26 + 3 * Math.sin(t * 0.5 + i),
          [236, 255, 150],
          glow,
          true,
        );
    }
}
