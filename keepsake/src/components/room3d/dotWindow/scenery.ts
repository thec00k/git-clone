/**
 * The still parts of the Woodland dot-grid scene, painted once per season and time of day:
 * sky, mountains, a far and a near forest, the meadow with its stream, and two close pines.
 * It is a wide view (gfx.ts `CANVAS.vista`): the window shows a different part of it from each spot in the
 * room, so the picture has to hold up everywhere, with its best part around column `FOCUS`, which is what
 * the room's opening view looks at.
 */
import type {Phase} from '../../room/RoomFurniture';
import {
  bayer,
  clamp,
  grade,
  H,
  hash,
  hash2,
  hex,
  HORIZON,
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

/** Column the opening view of the room is centred on: the main peak, the stream and the animals' stops. */
export const FOCUS = 205;
/** Sun or moon: column, row, radius, glow radius. */
export const ORB = (phase: Phase): [number, number, number, number] =>
  phase === 'day'
    ? [268, HORIZON - 170, 8, 38]
    : phase === 'dusk'
      ? [128, HORIZON - 46, 12, 72]
      : [276, HORIZON - 152, 8, 30];

export type Cloud = {w: number; h: number; data: Uint8ClampedArray; x: number; y: number; speed: number};
export type Scenery = {
  sky: Buf;
  /** Mountains and far hills; clouds pass behind them. */
  hills: Buf;
  clouds: Cloud[];
  trees: Buf;
  treeSway: Uint8Array;
  near: Buf;
  /** Stream pixels: index into the canvas, distance downstream, and position across (-1..1). */
  water: {index: Int32Array; along: Float32Array; across: Float32Array; glint: RGB; ripple: RGB};
  front: Buf;
  frontSway: Uint8Array;
  haze: RGB;
  /** Unit vector from a surface toward the light, canvas axes (y down). */
  light: readonly [number, number];
};

const SKY: Record<Phase, [number, string][]> = {
  day: [
    [0, '#3f7fc4'],
    [0.45, '#7db5e2'],
    [0.8, '#c9e6f0'],
    [1, '#f3efd4'],
  ],
  dusk: [
    [0, '#272456'],
    [0.3, '#56427f'],
    [0.55, '#a8527f'],
    [0.75, '#e9785f'],
    [0.9, '#fbae5c'],
    [1, '#ffd98a'],
  ],
  night: [
    [0, '#050818'],
    [0.4, '#0b1533'],
    [0.8, '#182b54'],
    [1, '#2b4673'],
  ],
};
const WINTER_DAY: [number, string][] = [
  [0, '#6e9fcb'],
  [0.5, '#a9cbe2'],
  [0.85, '#dcebef'],
  [1, '#f4f2e6'],
];
const LIGHT: Record<Phase, readonly [number, number]> = {
  day: [0.5, -0.87],
  dusk: [-0.9, -0.43],
  night: [0.45, -0.9],
};

const PINE = ['#6c9a5c', '#447249', '#2d523e', '#1c3632'];
const TRUNK = ['#9a7654', '#6f4f3b', '#4c3530', '#2f2327'];
const BIRCH = ['#f6f2e4', '#d9d6ca', '#a7a9ae', '#3b3737'];
const SNOW = ['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'];
const ROCK = ['#bdb8ab', '#908c88', '#67656c', '#45444f'];
const LEAF: Record<Season, string[][]> = {
  spring: [
    ['#c8e47e', '#93cb60', '#61a353', '#3c7849'],
    ['#ffeef3', '#f8c3d3', '#de92b0', '#a9648d'],
    ['#b4dc74', '#84c05a', '#56984f', '#377047'],
  ],
  summer: [
    ['#a3d05e', '#6fab48', '#458340', '#2b5d3b'],
    ['#8fc456', '#5f9e44', '#3c783e', '#275439'],
  ],
  autumn: [
    ['#ffdd66', '#f3b63c', '#d08728', '#8f5625'],
    ['#ffb54a', '#ef8632', '#c3582b', '#7f3425'],
    ['#f47a4c', '#d44c35', '#a03031', '#602131'],
  ],
  winter: [TRUNK],
};
const GRASS: Record<Season, string[]> = {
  spring: ['#c4e274', '#97cb5c', '#6cac51', '#4a884b'],
  summer: ['#aad260', '#81b84f', '#5e9c49', '#417c45'],
  autumn: ['#e6cd6c', '#cbab53', '#a98b44', '#7d693b'],
  winter: SNOW,
};
const BLOOM: Record<Season, string[]> = {
  // Spring is soft (violets, bluebells, primrose); summer is stronger (lupin, cornflower, poppy).
  spring: ['#fff6a8', '#b48cf0', '#ffc7d8', '#7fa8f5', '#ffffff', '#ffab5e'],
  summer: ['#ffe066', '#9a5fe0', '#ff8a2e', '#4f86f0', '#ffffff', '#ff6f5e'],
  autumn: ['#e8893a', '#c9502e', '#f3c653'],
  winter: [],
};

const skyAt = (stops: [number, string][], k: number): RGB => {
  for (let i = 1; i < stops.length; i++)
    if (k <= stops[i][0]) {
      const [a, ca] = stops[i - 1],
        [b, cb] = stops[i];
      return mix(hex(ca), hex(cb), (k - a) / (b - a));
    }
  return hex(stops[stops.length - 1][1]);
};

/** Picks a ramp step from a continuous shade value (0 light .. 1 dark), dithered at the boundaries. */
const step = (shade: number, x: number, y: number, spread = 0.12) =>
  clamp(Math.floor(shade * 4 + (bayer(x, y) - 0.5) * spread * 8), 0, 3);

function paintSky(sky: Buf, stops: [number, string][], phase: Phase, winter: boolean) {
  const bands = 26;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = clamp(y / HORIZON);
      put(sky, x, y, skyAt(stops, Math.min(1, Math.floor(k * bands + bayer(x, y)) / bands)));
    }
  // Sun or moon with a soft dithered halo.
  const [cx, cy, r, glowR] = ORB(phase);
  const core = hex(phase === 'day' ? '#fffbe6' : phase === 'dusk' ? '#fff0b0' : '#f2f4e8');
  const glow = hex(
    phase === 'day' ? (winter ? '#ffffff' : '#fff6d0') : phase === 'dusk' ? '#ffc46a' : '#9db4dc',
  );
  for (let y = cy - glowR; y <= cy + glowR; y++)
    for (let x = cx - glowR; x <= cx + glowR; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r) put(sky, x, y, d > r - 1.2 && phase !== 'night' ? mix(core, glow, 0.6) : core);
      else if (d < glowR) {
        const a = (1 - (d - r) / (glowR - r)) ** 2 * (phase === 'night' ? 0.5 : 0.85);
        const q = Math.floor(a * 5 + bayer(x, y)) / 5;
        if (q > 0) tint(sky, x, y, glow, q * 0.8);
      }
    }
  if (phase === 'night') {
    const crater = hex('#c5cbc6');
    for (const [dx, dy] of [
      [-3, -2],
      [1, 3],
      [3, -2],
      [-2, 3],
      [0, 0],
      [-4, 1],
    ] as const)
      put(sky, cx + dx, cy + dy, crater);
  }
}

