import type {Phase} from '../room/RoomFurniture';

/**
 * Prototype scene for the Woodland dot-grid window (`?window=dots`, see docs/woodland-dot-window.md).
 * A small pixel picture painted in code every tick: three RGBA layers (far, trees, near) that the window shader
 * shows as a grid of round dots. All motion is scripted from the clock, so a given `t` always paints the same frame.
 */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** Window opening in dots, plus overscan the parallax may reveal. Canvas rows run top to bottom. */
export const DOT_GRID = {cols: 120, rows: 165, marginX: 16, marginY: 12} as const;
export const DOT_W = DOT_GRID.cols + 2 * DOT_GRID.marginX; // 152
export const DOT_H = DOT_GRID.rows + 2 * DOT_GRID.marginY; // 189
/** Back to front, with parallax weights (1 uses the whole overscan). */
export const DOT_LAYERS = [
  {key: 'far', parallax: 1},
  {key: 'trees', parallax: 0.6},
  {key: 'near', parallax: 0.25},
] as const;

type RGB = readonly [number, number, number];
const hex = (h: string): RGB => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const mix = (a: RGB, b: RGB, k: number): RGB => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];
/** Ground colours are picked for daylight; dusk warms and dims them, night turns them blue and dark. */
function tone(c: RGB, phase: Phase): RGB {
  if (phase === 'dusk') return [c[0] * 0.82 + 26, c[1] * 0.66 + 8, c[2] * 0.7 + 6];
  if (phase === 'night') return [c[0] * 0.28 + 8, c[1] * 0.33 + 14, c[2] * 0.45 + 32];
  return c;
}

const HORIZON = 128; // far edge of the meadow
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x: number, y: number) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const TAU = Math.PI * 2;

const SKY: Record<Phase, [string, string, string]> = {
  day: ['#7fa9c8', '#b9d0d6', '#ebe4c6'],
  dusk: ['#46507c', '#b9768a', '#eea464'],
  night: ['#0b1526', '#172840', '#2d4058'],
};
const GROUND: Record<
  Season,
  {pine: string; pineLit: string; leaf: string[]; grass: string; grassAlt: string; bloom: string[]}
> = {
  spring: {
    pine: '#2f4b3a',
    pineLit: '#41644b',
    leaf: ['#8dbf6a', '#f2b8c6'],
    grass: '#86b85a',
    grassAlt: '#74a64e',
    bloom: ['#f6e27a', '#f4b9c8', '#ffffff'],
  },
  summer: {
    pine: '#2a4535',
    pineLit: '#3a5d45',
    leaf: ['#4f8a45', '#3f7a3c'],
    grass: '#6f9e45',
    grassAlt: '#5f8d3c',
    bloom: ['#f4d35e', '#e8795a'],
  },
  autumn: {
    pine: '#2f4536',
    pineLit: '#425e46',
    leaf: ['#d9822b', '#c4522c', '#e8b23a'],
    grass: '#c2a04c',
    grassAlt: '#ad8a3e',
    bloom: ['#9c5a2c'],
  },
  winter: {
    pine: '#2b4138',
    pineLit: '#e8eef0',
    leaf: ['#6a5848'],
    grass: '#e4eaee',
    grassAlt: '#cbd6df',
    bloom: [],
  },
};

