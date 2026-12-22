/**
 * Sky Castle scene for the dot-grid window (`?window=dots`): floating islands above a sea of cloud, a far
 * castle, waterfalls, and the animals of the high air. The Sky Castle window is round, so the picture is
 * composed for a circle in the middle of the canvas (see DotGridWindow).
 */
import type {Phase} from '../../room/RoomFurniture';
import {bird, swayCopy} from './actors';
import {cap, dot, drawAnimal, ell, type DrawOpts, type Part} from './creatures';
import {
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
import {at, ball, cloud, gradient, LIGHTS, orb, pick, rect, stars, type Stops, type Weather} from './kit';

const SEA = 228; // top of the cloud sea
const SKY: Record<Phase, Stops> = {
  day: [
    [0, '#2c6fd0'],
    [0.5, '#6fb4ee'],
    [0.85, '#bcdcf6'],
    [1, '#dcecfa'],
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

type Scenery = {
  far: Buf;
  mid: Buf;
  near: Buf;
  front: Buf;
  frontSway: Uint8Array;
  cloudRamp: Ramp;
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
  light: readonly [number, number];
  rock: Ramp;
  turf: Ramp;
  snowy: boolean;
};

/** A floating island: turf on top, rock tapering to a ragged point underneath. */
function island(buf: Buf, cx: number, top: number, half: number, depth: number, seed: number, k: Tools) {
  for (let x = Math.round(cx - half); x <= cx + half; x++) {
    const u = (x - cx) / half;
    const lip = top + 3 * u * u + noise1(x * 0.15 + seed) * 2;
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
        put(buf, x, y, pick(k.turf, 0.15 + d * 0.2 + (k.light[0] > 0 ? -u : u) * 0.15, x, y, 0.3));
        continue;
      }
      const strata = noise2(x * 0.12 + seed, y * 0.4) * 0.35;
      put(
        buf,
        x,
        y,
        pick(k.rock, 0.2 + (d / (depth + 6)) * 0.6 + (k.light[0] > 0 ? -u : u) * 0.2 + strata, x, y, 0.3),
      );
    }
    // Roots and trailing plants under the lip.
    if (hash(x * 3.7 + seed) > 0.86 && Math.abs(u) < 0.9)
      for (let j = 0; j < 4 + hash(x + seed) * 9; j++)
        put(buf, x + Math.round(Math.sin(j * 0.6 + x)), bottom + j, k.turf[3]);
  }
}

function tree(buf: Buf, x: number, base: number, h: number, crown: Ramp, k: Tools, seed: number) {
  const trunk = ramp(['#a88464', '#7c5c48', '#583e38', '#38282c'], k.phase);
  for (let j = 0; j < h; j++) {
    put(buf, x, base - j, trunk[1]);
    put(buf, x + 1, base - j, trunk[2]);
    if (j < h * 0.3) put(buf, x - 1, base - j, trunk[0]);
  }
  if (k.season === 'winter') {
    for (let b = 0; b < 7; b++) {
      const a = -1.57 + (b - 3) * 0.42,
        len = h * (0.35 + hash(seed + b) * 0.3),
        y0 = base - h * (0.55 + (b % 3) * 0.14);
      line(buf, x, y0, x + Math.cos(a) * len, y0 + Math.sin(a) * len, trunk[2]);
      ball(buf, x + Math.cos(a) * len, y0 + Math.sin(a) * len - 1, 2.4, 1.4, crown, k.light);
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

/**
 * The far castle: one great citadel of pearl needles rising out of mist, uneven in height, with a thin halo
 * behind the tallest. Deliberately plain: a few large shapes, slit windows and one tall gate.
 */
function castle(buf: Buf, cx: number, base: number, k: Tools, haze: RGB, lit: boolean) {
  // After dark the stone keeps a light of its own.
  const pearl = ramp(['#ffffff', '#eef0ff', '#ccd4f8', '#a4b0e8'], k.phase, 0.25, haze).map(c =>
    k.phase === 'night' ? mix(c, hex('#cfdcff'), 0.3) : c,
  ) as unknown as Ramp;
  const mist = ramp(['#ffffff', '#f0f4ff', '#d8e0f8', '#b8c4ec'], k.phase, 0.35, haze);
  const halo = grade(hex('#fff4c4'), k.phase, 0);
  const glow: RGB = lit ? [255, 232, 160] : pearl[3];
  const sunLeft = k.light[0] > 0; // light travelling right means the left faces are lit
  const TALL = 124,
    mainX = cx - 4;
  // The halo first, so the spires stand in front of it: a fine ring and a fainter dotted one outside.
  const hy = base - TALL + 34;
  for (let y = -44; y <= 44; y++)
    for (let x = -44; x <= 44; x++) {
      const d = Math.hypot(x, y);
      if (Math.abs(d - 36) < 0.75) tint(buf, mainX + x, hy + y, halo, 0.85);
      else if (Math.abs(d - 42) < 0.6 && (x + y) & 1) tint(buf, mainX + x, hy + y, halo, 0.5);
    }
  /** A needle that swells smoothly from its point to its foot, fading into mist at the bottom. */
  const needle = (dx: number, foot: number, h: number) => {
    const mx = cx + dx,
      top = base - h;
    for (let y = top; y <= base; y++) {
      const f = (y - top) / h,
        hw = foot * (0.1 + 0.9 * f ** 1.3);
      for (let x = Math.round(mx - hw); x <= mx + hw; x++) {
        const u = (x - mx) / (hw + 0.5),
          v = sunLeft ? u : -u;
        put(buf, x, y, pearl[(v < -0.3 ? 0 : v < 0.4 ? 1 : 2) + (f > 0.55 && v >= 0.4 ? 1 : 0)]);
        tint(buf, x, y, haze, smooth(0.7, 1, f) * 0.6);
      }
    }
    // Slit windows in two columns, only where the needle is wide enough.
    for (let y = top + Math.round(h * 0.35); y < base - 12; y += 11)
      for (const u of [-0.4, 0.3]) {
        const hw = foot * (0.1 + 0.9 * ((y - top) / h) ** 1.3);
        if (hw >= 4) rect(buf, Math.round(mx + u * hw), y, Math.round(mx + u * hw), y + 4, glow);
      }
    line(buf, mx, top, mx, top - 5, halo);
  };
  for (const [dx, foot, h] of [
    [-46, 5, 30],
    [42, 6, 40],
    [-34, 8, 52],
    [31, 9, 64],
    [-20, 11, 80],
    [16, 12, 100],
    [-4, 18, TALL],
  ])
    needle(dx, foot, h);
  // One tall pointed gate in the great spire.
  for (let j = 0; j < 24; j++) {
    const half = Math.min(4, Math.floor(j / 2));
    rect(buf, mainX - half, base - 26 + j, mainX + half, base - 2, glow);
  }
  // Mist pooled round the foot.
  for (let i = 0; i < 9; i++)
    ball(
      buf,
      cx - 52 + i * 13 + hash(i * 3.3) * 6,
      base - 1 + hash(i * 1.7) * 3,
      9 + hash(i * 5.1) * 6,
      5,
      mist,
      k.light,
      base,
    );
}

function build(season: Season, phase: Phase, weather: Weather): Scenery {
  const far = newBuf(),
    mid = newBuf(),
    near = newBuf(),
    front = newBuf(),
    frontSway = new Uint8Array(W * H);
  const light = LIGHTS[phase],
    grey = weather !== 'clear',
    snowy = season === 'winter' || weather === 'snow';
  const haze = at(SKY[phase], 0.8);
  const k: Tools = {
    phase,
    season,
    light,
    snowy,
    rock: ramp(['#d8c8b8', '#a8988c', '#786c6c', '#504854'], phase),
    turf: ramp(snowy ? TURF.winter : TURF[season], phase),
  };
  gradient(far, SKY[phase], 30, 250);
  if (grey)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) tint(far, x, y, grade(hex('#8690a0'), phase), 0.6);
  else
    orb(
      far,
      phase === 'dusk' ? 78 : phase === 'day' ? 70 : 168,
      phase === 'dusk' ? 196 : phase === 'day' ? 96 : 92,
      phase === 'dusk' ? 13 : phase === 'day' ? 8 : 9,
      phase === 'dusk' ? 70 : 34,
      hex(phase === 'night' ? '#f4f6ea' : phase === 'dusk' ? '#fff0b0' : '#fffbe6'),
      hex(phase === 'night' ? '#9db4dc' : phase === 'dusk' ? '#ffc070' : '#fff6d0'),
      phase === 'night' ? 0.5 : 0.8,
    );
  // The far castle on its own island, softened by distance.
  const farK: Tools = {
    ...k,
    rock: ramp(['#d8c8b8', '#a8988c', '#786c6c', '#504854'], phase, 0.5, haze),
    turf: ramp(snowy ? TURF.winter : TURF[season], phase, 0.45, haze),
  };
  island(far, 140, 186, 58, 40, 7, farK);
  castle(far, 140, 186, k, haze, phase !== 'day');
  island(far, 64, 150, 13, 12, 21, farK);

  // Middle distance: two islands, the larger with a waterfall.
  const crowns = CROWN[snowy ? 'winter' : season].map(c => ramp(c, phase));
  island(mid, 52, 168, 44, 46, 3, k);
  tree(mid, 30, 168, 26, crowns[0], k, 1);
  tree(mid, 52, 167, 34, crowns[1], k, 2);
  tree(mid, 72, 169, 22, crowns[0], k, 3);
  island(mid, 204, 112, 24, 26, 11, k);
  tree(mid, 200, 112, 24, crowns[0], k, 4);
  tree(mid, 214, 113, 16, crowns[1], k, 5);
  // A little shrine on the big island.
  const stone = ramp(['#f4f0ff', '#d8d4ec', '#b0acd0', '#8884b0'], phase);
  rect(mid, 84, 160, 85, 168, stone[1]);
  rect(mid, 90, 160, 91, 168, stone[2]);
  rect(mid, 82, 157, 93, 159, stone[0]);
  for (let j = 0; j < 4; j++) rect(mid, 84 + j, 153 + j, 91 - j, 153 + j, grade(hex('#648cd4'), phase));

  // Near: the cloud sea, and the grassy ledge.
  const cloudRamp = grey
    ? ramp(['#c8d0d8', '#a4aebc', '#808c9c', '#606c80'], phase)
    : ramp(['#ffffff', '#e8f0fa', '#c4d6ee', '#9cb8e0'], phase);
  for (let i = 0; i < 26; i++) {
    const x = hash(i * 3.7) * (W + 40) - 20,
      y = SEA + 10 + hash(i * 5.1) * 60,
      r = 16 + hash(i * 7.3) * 18;
    ball(near, x, y, r * 1.5, r, cloudRamp, light);
  }
  for (let y = SEA + 40; y < H; y++)
    for (let x = 0; x < W; x++) if (!near[(y * W + x) * 4 + 3]) put(near, x, y, cloudRamp[2]);
  island(near, 196, 222, 104, 30, 17, k);
  tree(near, 208, 222, 28, crowns[1], k, 8);
  const blooms =
    season === 'spring'
      ? ['#ff9ec4', '#ffffff', '#b48cf0']
      : season === 'summer'
        ? ['#ffe066', '#ff8a2e', '#7fa8f5']
        : [];
  if (!snowy)
    for (let i = 0; i < 34; i++) {
      const x = 100 + hash(i * 3.1) * 140,
        y = 222 + 3 * ((x - 196) / 104) ** 2 + hash(i * 1.3) * 2;
      put(near, x, y - 1, k.turf[i % 2]);
      put(
        near,
        x,
        y - 2,
        blooms.length && i % 2 ? grade(hex(blooms[i % blooms.length]), phase, 0) : k.turf[0],
      );
    }

  // Front: vines hanging into the top of the round window.
  const vine = ramp(VINE[snowy ? 'winter' : season], phase),
    stem = grade(hex('#5c4838'), phase);
  for (let i = 0; i < 15; i++) {
    const side = i % 2 ? 1 : -1;
    const x0 = 124 + side * (22 + hash(i * 3.3) * 70),
      len = 26 + hash(i * 5.7) * 44 - Math.abs(x0 - 124) * 0.2;
    for (let j = 0; j < len; j++) {
      const x = Math.round(x0 + Math.sin(j * 0.16 + i) * 2.5),
        y = 38 + j;
      put(front, x, y, stem);
      frontSway[y * W + x] = Math.min(255, j * 5);
      if (j % 3 === i % 3 && j > 5) {
        const s = hash(i * 9 + j) > 0.5 ? 1 : -1;
        if (season === 'winter' && !blooms.length && hash(i + j) > 0.5) continue;
        ball(front, x + s * 2, y + 1, 2.3, 1.6, vine, light);
        for (let yy = y - 2; yy <= y + 4; yy++)
          for (let xx = x - 3; xx <= x + 5; xx++)
            if (xx >= 0 && xx < W && front[(yy * W + xx) * 4 + 3])
              frontSway[yy * W + xx] = Math.min(255, j * 5);
      }
    }
    // Spring wisteria hangs in tapering clusters from the vine tips.
    if (season === 'spring' && !snowy)
      for (let j = 0; j < 9; j++) {
        const y = 38 + len + j,
          w = 2.4 * (1 - j / 10);
        ball(front, x0 + Math.sin(len * 0.16 + i) * 2.5, y, w + 0.6, 1.6, vine, light);
        for (let xx = Math.round(x0 - 4); xx <= x0 + 4; xx++)
          if (xx >= 0 && xx < W) frontSway[Math.round(y) * W + xx] = 255;
      }
  }
  return {
    far,
    mid,
    near,
    front,
    frontSway,
    cloudRamp,
    farCloud: cloudRamp.map(c => mix(c, haze, 0.35)) as unknown as Ramp,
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

const spirit = newBuf();

const KOI_LOOP = 58,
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
 * Sky spirit: a long, see-through fish of light that swims through the air between the islands. The body is
 * a chain of segments, each following the head along the same wavy path a moment later, with trailing fins
 * and whiskers. It is drawn on a scratch layer and blended in thinly, with lights running down its spine.
 */
function paintKoi(out: Buf, s: Scenery, t: number, light: readonly [number, number], phase: Phase) {
  const LOOP = KOI_LOOP,
    SPEED = KOI_SPEED,
    N = 15;
  const n = Math.floor(t / LOOP);
  const dir = hash(n * 2.7) < 0.5 ? 1 : -1,
    start = koiStart(n);
  if (start < 0) return;
  {
    const id = 1,
      size = 1,
      behind = 0;
    const time = (t % LOOP) - start - behind;
    if (time < 0 || time * SPEED > W + 190) return;
    const base = 132 + hash(n * 9.3) * 44 + (id - 1) * 16;
    const P = (at: number): [number, number] => [
      dir > 0 ? -60 + at * SPEED : W + 60 - at * SPEED,
      base + 15 * Math.sin(at * 0.55 + n + id) + 6 * Math.sin(at * 1.3 + id),
    ];
    const head = P(time),
      lag = (4 * size) / SPEED;
    // Points along the spine in the fish's own space (x right, y up), relative to the head.
    const pts: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const p = P(time - i * lag);
      pts.push([(p[0] - head[0]) / size, -(p[1] - head[1]) / size]);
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
    const wave = Math.sin(t * 2.2 + id);
    const parts: Part[] = [
      // Tail: two long veils.
      cap(pts[N], add(pts[N], back, 11, up, 4.5 + 2.5 * wave), 1.3, 0.4, 2),
      cap(pts[N], add(pts[N], back, 12, up, -4 + 2.5 * Math.sin(t * 2.2 + id + 1.2)), 1.3, 0.4, 2),
      cap(pts[N], add(pts[N], back, 7, up, 0.5 * wave), 1.2, 0.5, 2),
      // Pectoral fins.
      cap(pts[3], add(pts[3], back, 6, up, -6 - 1.5 * wave), 1.5, 0.5, 2, 1),
      cap(pts[8], add(pts[8], back, 4, up, -4 - wave), 1.1, 0.4, 2, 1),
    ];
    for (let i = 4; i < 10; i++)
      parts.push(cap(add(pts[i], up, r(i) * 0.7), add(pts[i + 1], up, r(i + 1) + 2), 0.9, 0.4, 2));
    for (let i = N - 1; i >= 0; i--)
      parts.push(cap(pts[i + 1], pts[i], r(i + 1), r(i), hash(i * 3.7 + id * 5 + n) > 0.55 ? 1 : 0));
    parts.push(
      cap(pts[0], add(pts[0], fwd, 2.6), 3.4, 2.6, 0),
      cap(add(pts[0], fwd, 4.6, up, -1), add(pts[0], fwd, 1, up, -6 - wave), 0.45, 0.3, 2),
      cap(add(pts[0], fwd, 4.6, up, 0.5), add(pts[0], fwd, 0.5, up, 5 + wave), 0.45, 0.3, 2),
      cap(add(pts[0], fwd, 2, up, 1.3), add(pts[0], fwd, 2, up, 1.3), 0.6, 0.6, 3, 0, 3),
    );
    const o: DrawOpts = {
      x: Math.round(head[0]),
      baseline: Math.round(head[1]),
      scale: size,
      flip: false,
      light,
      mats: s.koi,
      // By day a deeper edge keeps it readable against the bright sky and the pale castle.
      outline: phase === 'day' ? [44, 112, 176] : [150, 236, 232],
    };
    spirit.fill(0);
    drawAnimal(spirit, parts, o);
    const alpha = phase === 'day' ? 0.8 : 0.68;
    for (let i = 0; i < W * H; i++) {
      if (!spirit[i * 4 + 3]) continue;
      const c: RGB = [spirit[i * 4], spirit[i * 4 + 1], spirit[i * 4 + 2]];
      if (out[i * 4 + 3]) tint(out, i % W, Math.floor(i / W), c, alpha);
      else {
        out.set(c, i * 4);
        out[i * 4 + 3] = 255 * alpha;
      }
    }
    // Lights travel from head to tail along the spine.
    for (let i = 1; i < N; i++) {
      const pulse = Math.sin(t * 3 - i * 0.9);
      if (pulse > 0.2) put(out, head[0] + pts[i][0], head[1] - pts[i][1], [255, 255, 255]);
    }
  }
}

const FIRE: Ramp[] = [
  ['#fff6c8', '#ffd060', '#ff9838', '#e85c30'],
  ['#ffe890', '#ffa840', '#f06830', '#c03c38'],
  ['#fff0b0', '#ffb858', '#f07848', '#d04870'],
  ['#ffffff', '#ffffff', '#3c2030', '#3c2030'],
].map(c => c.map(hex) as unknown as Ramp);

/** Phoenix: a firebird that crosses the upper sky now and then, trailing long plumes and embers. */
function paintPhoenix(out: Buf, t: number, light: readonly [number, number], phase: Phase) {
  const LOOP = 71,
    n = Math.floor(t / LOOP),
    start = 3 + hash(n * 3.7 + 1) * 41,
    u = ((t % LOOP) - start) / 24;
  if (hash(n * 6.7 + 9) > 0.8 || u < 0 || u > 1) return;
  // It mostly stays away while the sky spirit is out, so the two are rarely seen together.
  const t0 = n * LOOP + start;
  if ((koiOut(t0 + 2) || koiOut(t0 + 12) || koiOut(t0 + 22)) && hash(n * 9.9 + 2) > 0.12) return;
  const dir = hash(n * 1.9 + 5) < 0.5 ? 1 : -1,
    high = 96 + hash(n * 8.3) * 34;
  const P = (v: number): [number, number] => [
    dir > 0 ? -50 + v * (W + 100) : W + 50 - v * (W + 100),
    high + 12 * Math.sin(v * 6 + n),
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
        if (d < 12) tint(out, x + xx, y + yy, [255, 190, 110], 0.32 * (1 - d / 12));
      }
  // Embers shed along the path it has just flown.
  for (let i = 1; i <= 12; i++) {
    const [ex, ey] = P(u - i * 0.012);
    if (hash(i * 3.3 + Math.floor(t * 3)) > 0.35)
      tint(
        out,
        ex + (hash(i * 7.1) - 0.5) * 6,
        ey + i * 0.5 + (hash(i * 2.9) - 0.5) * 6,
        [255, 206, 120],
        1 - i / 13,
      );
  }
  drawAnimal(out, parts, {
    x: Math.round(x),
    baseline: Math.round(y),
    scale: 1.2,
    flip: dir < 0,
    light,
    mats: FIRE,
    outline: [176, 64, 48],
  });
}

/**
 * Moon heron: flies down to the near ledge, stands a while turning its head and stooping, then flies on.
 * `u` runs 0..1 over the whole visit.
 */
function paintHeron(out: Buf, s: Scenery, t: number, light: readonly [number, number]) {
  const LOOP = 96,
    n = Math.floor(t / LOOP),
    tt = (t % LOOP) - 2 - hash(n * 2.3 + 6) * 38;
  if (hash(n * 4.9 + 7) > 0.65 || tt < 0 || tt > 54) return;
  // Each visit it picks a side to come from and a spot on the ledge.
  const fromLeft = hash(n * 7.9 + 1) < 0.5,
    spot = 128 + Math.round(hash(n * 5.3 + 8) * 44);
  const o: DrawOpts = {
    x: spot,
    baseline: 222,
    scale: 1,
    flip: !fromLeft,
    light,
    mats: s.heron,
    outline: s.outline,
  };
  if (tt >= 8 && tt <= 46) {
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
  const arriving = tt < 8,
    v = arriving ? smooth(0, 8, tt) : smooth(46, 54, tt);
  const side = fromLeft ? -1 : 1,
    edge = fromLeft ? -30 : W + 30;
  o.x = Math.round(arriving ? edge + v * (spot - edge) : spot - side * v * 200);
  o.baseline = Math.round(arriving ? 150 + v * 60 : 210 - v * 90);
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
    const x = Math.round(124 + 74 * Math.sin(t * 0.11 + i * 1.7) + 9 * Math.sin(t * 0.7 + i)),
      y = Math.round(128 + 52 * Math.sin(t * 0.14 + i * 2.3) + 5 * Math.sin(t * 0.9 + i * 3));
    const open = Math.abs(Math.sin(t * 4 + i * 1.3));
    const span = 2 + Math.round(open * 3);
    for (let yy = -4; yy <= 4; yy++)
      for (let xx = -5; xx <= 5; xx++) {
        const d = Math.hypot(xx * 0.8, yy);
        const px = x + xx,
          py = y + yy;
        if (d >= 4 || px < 0 || py < 0 || px >= W || py >= H) continue;
        // On empty front pixels the halo is see-through; over vines it tints them.
        const i = (py * W + px) * 4;
        if (out[i + 3]) tint(out, px, py, wing, 0.3 * (1 - d / 4));
        else {
          out[i] = wing[0];
          out[i + 1] = wing[1];
          out[i + 2] = wing[2];
          out[i + 3] = 90 * (1 - d / 4);
        }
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

/** Paints one frame into the four layer buffers. */
export function paintSkyCastle(buffers: Buf[], t: number, season: Season, phase: Phase, weather: Weather) {
  const key = season + phase + weather;
  if (cache?.key !== key) cache = {key, s: build(season, phase, weather)};
  const s = cache.s;
  const [far, mid, near, front] = buffers;
  const light = LIGHTS[phase],
    clear = weather === 'clear';

  far.set(s.far);
  if (phase === 'night' && clear) {
    stars(far, t, 170, 215);
    if (season === 'winter')
      // Aurora: slow green and violet curtains.
      for (let x = 0; x < W; x++) {
        const y0 = 70 + 16 * Math.sin(x * 0.03 + t * 0.12) + 8 * Math.sin(x * 0.09 - t * 0.2),
          len = 26 + 16 * noise1(x * 0.07 + t * 0.3);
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
  // A whale of the upper air, far off and rarely.
  const wn = Math.floor(t / 110),
    wu = ((t % 110) - 10) / 70;
  if (clear && hash(wn * 7.3 + 2) < 0.45 && wu > 0 && wu < 1) {
    const dir = hash(wn * 3.1) < 0.5 ? 1 : -1;
    const o: DrawOpts = {
      x: Math.round(dir > 0 ? -40 + wu * (W + 80) : W + 40 - wu * (W + 80)),
      baseline: Math.round(118 + 10 * Math.sin(wu * 5)),
      scale: 0.9,
      flip: dir < 0,
      light,
      mats: s.whale,
      outline: s.whale[0][2],
    };
    drawAnimal(far, whaleParts(t), o);
  }
  for (let i = 0; i < 5; i++) {
    const w = 26 + hash(i * 3.3) * 30,
      x = ((hash(i * 7.1) * (W + 120) + t * (0.35 + hash(i) * 0.4)) % (W + 120)) - 60;
    cloud(far, x, 96 + hash(i * 5.7) * 110, w, s.farCloud, light, i * 13);
  }
  if (clear) paintPhoenix(far, t, light, phase);
  // Cranes in a loose line, high up.
  if (phase !== 'night') {
    const loop = 47,
      u = (t % loop) / loop;
    if (hash(Math.floor(t / loop) * 2.3 + 4) < 0.7)
      for (let q = 0; q < 6; q++)
        bird(
          far,
          -30 + u * (W + 90) - q * 9,
          84 + q * 4 + 6 * Math.sin(u * 7),
          4,
          t * 3.2 + q * 0.7,
          grade(hex('#ffffff'), phase, 0),
        );
  }
  // The castle's own falls, and the star on its spire.
  for (const fx of [96, 176])
    for (let y = 192; y < 240; y++)
      if (hash(fx + Math.floor(y * 0.5 - t * 6) * 1.7) > 0.35)
        tint(far, fx + (y & 1), y, [255, 255, 255], 0.55);
  if (phase !== 'day')
    orb(
      far,
      136,
      56,
      1,
      3 + Math.round(2 * Math.abs(Math.sin(t * 1.3))),
      [255, 252, 220],
      [255, 240, 170],
      0.7,
    );
  // Lightning inside the storm now and then.
  if (weather === 'rain' && hash(Math.floor(t * 6) * 1.7) > 0.985)
    for (let y = 0; y < SEA; y++)
      for (let x = (y & 1) * 2; x < W; x += 2) tint(far, x, y, [240, 244, 255], 0.5);

  mid.set(s.mid);
  // Waterfall off the big island, breaking into mist before it reaches the clouds.
  for (let y = 172; y < 262; y++) {
    const spread = 2.5 + (y - 172) * 0.05;
    for (let x = Math.round(92 - spread); x <= 92 + spread; x++) {
      const v = hash(x * 5.3 + Math.floor(y * 0.5 - t * 9) * 1.3);
      const fade = smooth(262, 215, y);
      if (v < fade) put(mid, x, y, s.fall[v > 0.6 * fade ? 2 : v > 0.25 * fade ? 1 : 0]);
    }
  }
  paintKoi(mid, s, t, light, phase);
  for (let i = 0; i < 3; i++) {
    const x = ((hash(i * 9.1 + 4) * (W + 140) + t * (0.9 + i * 0.3)) % (W + 140)) - 70;
    cloud(mid, x, 150 + i * 34, 44 + i * 10, s.cloudRamp, light, 50 + i * 9);
  }
  // Doves between the islands.
  if (phase !== 'night')
    for (let q = 0; q < 4; q++) {
      const loop = 23 + q * 5,
        u = ((t + q * 6) % loop) / loop;
      if (hash(Math.floor((t + q * 6) / loop) * 3.9 + q) > 0.6) continue;
      const dir = q % 2 ? 1 : -1;
      bird(
        mid,
        dir > 0 ? -20 + u * (W + 40) : W + 20 - u * (W + 40),
        120 + q * 22 + 14 * Math.sin(u * 8 + q),
        5,
        t * 5 + q,
        grade(hex('#fafafa'), phase, 0),
      );
    }

  near.set(s.near);
  paintHeron(near, s, t, light);
  // Cloud tops rolling slowly past, in front of the ledge.
  for (let i = 0; i < 9; i++) {
    const x = ((hash(i * 4.3 + 1) * (W + 100) + t * (1.2 + hash(i) * 1.4)) % (W + 100)) - 50;
    const r = 13 + hash(i * 2.7) * 12;
    ball(near, x, SEA + 22 + hash(i * 6.1) * 16 + 2 * Math.sin(t * 0.4 + i), r * 1.6, r, s.cloudRamp, light);
  }

  swayCopy(front, s.front, s.frontSway, t, 2.6);
  // Butterflies by day, drifting motes of light after dark, and the weather itself.
  if (clear && phase === 'day' && (season === 'spring' || season === 'summer'))
    for (let i = 0; i < 5; i++) {
      const x = 150 + 40 * Math.sin(t * 0.21 + i * 2.1) + 10 * Math.sin(t * 0.9 + i),
        y = 208 + 10 * Math.sin(t * 0.33 + i * 1.3) + 4 * Math.sin(t * 1.3 + i);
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
  if (clear && phase !== 'day') paintMoths(front, t);
  if (clear && phase !== 'day')
    for (let i = 0; i < 8; i++) {
      const glow = Math.sin(t * (0.6 + hash(i)) + i * 2);
      if (glow > 0.1)
        tint(
          front,
          hash(i * 3.3) * W + 8 * Math.sin(t * 0.2 + i),
          120 + hash(i * 5.1) * 120 - ((t * 2 + i * 9) % 30),
          [255, 240, 180],
          glow,
          true,
        );
    }
  if (weather === 'rain')
    for (let i = 0; i < 90; i++) {
      const x = (hash(i * 1.3) * W + t * 30) % W,
        y = (hash(i * 7.7) * H + t * (150 + hash(i) * 60)) % H;
      for (let j = 0; j < 5; j++) tint(front, x + j * 0.3, y + j, [214, 230, 244], 0.6, true);
    }
  if (weather === 'snow' || (season === 'winter' && clear))
    for (let i = 0; i < (weather === 'snow' ? 110 : 40); i++) {
      const y = (hash(i * 7.7) * H + t * (9 + hash(i) * 9)) % H,
        x = (hash(i * 1.3) * W + 7 * Math.sin(t * 0.5 + i)) % W;
      put(i % 3 ? near : front, x, y, [255, 255, 255]);
    }
}