function makeCloud(
  seed: number,
  width: number,
  r: Ramp,
  lit: readonly [number, number],
): Omit<Cloud, 'x' | 'y' | 'speed'> {
  const h = Math.round(width * 0.46) + 5;
  const base = h - 2;
  // Billows along a flat-ish base, with a second, smaller tier piled on top.
  const puffs: [number, number, number][] = [];
  const n = 4 + Math.floor(width / 9);
  for (let i = 0; i < n; i++) {
    const fx = (i + 0.5 + (hash(seed + i) - 0.5) * 0.7) / n;
    const rr = Math.max(
      2.2,
      (2.5 + width * 0.15 * (1 - Math.abs(fx - 0.45) * 1.55)) * (0.8 + hash(seed + i * 7) * 0.4),
    );
    puffs.push([fx * width, base - rr * 0.55, rr]);
  }
  for (let i = 0; i < Math.floor(n / 2); i++) {
    const fx = 0.28 + 0.44 * ((i + hash(seed + i * 11)) / Math.max(1, Math.floor(n / 2)));
    const rr = Math.max(2, width * (0.09 + hash(seed + i * 5) * 0.05));
    puffs.push([fx * width, base - width * 0.17 - rr * 0.5 - hash(seed + i * 13) * 2, rr]);
  }
  const floor = (x: number) => base - Math.round(noise1(x * 0.35 + seed) * 1.4);
  const data = new Uint8ClampedArray(width * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < width; x++) {
      if (y > floor(x)) continue;
      // Shade by the front-most billow the pixel belongs to, like a cluster of soft balls.
      let tone = -1;
      for (const [px, py, pr] of puffs) {
        const nx = (x - px) / pr,
          ny = (y - py) / pr;
        if (nx * nx + ny * ny > 1) continue;
        const lam = nx * lit[0] + ny * lit[1] + (bayer(x, y) - 0.5) * 0.3;
        tone = lam > 0.2 ? 0 : lam > -0.5 ? 1 : 2;
      }
      if (tone < 0) continue;
      if (lit[1] < 0 && floor(x) - y < 1.5 + bayer(x, y)) tone = 2; // shaded underside
      const c = r[tone];
      const i = (y * width + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = 255;
    }
  return {w: width, h, data};
}

function paintMountains(
  hills: Buf,
  phase: Phase,
  season: Season,
  haze: RGB,
  light: readonly [number, number],
) {
  const winter = season === 'winter';
  const ridged = (v: number) => 1 - Math.abs(2 * v - 1);
  // One great peak stands a little left of centre with lower shoulders either side: a few large shapes,
  // lopsided on purpose. A nearer, darker range runs in front of it.
  const bump = (x: number, at: number, left: number, right: number) =>
    Math.exp(-(((x - at) / (x < at ? left : right)) ** 2));
  const massif = (x: number) =>
    Math.max(bump(x, FOCUS + 6, 58, 96), 0.62 * bump(x, 420, 70, 56), 0.4 * bump(x, 70, 50, 70));
  const ranges = [
    {
      base: HORIZON - 16,
      amp: 132,
      f: 0.0085,
      seed: 3.7,
      hz: 0.56,
      shape: 0.62,
      rock: ['#9fb1c6', '#8498b4', '#6d83a4', '#5a7096'],
    },
    {
      base: HORIZON - 6,
      amp: 62,
      f: 0.013,
      seed: 11.2,
      hz: 0.3,
      shape: 0,
      rock: ['#8f9fae', '#6f8297', '#566b84', '#42556f'],
    },
  ];
  for (const m of ranges) {
    const rock = ramp(m.rock, phase, m.hz, haze);
    const snow = ramp(SNOW, phase, m.hz * 0.7, haze);
    const top = (x: number) => {
      const lift = m.shape ? massif(x) : 1;
      return (
        m.base -
        m.amp *
          (m.shape * lift +
            (1 - m.shape) *
              (0.4 + 0.6 * lift) *
              (0.62 * ridged(noise1(x * m.f + m.seed)) ** 1.25 +
                0.26 * ridged(noise1(x * m.f * 2.7 + m.seed * 3)) +
                0.12 * noise1(x * m.f * 9 + m.seed * 5)))
      );
    };
    for (let x = 0; x < W; x++) {
      const t = top(x);
      for (let y = Math.round(t); y < HORIZON + 6; y++) {
        const d = y - t;
        // Skewed sampling turns noise into spurs and gullies running down from the ridge.
        const sx = x - d * 0.85 * Math.sign(light[0]);
        // Cross-grain keeps a tall face from turning into stripes.
        const facet =
          noise1(sx * (m.shape ? 0.045 : 0.085) + m.seed) * 0.5 +
          noise1(sx * (m.shape ? 0.15 : 0.27) + m.seed * 2) * 0.27 +
          noise2(x * 0.045 + m.seed, y * 0.075) * 0.23;
        const shade = facet > 0.52 ? (facet > 0.66 ? 0.05 : 0.3) : facet > 0.4 ? 0.6 : 0.85;
        const snowDepth = winter
          ? 200
          : season === 'summer'
            ? (m.base - t) * 0.22 - 5
            : (m.base - t) * 0.46 - 4;
        const snowy = d < snowDepth + (noise1(x * 0.4 + m.seed) - 0.5) * 7 + (facet > 0.52 ? 3 : -2);
        let c = (snowy ? snow : rock)[step(shade, x, y, 0.1)];
        // Valley mist gathers at the foot of the range.
        const mist = smooth(m.base - 26, m.base + 8, y);
        if (mist > bayer(x, y) * 1.15) c = mix(c, haze, 0.55);
        put(hills, x, y, c);
      }
    }
  }
  // Forested hills below the peaks, hazy with distance.
  const hillRamp = winter
    ? ramp(['#dfe8f0', '#b7c6d6', '#7f93a8', '#5c7088'], phase, 0.35, haze)
    : ramp(PINE, phase, 0.5, haze);
  for (let x = 0; x < W; x++) {
    const t = HORIZON - 17 + 9 * noise1(x * 0.021 + 4) + 3 * noise1(x * 0.09) - hash(x * 3.3) * 2.2;
    for (let y = Math.round(t); y < HORIZON + 8; y++) {
      const tex = noise2(x * 0.5, y * 0.7) * 0.5 + (y - t) * 0.03 + (noise1(x * 0.06 + 9) - 0.5) * 0.4;
      put(hills, x, y, hillRamp[step(clamp(0.25 + tex * 0.7), x, y, 0.2)]);
    }
  }
}

type TreeCtx = {buf: Buf; sway: Uint8Array; lx: number; winter: boolean; snow: Ramp};
const swayAt = (ctx: TreeCtx, x: number, y: number, v: number) => {
  x = Math.round(x);
  y = Math.round(y);
  if (x >= 0 && y >= 0 && x < W && y < H) ctx.sway[y * W + x] = clamp(v) * 255;
};

function pine(ctx: TreeCtx, cx: number, base: number, h: number, r: Ramp, trunk: Ramp, seed: number) {
  const trunkH = h * 0.17;
  const tw = h > 52 ? 1 : 0;
  for (let y = Math.round(base - trunkH); y <= base; y++)
    for (let dx = -1; dx <= tw; dx++) put(ctx.buf, cx + dx, y, trunk[dx * ctx.lx > 0 ? 1 : dx === 0 ? 2 : 3]);
  const tiers = Math.max(4, Math.round(h / 8));
  const apex = base - h;
  const stepY = (h - trunkH * 0.6) / tiers;
  const maxW = h * 0.3;
  for (let i = tiers - 1; i >= 0; i--) {
    const yT = apex + i * stepY * 0.93;
    const tierH = stepY * 1.95;
    const wB = maxW * ((i + 1) / tiers) ** 0.85 + 1.5;
    for (let yy = 0; yy <= tierH; yy++) {
      const fr = yy / tierH;
      const hw = 0.7 + wB * fr ** 0.8;
      const y = Math.round(yT + yy);
      for (let dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx++) {
        const tooth = hash(dx * 5.3 + i * 3.7 + seed);
        if (Math.abs(dx) > hw || fr > 0.7 + 0.3 * tooth) continue;
        const side = (dx / (hw + 0.01)) * ctx.lx;
        const speck = hash2(dx * 1.7 + seed, yy * 2.3 + i);
        let tone = side < -0.55 ? 3 : side < -0.1 ? 2 : 1;
        if (fr < 0.3 && i > 0) tone = Math.min(3, tone + 1);
        if (side > 0.15 && fr > 0.42 && speck > 0.3) tone = 0;
        if (speck > 0.9) tone = Math.min(3, tone + 1);
        let c = r[tone];
        if (ctx.winter && fr > 0.3 && fr < 0.5 + 0.32 * tooth && (speck > 0.08 || side > 0))
          c = ctx.snow[side > 0.1 ? 0 : side > -0.45 ? 1 : 2];
        put(ctx.buf, cx + dx, y, c);
        swayAt(ctx, cx + dx, y, ((base - y) / h) ** 1.3 * (0.5 + (0.5 * Math.abs(dx)) / maxW));
      }
    }
  }
}

function bareTree(ctx: TreeCtx, cx: number, base: number, h: number, r: Ramp, seed: number) {
  const branch = (x: number, y: number, a: number, len: number, depth: number) => {
    const x1 = x + Math.sin(a) * len,
      y1 = y - Math.cos(a) * len;
    line(ctx.buf, x, y, x1, y1, r[depth < 2 ? 2 : 3]);
    if (depth < 2) line(ctx.buf, x + 1, y, x1 + 1, y1, r[a * ctx.lx > 0 ? 1 : 3]);
    if (ctx.winter && depth > 0 && hash(seed + depth * 9 + x) > 0.35)
      put(ctx.buf, (x + x1) / 2, (y + y1) / 2 - 1, ctx.snow[0]);
    if (depth < 4 && len > 3)
      for (const s of [-1, 1])
        branch(
          x1,
          y1,
          a + s * (0.35 + hash(seed + depth * 5 + s + x1) * 0.4),
          len * (0.66 + hash(seed + x1 + s) * 0.14),
          depth + 1,
        );
  };
  branch(cx, base, (hash(seed) - 0.5) * 0.12, h * 0.42, 0);
}

function broadleaf(
  ctx: TreeCtx,
  cx: number,
  base: number,
  h: number,
  r: Ramp,
  trunk: Ramp,
  seed: number,
  light: readonly [number, number],
  blossom?: Ramp,
) {
  if (ctx.winter) return bareTree(ctx, cx, base, h, trunk, seed);
  const trunkH = h * 0.5;
  for (let y = Math.round(base - trunkH); y <= base; y++) {
    const lean = Math.round(Math.sin((base - y) * 0.09 + seed) * 1.2);
    const wide = base - y < 3 ? 2 : 1;
    for (let dx = -wide; dx <= 1; dx++)
      put(ctx.buf, cx + lean + dx, y, trunk[dx * ctx.lx > 0 ? 1 : dx === 0 ? 2 : 3]);
  }
  const cy = base - h * 0.66;
  const clumps: [number, number, number, number][] = [];
  const n = 7 + Math.floor(hash(seed + 1) * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(seed + i) * 0.9;
    const d = i < 2 ? 0 : 0.55 + hash(seed + i * 3) * 0.45;
    clumps.push([
      cx + Math.cos(a) * d * h * 0.3,
      cy + Math.sin(a) * d * h * 0.24,
      h * (0.15 + hash(seed + i * 5) * 0.09),
      i < 3 ? 1 : 0,
    ]);
  }
  // Lower and back clumps first, so the sunlit ones sit on top.
  clumps.sort((p, q) => q[3] - p[3] || q[1] - p[1]);
  for (const [px, py, pr, back] of clumps)
    for (let y = Math.floor(py - pr - 1); y <= py + pr + 1; y++)
      for (let x = Math.floor(px - pr - 1); x <= px + pr + 1; x++) {
        const nx = (x - px) / pr,
          ny = (y - py) / pr;
        const d = Math.hypot(nx, ny);
        if (d > 1 + (hash2(x * 3.1 + seed, y * 2.7) - 0.6) * 0.35) continue;
        const lam = nx * light[0] + ny * light[1];
        const shade = clamp(0.52 - lam * 0.55 + back * 0.2 + (hash2(x + seed, y) - 0.5) * 0.25);
        const tone = step(shade, x, y, 0.16);
        const c = blossom && hash2(x * 1.3 + seed, y * 1.9) > 0.45 ? blossom[Math.min(3, tone)] : r[tone];
        put(ctx.buf, x, y, c);
        swayAt(ctx, x, y, 0.35 + 0.65 * clamp((base - y) / h));
      }
}

function birch(
  ctx: TreeCtx,
  cx: number,
  base: number,
  h: number,
  bark: Ramp,
  leaf: Ramp | null,
  seed: number,
  light: readonly [number, number],
) {
  for (let y = Math.round(base - h); y <= base; y++) {
    const lean = Math.round(Math.sin((base - y) * 0.035 + seed) * 2);
    const thin = base - y > h * 0.7 ? 0 : 1;
    for (let dx = -1; dx <= thin; dx++) {
      const mark = hash2(Math.floor(y / 2) * 3.3 + seed, dx > 0 ? 1 : 0) > 0.8 && hash2(y + seed, 5) > 0.3;
      put(ctx.buf, cx + lean + dx, y, mark ? bark[3] : bark[dx * ctx.lx > 0 ? 0 : dx === 0 ? 1 : 2]);
    }
  }
  if (!leaf) {
    for (let i = 0; i < 7; i++) {
      const y = base - h * (0.45 + i * 0.075);
      const s = i % 2 ? 1 : -1;
      line(ctx.buf, cx, y, cx + s * (4 + hash(seed + i) * 6), y - 5 - hash(seed + i * 2) * 5, bark[3]);
    }
    return;
  }
  for (let i = 0; i < 26; i++) {
    const px = cx + (hash(seed + i) - 0.5) * h * 0.42,
      py = base - h * (0.5 + hash(seed + i * 3) * 0.55),
      pr = 2.2 + hash(seed + i * 7) * 2.6;
    for (let y = Math.floor(py - pr); y <= py + pr; y++)
      for (let x = Math.floor(px - pr); x <= px + pr; x++) {
        const nx = (x - px) / pr,
          ny = (y - py) / pr;
        if (nx * nx + ny * ny > 1 || hash2(x * 2.1 + seed, y * 1.7) < 0.3) continue;
        put(ctx.buf, x, y, leaf[step(clamp(0.5 - (nx * light[0] + ny * light[1]) * 0.6), x, y, 0.2)]);
        swayAt(ctx, x, y, 0.5 + 0.5 * clamp((base - y) / h));
      }
  }
}

/** Lets the swaying foliage move a little past its resting outline. */
function spreadSway(sway: Uint8Array) {
  const src = sway.slice();
  for (let y = 0; y < H; y++)
    for (let x = 2; x < W - 2; x++) {
      const i = y * W + x;
      if (!src[i]) sway[i] = Math.max(src[i - 1], src[i + 1], src[i - 2], src[i + 2]);
    }
}

function paintForest(s: Scenery, season: Season, phase: Phase) {
  const winter = season === 'winter';
  const ctx: TreeCtx = {
    buf: s.trees,
    sway: s.treeSway,
    lx: Math.sign(s.light[0]),
    winter,
    snow: ramp(SNOW, phase),
  };
  type Tree = {
    kind: 'pine' | 'leaf' | 'birch';
    x: number;
    base: number;
    h: number;
    haze: number;
    seed: number;
  };
  const list: Tree[] = [];
  // A far forest, small and pale with haze, stands on the hills behind the meadow. It is part of the far
  // picture, so it does not sway or slide.
  const back: TreeCtx = {...ctx, buf: s.hills, sway: new Uint8Array(W * H)};
  const backPine = ramp(PINE, phase, 0.62, s.haze),
    backTrunk = ramp(TRUNK, phase, 0.62, s.haze);
  for (let i = 0; i < 96; i++) {
    const x = i * 5.5 - 3 + hash(i + 301) * 4;
    pine(back, Math.round(x), HORIZON + 1, 13 + hash(i + 311) * 12, backPine, backTrunk, i * 2.3 + 40);
  }
  // The near forest is low where the opening view looks, so the mountain shows over it, and climbs to tall
  // trees at the sides: smaller trees read as farther off.
  const envelope = (x: number) => 0.55 + 0.8 * smooth(34, 190, Math.abs(x - (FOCUS + 14)));
  const gapX = stream(0).x;
  for (let i = 0; i < 72; i++) {
    const x = i * 7.4 - 4 + hash(i + 1) * 5;
    if (Math.abs(x - gapX) < 9) continue;
    list.push({
      kind: 'pine',
      x,
      base: HORIZON + 1 + hash(i + 50) * 2,
      h: (36 + hash(i + 9) * 18) * envelope(x),
      haze: 0.38,
      seed: i * 3.1,
    });
  }
  for (let i = 0; i < 36; i++) {
    const x = i * 15.2 - 2 + hash(i + 21) * 8;
    if (Math.abs(x - gapX) < 16) continue; // where the stream leaves the trees
    const leafy = hash(i + 33) > 0.52;
    const side = smooth(60, 230, Math.abs(x - (FOCUS + 14)));
    list.push({
      kind: leafy ? 'leaf' : 'pine',
      x,
      base: HORIZON + 5 + hash(i + 60) * 3 + side * 7,
      h: (leafy ? 40 + hash(i + 70) * 14 : 54 + hash(i + 80) * 26) * envelope(x),
      haze: 0.12 - side * 0.08,
      seed: i * 7.7 + 100,
    });
  }
  for (const [x, hh] of [
    [38, 96],
    [122, 70],
    [158, 52],
    [268, 50],
    [316, 66],
    [394, 88],
    [452, 100],
    [498, 92],
  ] as const)
    list.push({kind: 'birch', x, base: HORIZON + 8 + (hh > 80 ? 5 : 0), h: hh, haze: 0.04, seed: x});
  list.sort((a, b) => a.base - b.base);
  const leaves = LEAF[season];
  for (const t of list) {
    const pr = ramp(PINE, phase, t.haze, s.haze);
    const tr = ramp(TRUNK, phase, t.haze, s.haze);
    if (t.kind === 'pine') pine(ctx, Math.round(t.x), Math.round(t.base), t.h, pr, tr, t.seed);
    else if (t.kind === 'leaf') {
      const pick = Math.floor(hash(t.seed + 4) * leaves.length);
      const blossom = season === 'spring' && pick === 1;
      broadleaf(
        ctx,
        Math.round(t.x),
        Math.round(t.base),
        t.h,
        ramp(leaves[blossom ? 0 : pick], phase, t.haze, s.haze),
        tr,
        t.seed,
        s.light,
        blossom ? ramp(leaves[1], phase, t.haze, s.haze) : undefined,
      );
    } else {
      const leaf = winter
        ? null
        : ramp(season === 'autumn' ? LEAF.autumn[0] : LEAF[season][0], phase, t.haze, s.haze);
      birch(ctx, t.x, t.base, t.h, ramp(BIRCH, phase, t.haze, s.haze), leaf, t.seed, s.light);
    }
  }
  spreadSway(s.treeSway);
}

/** Centre line and half-width of the stream at meadow depth k (0 far .. 1 near). */
const stream = (k: number) => ({
  x: FOCUS + 26 - 96 * k ** 0.92 + 15 * Math.sin(k * 6.3),
  half: 2 + 19 * k ** 1.1,
});

function paintMeadow(s: Scenery, season: Season, phase: Phase, stops: [number, string][]) {
  const winter = season === 'winter';
  const g = ramp(GRASS[season], phase);
  const near = s.near;
  for (let x = 0; x < W; x++) {
    const edge = HORIZON + Math.round(2 * noise1(x * 0.07));
    for (let y = edge; y < H; y++) {
      const k = (y - HORIZON) / (H - HORIZON);
      // Broad patches, squashed with distance, break the meadow into lighter and darker ground.
      const patch =
        noise2(x * 0.03 + 7, y * (winter ? 0.05 : 0.11)) * 0.6 +
        noise2(x * 0.11, y * 0.3) * (winter ? 0.12 : 0.3);
      const shadeBand = 1 - smooth(0, 12, y - edge); // the forest's shadow on the grass
      // Tree shadows reach across the meadow, away from the light; a low sun throws them long.
      const reach = s.light[1] > -0.6 ? 62 : 22;
      const cast =
        noise1((x + (y - edge) * (s.light[1] > -0.6 ? 2.4 : 0.6) * Math.sign(s.light[0])) * 0.075 + 2) > 0.5
          ? (1 - smooth(reach * 0.3, reach, y - edge)) * 0.3
          : 0;
      const shade = clamp(
        (winter ? 0.02 : 0.2) + patch * (winter ? 0.55 : 0.62) + shadeBand * 0.45 + cast - k * 0.06,
      );
      // Distance haze fades in over the far third, in dithered steps.
      const far = Math.floor((1 - smooth(0, 0.42, k)) * 4 + bayer(x + 3, y + 1)) / 4;
      put(near, x, y, mix(g[step(shade, x, y, winter ? 0.1 : 0.2)], s.haze, far * 0.46));
    }
  }
  const sm = (k: number) => stream(k);
  const onWater = (x: number, y: number) => {
    const k = (y - HORIZON) / (H - HORIZON);
    if (k < 0.015) return false;
    const w = sm(k);
    return Math.abs(x - w.x) <= w.half;
  };
  // Grass blades: sparse and short far away, longer and denser up close.
  if (!winter)
    for (let i = 0; i < 6200; i++) {
      const k = hash(i + 0.5) ** 0.75;
      const x = Math.round(hash(i * 1.7 + 3) * W),
        y = Math.round(HORIZON + 3 + k * (H - HORIZON - 4));
      if (onWater(x, y)) continue;
      const len = 1 + Math.round(k * 3.4 * hash(i * 2.9));
      const c = g[hash(i * 3.3) > 0.5 ? 0 : 3];
      for (let j = 0; j < len; j++)
        put(
          near,
          x + (j > 1 ? Math.sign(hash(i) - 0.5) : 0),
          y - j,
          mix(c, s.haze, (1 - smooth(0, 0.42, k)) * 0.46),
        );
    }
  else {
    // Dry stalks poking through the snow, each with a short blue shadow.
    for (let i = 0; i < 210; i++) {
      const k = hash(i + 0.5) ** 0.8;
      const x = Math.round(hash(i * 1.7 + 3) * W),
        y = Math.round(HORIZON + 6 + k * (H - HORIZON - 8));
      if (onWater(x, y)) continue;
      const len = 2 + Math.round(k * 4);
      for (let j = 0; j < len; j++) put(near, x, y - j, grade(hex(j % 3 ? '#8b7355' : '#b79b6e'), phase));
      put(near, x + 1, y, g[2]);
      put(near, x + 2, y, g[2]);
    }
  }
  // Flowers in loose drifts (fallen leaves in autumn).
  const blooms = BLOOM[season];
  if (blooms.length)
    for (let cl = 0; cl < (season === 'autumn' ? 50 : 92); cl++) {
      const ck = 0.08 + hash(cl * 5.1) * 0.9;
      const ccx = hash(cl * 9.7) * W,
        ccy = HORIZON + ck * (H - HORIZON);
      const col = grade(hex(blooms[cl % blooms.length]), phase, 0);
      for (let i = 0; i < 5 + ck * 14; i++) {
        const x = Math.round(ccx + (hash(cl * 31 + i) - 0.5) * (18 + ck * 30)),
          y = Math.round(ccy + (hash(cl * 17 + i * 3) - 0.5) * (4 + ck * 12));
        if (y < HORIZON + 3 || onWater(x, y) || onWater(x + 1, y)) continue;
        put(near, x, y, col);
        if (ck > 0.45 && season !== 'autumn') {
          put(near, x + 1, y, col);
          put(near, x, y + 1, g[3]);
          if (ck > 0.7) {
            put(near, x, y - 1, col);
            put(near, x + 1, y - 1, col);
            put(near, x, y + 2, g[3]);
          }
        }
      }
    }
  // The stream, with darker banks. Its colours come from the sky it mirrors.
  const skyLow = skyAt(stops, 0.9),
    skyHigh = skyAt(stops, 0.35);
  const water: Ramp = winter
    ? ramp(['#f4fbfd', '#d3e7f0', '#aecbde', '#8aabc8'], phase)
    : [
        mix(skyLow, [255, 255, 255], 0.35),
        mix(skyLow, skyHigh, 0.45),
        mix(skyHigh, grade(hex('#2f6f9f'), phase), 0.55),
        mix(skyHigh, grade(hex('#1f4f78'), phase), 0.75),
      ];
  const bank = winter ? g[2] : grade(hex(season === 'autumn' ? '#6b5433' : '#3c6a3e'), phase);
  const idx: number[] = [],
    along: number[] = [],
    across: number[] = [];
  for (let y = HORIZON + 2; y < H; y++) {
    const k = (y - HORIZON) / (H - HORIZON);
    const w = sm(k);
    for (let x = Math.floor(w.x - w.half - 2); x <= w.x + w.half + 2; x++) {
      if (x < 0 || x >= W) continue;
      const u = (x - w.x) / w.half;
      if (Math.abs(u) > 1) {
        if (Math.abs(x - w.x) <= w.half + 1 + (k > 0.5 ? 1 : 0)) put(near, x, y, bank);
        continue;
      }
      // Deeper in the middle, a bright edge on the side that catches the sky.
      const shade = clamp(
        0.3 + (1 - Math.abs(u)) * 0.45 + noise2(x * 0.2, y * 0.6) * 0.25 - (u * s.light[0] > 0.6 ? 0.3 : 0),
      );
      put(near, x, y, water[step(shade, x, y, 0.2)]);
      idx.push(y * W + x);
      along.push(y + x * 0.35);
      across.push(u);
    }
  }
  s.water = {
    index: Int32Array.from(winter ? [] : idx),
    along: Float32Array.from(winter ? [] : along),
    across: Float32Array.from(winter ? [] : across),
    glint: phase === 'night' ? [196, 214, 240] : phase === 'dusk' ? [255, 232, 190] : [255, 255, 255],
    ripple: water[0],
  };
  // Rocks along the banks, mossy or snow-capped, and a fallen log.
  const rock = ramp(ROCK, phase);
  const cap = winter ? ramp(SNOW, phase) : ramp(['#9cc25c', '#6f9d48', '#4d7b40', '#355c3a'], phase);
  const boulder = (cx: number, cy: number, rx: number, ry: number, seed: number) => {
    for (let y = Math.floor(cy - ry); y <= cy; y++)
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const nx = (x - cx) / rx,
          ny = (y - cy) / ry;
        if (nx * nx + ny * ny > 1 + (hash2(x + seed, y) - 0.5) * 0.3) continue;
        const lam = nx * s.light[0] + ny * s.light[1] * 1.2;
        const top = ny < -0.55 + noise1(x * 0.9 + seed) * 0.3;
        put(near, x, y, (top ? cap : rock)[step(clamp(0.55 - lam * 0.55), x, y, 0.1)]);
      }
    for (let x = Math.floor(cx - rx); x <= cx + rx + 2; x++)
      tint(near, x - Math.sign(s.light[0]) * 2, cy + 1, [0, 0, 20], 0.28);
  };
  for (const [k, side, size] of [
    [0.2, 1, 0.8],
    [0.36, -1, 1],
    [0.52, 1, 1.25],
    [0.7, -1, 1.1],
    [0.86, 1, 1.6],
    [0.6, 1, 0.7],
  ] as const) {
    const w = sm(k);
    const y = HORIZON + k * (H - HORIZON);
    boulder(
      w.x + side * (w.half + 3 + size * 2),
      y,
      2.5 + size * (2 + k * 4),
      1.8 + size * (1.4 + k * 2.6),
      k * 91,
    );
  }
  boulder(FOCUS + 124, HORIZON + 58, 10, 6.5, 5);
  boulder(FOCUS + 136, HORIZON + 61, 5, 3.4, 8);
  boulder(52, HORIZON + 84, 12, 7.5, 3);
  // Fallen log on the left bank.
  const bark = ramp(TRUNK, phase);
  const lx0 = FOCUS - 118,
    ly0 = HORIZON + 36,
    llen = 32;
  for (let i = 0; i <= llen; i++)
    for (let j = -3; j <= 3; j++) {
      const x = lx0 + i,
        y = ly0 + j - Math.round(i * 0.12);
      const groove = hash2(Math.floor(i / 2) * 3.1, j * 1.3) > 0.78;
      const top = j === -3 && (winter || hash(i * 1.9) > 0.45);
      put(near, x, y, top ? cap[winter ? 0 : 1] : bark[groove ? 3 : j < -1 ? 0 : j < 2 ? 1 : 2]);
      if (j === 3) tint(near, x + 1, y + 1, [0, 0, 20], 0.3);
    }
  for (let j = -3; j <= 3; j++)
    for (let i = -1; i <= 1; i++) {
      if (Math.abs(j) === 3 && i !== 0) continue;
      put(
        near,
        lx0 + llen + 1 + i,
        ly0 + j - Math.round(llen * 0.12),
        grade(hex(Math.abs(j) < 2 && i === 0 ? '#c9a878' : '#e2c796'), phase),
      );
    }
  if (season === 'autumn')
    for (const [x, y] of [
      [lx0 + 14, ly0 + 7],
      [lx0 + 19, ly0 + 9],
      [FOCUS + 108, HORIZON + 66],
      [FOCUS - 8, HORIZON + 90],
      [404, HORIZON + 38],
    ] as const) {
      // Red-capped mushrooms.
      const red = grade(hex('#d8452f'), phase, 0),
        stem = grade(hex('#f3ead6'), phase);
      for (let dx = -1; dx <= 1; dx++) put(near, x + dx, y - 2, red);
      put(near, x, y - 3, red);
      put(near, x, y - 1, stem);
      put(near, x, y, stem);
    }
}