/** Sprites: one character per dot; '.' is empty. Keys map to colours in `ink`. */
const DEER_LEGS = [
  ['..bb.B......bb.B....', '..b..B......b..B....', '..b..B......b..B....', '..k..K......k..K....'],
  ['..bb.B......bbB.....', '.b...B.....b..B.....', '.b....B....b...B....', '.k....K....k...K....'],
];
const DEER_BODY = [
  '..............e..e..',
  '..............e.e...',
  '...............ee...',
  '..............bbb...',
  '.............bbbkbb.',
  '..............bbbbbd',
  '.............bbb....',
  '............bbb.....',
  '.wbbbbbbbbbbbbb.....',
  'wwbbbbbbbbbbbbb.....',
  '.bbbbbbbbbbbbbb.....',
  '..bbbbbwwwwbbb......',
];
const DEER_WALK = DEER_LEGS.map(legs => [...DEER_BODY, ...legs]);
const DEER_GRAZE = [
  ...Array.from({length: 8}, () => '....................'),
  '.wbbbbbbbbbbbbb.....',
  'wwbbbbbbbbbbbbbb....',
  '.bbbbbbbbbbbbbbbb...',
  '..bbbbbwwwwbbb.bbb..',
  '..bb.B......bb..bbe.',
  '..b..B......b..B.bbk',
  '..b..B......b..B..bd',
  '..k..K......k..K....',
];
const FOX_HEAD = [
  '...........o.o..',
  '...........ooo..',
  '..........oooyoo',
  '..........oowwwk',
  '.tt.oooooooow...',
  'tttoooooooooo...',
  'wttoooooooooo...',
];
const FOX_TROT = [
  [...FOX_HEAD, '....o.o...o.o...', '....k.k...k.k...'],
  [...FOX_HEAD, '...o...o.o...o..', '...k...k.k...k..'],
];
/** Standing still, tail raised, ears up. */
const FOX_STAND = [
  'w..........o.o..',
  'tt.........ooo..',
  '.tt.......oooyoo',
  '..t.......oowwwk',
  '..t.oooooooow...',
  '...ooooooooooo..',
  '...oooooooooo...',
  '....o.o...o.o...',
  '....k.k...k.k...',
];
const BIRD = [
  ['k...k', '.k.k.', '..k..'],
  ['.....', '.kkk.', 'k...k'],
];

/** Scripted visits, each on its own loop length so the combinations keep changing. */
const BIRD_LOOP = 48;
const BIRDS: [t0: number, t1: number, y0: number, dir: 1 | -1][] = [
  [0, 9, 48, 1],
  [14, 22, 70, -1],
  [26, 33, 36, 1],
  [38, 47, 84, -1],
];
const DEER_LOOP = 58;
/** Deer path: [time, x, grazing] keyframes; it walks between them and grazes where flagged. */
const DEER_PATH: [number, number, boolean][] = [
  [3, -16, false],
  [12, 46, false],
  [22, 46, true],
  [28, 88, false],
  [34, 88, true],
  [44, 168, false],
];
const FOX_LOOP = 42;
const FOX_PATH: [number, number, boolean][] = [
  [17, 166, false],
  [24, 84, false],
  [28, 84, true],
  [36, -16, false],
];

/** Where a scripted walker is at `t`: x, whether it is stopped, or null when it is off stage. */
function walker(path: [number, number, boolean][], t: number) {
  if (t < path[0][0] || t >= path[path.length - 1][0]) return null;
  for (let i = 1; i < path.length; i++) {
    const [t1, x1, stop] = path[i];
    if (t >= t1) continue;
    const [t0, x0] = path[i - 1];
    return {x: x0 + (x1 - x0) * ((t - t0) / (t1 - t0)), stopped: stop, dir: Math.sign(x1 - x0) || 1};
  }
  return null;
}

class Layer {
  data: Uint8Array;
  constructor(data: Uint8Array) {
    this.data = data;
  }
  clear() {
    this.data.fill(0);
  }
  set(x: number, y: number, c: RGB) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= DOT_W || y >= DOT_H) return;
    const i = (y * DOT_W + x) * 4;
    this.data[i] = c[0];
    this.data[i + 1] = c[1];
    this.data[i + 2] = c[2];
    this.data[i + 3] = 255;
  }
  sprite(rows: string[], x: number, baseline: number, flip: boolean, ink: Record<string, RGB>) {
    const w = rows[0].length;
    rows.forEach((row, j) => {
      for (let i = 0; i < w; i++) {
        const ch = row[flip ? w - 1 - i : i];
        if (ch !== '.' && ink[ch]) this.set(x + i - (w >> 1), baseline - rows.length + 1 + j, ink[ch]);
      }
    });
  }
}