function paintFront(s: Scenery, season: Season, phase: Phase) {
  const winter = season === 'winter';
  const ctx: TreeCtx = {
    buf: s.front,
    sway: s.frontSway,
    lx: Math.sign(s.light[0]),
    winter,
    snow: ramp(SNOW, phase),
  };
  // Dark, close foliage: one step darker than the forest so the view gains depth.
  const dark = (h: readonly string[]) =>
    ramp([h[1], h[2], h[3], h[3]], phase, 0.18, phase === 'night' ? [4, 8, 22] : [20, 30, 44]);
  // Two big conifers stand close to the cabin, dark against the bright meadow. They are near enough to
  // slide across the view as you walk, which is what makes the rest read as far away.
  const needles = ramp(
    [PINE[1], PINE[2], PINE[3], '#12262a'],
    phase,
    0.1,
    phase === 'night' ? [4, 8, 22] : [16, 26, 40],
  );
  const barkNear = dark(TRUNK);
  // An old pine: a thick plated trunk, bare low down, with heavy boughs that droop and hang in curtains.
  const oldPine = (cx: number, girth: number, top: number, lowest: number, reach: number, seed: number) => {
    const bendAt = (y: number) => Math.round(Math.sin(y * 0.011 + seed) * 4);
    for (let y = top; y < H; y++) {
      const hw = 1.4 + girth * smooth(top - 30, H, y) ** 0.9;
      for (let dx = -Math.ceil(hw); dx <= Math.ceil(hw); dx++) {
        if (Math.abs(dx) > hw) continue;
        const side = (dx / hw) * ctx.lx;
        // Bark in long plates with dark furrows between them.
        const plate = Math.floor((dx + 60) / 3);
        const furrow =
          (dx + 60) % 3 === 0 && hash2(plate * 3.7 + seed, Math.floor((y + plate * 5) / 9)) > 0.25;
        const tone = furrow ? 3 : side > 0.45 ? 0 : side > -0.25 ? 1 : 2;
        put(s.front, cx + bendAt(y) + dx, y, barkNear[tone]);
        if (winter && side > 0.55 && hash2(dx, Math.floor(y / 3) + seed) > 0.55)
          put(s.front, cx + bendAt(y) + dx, y, ctx.snow[1]);
      }
    }
    // A few broken stubs on the bare trunk.
    for (let i = 0; i < 3; i++) {
      const y = lowest + 26 + i * 31 + hash(seed + i) * 12,
        sgn = i % 2 ? 1 : -1;
      const hw = 1.4 + girth * smooth(top - 30, H, y) ** 0.9;
      line(
        s.front,
        cx + bendAt(y) + sgn * hw,
        y,
        cx + bendAt(y) + sgn * (hw + 7 + hash(seed + i * 3) * 6),
        y - 4,
        barkNear[2],
      );
    }
    const levels = Math.round((lowest - top) / 10);
    for (let b = 0; b < levels * 2; b++) {
      const f = Math.floor(b / 2) / (levels - 1);
      const sgn = b % 2 ? 1 : -1;
      if (hash(seed + b * 9.1) < 0.14 && f > 0.15) continue; // a gap here and there
      const y0 = top + 4 + f * (lowest - top) + (hash(seed + b * 3.3) - 0.5) * 7;
      const len = (0.3 + 0.7 * f ** 0.6) * reach * (0.72 + hash(seed + b * 5.1) * 0.5);
      const x0 = cx + bendAt(y0);
      const sag = 8 + 16 * f;
      for (let i = -2; i <= len; i++) {
        const u = clamp(i / len);
        const x = x0 + sgn * i,
          y = y0 - 5 * Math.sin(u * 2.6) + sag * u * u;
        // The spray hangs from the spine: fullest past the middle, ragged along the bottom, lit on top.
        const drop =
          (3 + (5 + 7 * f) * Math.sin(Math.min(1, u * 1.2 + 0.12) * Math.PI) ** 0.6) *
          (0.75 + hash(i * 1.3 + b + seed) * 0.5);
        for (let j = -2; j <= drop; j++) {
          const v = j / drop;
          const speck = hash2(x * 1.7 + seed, (y + j) * 2.3 + b);
          if (j < 0 && speck < 0.45) continue;
          if (v > 0.6 && speck < (v - 0.6) * 2.2) continue;
          let tone = v < 0.12 ? (sgn * ctx.lx > 0 || speck > 0.5 ? 0 : 1) : v < 0.4 ? 1 : v < 0.75 ? 2 : 3;
          if (speck > 0.88) tone = Math.min(3, tone + 1);
          let c = needles[tone];
          if (winter && v < 0.3 + 0.2 * speck && speck > 0.1)
            c = ctx.snow[v < 0.1 ? 0 : sgn * ctx.lx > 0 ? 1 : 2];
          put(s.front, x, y + j, c);
          swayAt(ctx, x, y + j, (0.2 + 0.6 * u) * (0.6 + 0.4 * v));
        }
      }
    }
  };
  oldPine(FOCUS + 142, 9, 4, HORIZON - 44, 70, 2.6);
  // A second, younger one to the left, green to the ground.
  oldPine(86, 5, 58, H - 34, 56, 7.9);
  // Tall grass, seed heads and flowers along the sill.
  const blades = winter ? ramp(['#c9b184', '#a08a62', '#7a684e', '#544a3e'], phase) : dark(GRASS[season]);
  const blooms = BLOOM[season];
  if (winter)
    for (let x = 0; x < W; x++) {
      const top = H - 13 - 5 * noise1(x * 0.05 + 3) - 2 * noise1(x * 0.21);
      for (let y = Math.round(top); y < H; y++)
        put(s.front, x, y, ctx.snow[step(clamp((y - top) * 0.07 + noise1(x * 0.1) * 0.25), x, y, 0.12)]);
    }
  for (let i = 0; i < (winter ? 96 : 320); i++) {
    const x0 = hash(i * 2.3 + 1) * W;
    const len = (winter ? 8 : 9) + hash(i * 4.1) ** 1.6 * (winter ? 18 : 24);
    const lean = (hash(i * 7.7) - 0.5) * 9;
    const c = blades[Math.floor(hash(i * 5.9) * 3) + (hash(i) > 0.8 ? 1 : 0)];
    const y0 = H - 6 + hash(i * 3.3) * 5;
    for (let j = 0; j <= len; j++) {
      const f = j / len;
      const x = x0 + lean * f * f,
        y = y0 - j;
      put(s.front, x, y, c);
      if (f < 0.5 && len > 16) put(s.front, x + 1, y, c);
      swayAt(ctx, x, y, f * f);
      swayAt(ctx, x + 1, y, f * f);
    }
    const tipX = x0 + lean,
      tipY = y0 - len;
    if (!winter && blooms.length && hash(i * 9.1) > (season === 'autumn' ? 0.8 : 0.66)) {
      const col = grade(hex(blooms[i % blooms.length]), phase, 0);
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, -1],
        [0, 1],
      ] as const) {
        put(s.front, tipX + dx, tipY + dy, col);
        swayAt(ctx, tipX + dx, tipY + dy, 1);
      }
      put(s.front, tipX, tipY, grade(hex('#f2b23a'), phase, 0));
    } else if (hash(i * 6.3) > 0.72) {
      // A seed head.
      for (let j = 0; j < 4; j++) {
        put(s.front, tipX + (j % 2), tipY + j, blades[0]);
        swayAt(ctx, tipX + (j % 2), tipY + j, 1);
      }
    }
  }
  spreadSway(s.frontSway);
}

export function buildScenery(season: Season, phase: Phase): Scenery {
  const winter = season === 'winter';
  const stops = phase === 'day' && winter ? WINTER_DAY : SKY[phase];
  const haze = skyAt(stops, 0.93);
  const s: Scenery = {
    sky: newBuf(),
    hills: newBuf(),
    clouds: [],
    trees: newBuf(),
    treeSway: new Uint8Array(W * H),
    near: newBuf(),
    water: {
      index: new Int32Array(0),
      along: new Float32Array(0),
      across: new Float32Array(0),
      glint: [255, 255, 255],
      ripple: [255, 255, 255],
    },
    front: newBuf(),
    frontSway: new Uint8Array(W * H),
    haze,
    light: LIGHT[phase],
  };
  paintSky(s.sky, stops, phase, winter);
  paintMountains(s.hills, phase, season, haze, s.light);
  const cloudRamp: Ramp =
    phase === 'day'
      ? [
          hex('#ffffff'),
          hex(winter ? '#eef2f6' : '#f1f5fa'),
          hex(winter ? '#cfd9e4' : '#c6d6ea'),
          hex('#a9bdd6'),
        ]
      : phase === 'dusk'
        ? [hex('#ffe2a6'), hex('#f79f88'), hex('#b06c92'), hex('#7a5088')]
        : [hex('#5a6c98'), hex('#33426c'), hex('#222e52'), hex('#18203c')];
  // By day the sun lights clouds from above; at dusk it catches their undersides.
  const cloudLight: readonly [number, number] = phase === 'dusk' ? [-0.55, 0.83] : [s.light[0], s.light[1]];
  for (const [seed, width, x, y, speed] of [
    [1, 58, 60, 172, 0.9],
    [2, 36, 300, 118, 1.4],
    [3, 84, 430, 200, 0.6],
    [4, 28, 190, 66, 1.8],
    [5, 44, 560, 146, 1.1],
    [6, 66, 236, 216, 0.5],
    [7, 30, 110, 38, 1.2],
    [8, 50, 480, 88, 0.8],
  ] as const)
    s.clouds.push({...makeCloud(seed * 13.7, width, cloudRamp, cloudLight), x, y, speed});
  paintForest(s, season, phase);
  paintMeadow(s, season, phase, stops);
  paintFront(s, season, phase);
  return s;
}