/** Paints one frame into the three layer buffers (each DOT_W x DOT_H RGBA). */
export function paintDotScene(buffers: Uint8Array[], t: number, season: Season, phase: Phase) {
  const [far, trees, near] = buffers.map(b => new Layer(b));
  trees.clear();
  near.clear();
  const g = GROUND[season];
  const night = phase === 'night';
  const winter = season === 'winter';

  // Sky: three-stop gradient, dithered into bands so it reads as pixel art.
  const [top, mid, low] = SKY[phase].map(hex);
  for (let y = 0; y < DOT_H; y++) {
    const k = Math.min(1, y / HORIZON);
    for (let x = 0; x < DOT_W; x++) {
      const band = Math.floor(k * 10 + dither(x, y)) / 10;
      far.set(x, y, band < 0.55 ? mix(top, mid, band / 0.55) : mix(mid, low, (band - 0.55) / 0.45));
    }
  }
  if (night) {
    for (let i = 0; i < 70; i++) {
      const x = hash(i) * DOT_W,
        y = hash(i + 99) * 95;
      const twinkle = hash(i + Math.floor(t * 2 + hash(i + 7) * 5)) > 0.25;
      if (twinkle) far.set(x, y, hash(i + 3) > 0.8 ? [255, 236, 190] : [206, 220, 236]);
    }
    // A shooting star now and then.
    const s = t % 37;
    if (s < 0.9)
      for (let j = 0; j < 6; j++)
        far.set(30 + s * 60 - j, 22 + s * 20 - j * 0.33, mix([255, 255, 240], hex(SKY.night[0]), j / 6));
  }
  // Sun or moon.
  const disc = (cx: number, cy: number, r: number, c: RGB, rim?: RGB) => {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        const d = Math.hypot(x, y);
        if (d <= r + 0.3) far.set(cx + x, cy + y, rim && d > r - 1 ? rim : c);
      }
  };
  if (phase === 'day') disc(112, 40, 5, hex('#fff6da'), hex('#f6e7b4'));
  if (phase === 'dusk') disc(38, 104, 8, hex('#f7b766'), hex('#ef9452'));
  if (night) {
    disc(110, 34, 4, hex('#e9ecdf'));
    far.set(109, 33, hex('#c9cdc4'));
    far.set(111, 36, hex('#c9cdc4'));
  }
  // Clouds drift slowly to the right and wrap.
  const cloud = tone(winter ? hex('#f4f4f0') : hex('#fbf6ea'), phase);
  const cloudShade = mix(cloud, top, 0.35);
  for (const [cx, cy, w, speed] of [
    [20, 30, 15, 0.5],
    [90, 58, 20, 0.35],
    [140, 18, 11, 0.65],
  ]) {
    const x0 = ((cx + t * speed) % (DOT_W + 40)) - 20;
    for (let y = -3; y <= 2; y++)
      for (let x = -w; x <= w; x++) {
        const edge = (x / w) ** 2 + (y / 3.2) ** 2 + 0.25 * Math.sin(x * 0.9 + cx);
        if (edge < 1) far.set(x0 + x, cy + y, y > 0 ? cloudShade : cloud);
      }
  }
  // Birds cross the sky on set paths (daytime and dusk only).
  if (!night) {
    const bt = t % BIRD_LOOP;
    const ink = {k: tone(hex('#2d2a30'), phase)};
    for (const [t0, t1, y0, dir] of BIRDS) {
      if (bt < t0 || bt >= t1) continue;
      const q = (bt - t0) / (t1 - t0);
      for (let b = 0; b < 3; b++) {
        const x = dir > 0 ? -12 + (DOT_W + 24) * q - b * 7 : DOT_W + 12 - (DOT_W + 24) * q + b * 7;
        const y = y0 + 4.5 * Math.sin(q * TAU * 1.2 + b) + b * 3;
        const frame = Math.sin(t * TAU * 2.2 + b * 1.7 + y0) > 0 ? 0 : 1;
        far.sprite(BIRD[frame], x, y + 1, false, ink);
      }
    }
  }
  // Mountains: a hazy far range and a darker nearer one. Snow on the peaks except in summer.
  const ridge = (x: number, base: number, amp: number, seed: number) =>
    base -
    amp *
      (0.55 * Math.sin(x * 0.045 + seed) +
        0.3 * Math.sin(x * 0.11 + seed * 2) +
        0.15 * Math.sin(x * 0.23 + seed * 3));
  const ranges: [number, number, number, string][] = [
    [104, 16, 1.3, night ? '#1f2c42' : phase === 'dusk' ? '#6a5f86' : '#8aa0b2'],
    [116, 11, 4.1, night ? '#1a2638' : phase === 'dusk' ? '#56506e' : '#728b92'],
  ];
  for (const [base, amp, seed, colour] of ranges) {
    const rock = hex(colour);
    const snow = tone(hex('#eef2f2'), phase);
    for (let x = 0; x < DOT_W; x++) {
      const top = Math.round(ridge(x, base, amp, seed));
      for (let y = top; y < HORIZON + 4; y++) {
        const capped =
          season !== 'summer' && y - top < (winter ? 6 : 2.5) + Math.sin(x * 0.7) && top < base - 4;
        far.set(x, y, capped ? snow : rock);
      }
    }
  }

  // Treeline: two rows of pines with seasonal broadleaf trees between them. A slow breeze sways the crowns.
  const pine = tone(hex(g.pine), phase);
  const pineLit = tone(hex(g.pineLit), phase);
  const pineBack = mix(pine, tone(hex(SKY[phase][2]), phase), night ? 0.15 : 0.35);
  const breeze = (x: number, y: number, h: number) =>
    Math.round(Math.sin(t * 1.3 + x * 0.21) * 0.6 * (1 - y / h));
  const pineTree = (cx: number, base: number, h: number, body: RGB, lit: RGB) => {
    for (let j = 0; j < h; j++) {
      const y = base - j;
      const half = Math.max(0, ((h - j) / h) * (h * 0.32) * (0.75 + 0.25 * ((j % 4) / 3)));
      const sway = breeze(cx, j, h);
      for (let x = -Math.floor(half); x <= Math.floor(half); x++)
        trees.set(cx + x + sway, y, x > half * 0.25 && (j % 4 === 0 || winter) ? lit : body);
    }
  };
  const broadleaf = (cx: number, base: number, r: number, seed: number) => {
    const trunk = tone(hex('#5b4434'), phase);
    for (let j = 0; j < r; j++) trees.set(cx, base - j, trunk);
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        if (Math.hypot(x, y * 1.15) > r + 0.4 * Math.sin(x * 3 + y + seed)) continue;
        if (winter) {
          if ((x + y) % 3 === 0 || x === 0) trees.set(cx + x, base - r - 2 + y, tone(hex(g.leaf[0]), phase));
          continue;
        }
        const pick = hash(seed + x * 7.3 + y * 3.1);
        const c = g.leaf[Math.floor(pick * g.leaf.length)];
        trees.set(cx + x + breeze(cx, r - y, 2 * r), base - r - 2 + y, tone(hex(c), phase));
      }
  };
  for (let i = 0; i < 26; i++)
    pineTree(
      i * 6 + Math.round(hash(i) * 4),
      HORIZON + 1,
      14 + Math.round(hash(i + 40) * 12),
      pineBack,
      pineBack,
    );
  for (let i = 0; i < 14; i++)
    pineTree(
      4 + i * 11 + Math.round(hash(i + 20) * 5),
      HORIZON + 3,
      20 + Math.round(hash(i + 60) * 16),
      pine,
      pineLit,
    );
  // Broadleaf trees stand in front of the pines so their seasonal colour shows.
  for (let i = 0; i < 9; i++)
    broadleaf(
      8 + i * 17 + Math.round(hash(i + 70) * 6),
      HORIZON + 5,
      5 + Math.round(hash(i + 80) * 2),
      i * 13,
    );

  // Meadow with a soft wavy far edge, a dither between two greens (or snow), and scattered flowers.
  const grass = tone(hex(g.grass), phase),
    grassAlt = tone(hex(g.grassAlt), phase);
  for (let x = 0; x < DOT_W; x++) {
    const edge = HORIZON + Math.round(1.5 * Math.sin(x * 0.09));
    for (let y = edge; y < DOT_H; y++) {
      const k = (y - HORIZON) / (DOT_H - HORIZON);
      near.set(x, y, dither(x, y) < 0.35 + 0.3 * k ? grassAlt : grass);
    }
  }
  if (g.bloom.length)
    for (let i = 0; i < 70; i++) {
      const y = HORIZON + 4 + hash(i + 500) ** 0.7 * (DOT_H - HORIZON - 6);
      near.set(hash(i + 400) * DOT_W, y, tone(hex(g.bloom[i % g.bloom.length]), phase));
    }
  // Stream: winds from the treeline to the bottom left, glinting (frozen and still in winter).
  const water = tone(hex(winter ? '#bcd3dd' : '#79aec4'), phase);
  const glint: RGB = night ? [190, 210, 235] : [255, 255, 255];
  for (let y = HORIZON + 2; y < DOT_H; y++) {
    const k = (y - HORIZON) / (DOT_H - HORIZON);
    const cx = 98 - 70 * k + 9 * Math.sin(k * 7);
    const half = 0.8 + 4.5 * k;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const sparkle = !winter && hash(x * 13 + y * 7 + Math.floor(t * 4)) > 0.93;
      near.set(x, y, sparkle ? glint : water);
    }
  }

  // The deer wanders in, grazes twice, and walks on. Night keeps it, dimmed.
  const deer = walker(DEER_PATH, t % DEER_LOOP);
  if (deer) {
    const ink = {
      b: tone(hex(winter ? '#7a5a44' : '#8c5a38'), phase),
      B: tone(hex(winter ? '#5e4434' : '#6c4429'), phase),
      w: tone(hex('#f3ead8'), phase),
      e: tone(hex('#d8c4a0'), phase),
      k: tone(hex('#2a1e18'), phase),
      K: tone(hex('#2a1e18'), phase),
      d: tone(hex('#2a1e18'), phase),
    };
    const rows = deer.stopped
      ? Math.floor(t / 2.6) % 3 === 2
        ? DEER_WALK[0]
        : DEER_GRAZE
      : DEER_WALK[Math.floor(t * 4) % 2];
    near.sprite(rows, deer.x, 150, deer.dir < 0, ink);
  }
  // The fox trots in from the right, stops to look around, and trots off. Its eye glints at night.
  const fox = walker(FOX_PATH, t % FOX_LOOP);
  if (fox) {
    const ink = {
      o: tone(hex('#d9732e'), phase),
      t: tone(hex('#c4622a'), phase),
      w: tone(hex('#f6efe2'), phase),
      k: tone(hex('#2e2420'), phase),
      y: night ? ([250, 236, 160] as RGB) : tone(hex('#2e2420'), phase),
    };
    near.sprite(fox.stopped ? FOX_STAND : FOX_TROT[Math.floor(t * 6) % 2], fox.x, 172, fox.dir < 0, ink);
  }

  // Seasonal air: blossom petals, fireflies, falling leaves or snow. Each drifts on a fixed loop.
  const count = winter ? 46 : season === 'summer' ? (phase === 'day' ? 0 : 22) : 26;
  for (let i = 0; i < count; i++) {
    const speed = 6 + hash(i + 900) * 6;
    const span = DOT_H + 20;
    if (season === 'summer') {
      // Fireflies hover over the meadow and blink.
      const x = hash(i + 700) * DOT_W + 3 * Math.sin(t * 0.7 + i);
      const y = HORIZON + 6 + hash(i + 800) * 44 + 2 * Math.sin(t * 0.9 + i * 2);
      if (Math.sin(t * 2 + i * 1.7) > 0.3) near.set(x, y, [246, 238, 140]);
      continue;
    }
    const fall = (hash(i + 600) * span + t * speed) % span;
    const drift = winter ? 2 * Math.sin(t * 0.8 + i) : 10 * Math.sin(t * 0.6 + i) + fall * 0.35;
    const x = (hash(i + 500) * DOT_W + drift) % DOT_W;
    const y = fall - 10;
    const colour = winter
      ? phase === 'night'
        ? ([200, 214, 236] as RGB)
        : tone(hex('#ffffff'), phase)
      : tone(
          hex(
            season === 'spring' ? (i % 2 ? '#f6c6d2' : '#ffffff') : ['#e0892e', '#c9522a', '#efc04a'][i % 3],
          ),
          phase,
        );
    near.set(x, y, colour);
    if (!winter && Math.sin(t * 5 + i) > 0.4) near.set(x + 1, y, colour); // a turning leaf shows its width
  }

  // Foreground grass tufts along the sill, swaying in the breeze.
  const tuft = tone(hex(winter ? '#9fb2bc' : season === 'autumn' ? '#8a6a34' : '#4c7a3a'), phase);
  for (let i = 0; i < 38; i++) {
    const x = i * 4 + Math.round(hash(i + 300) * 3);
    const h = 3 + Math.round(hash(i + 310) * 5);
    for (let j = 0; j < h; j++)
      near.set(x + Math.round(Math.sin(t * 1.6 + i * 0.5) * (j / h) * 1.4), DOT_H - 12 - j, tuft);
  }
}
