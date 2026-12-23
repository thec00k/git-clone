/**
 * Neon City scene for the dot-grid window, painted as a wide view (gfx.ts `VISTAS.cyberpunk`): megatowers
 * dissolving in smog, a canyon of towers running off toward the moon, an elevated train, the rooftop across
 * the street where a cat and pigeons come and go, and close by a building corner, cables and a neon sign.
 * The room's opening view looks at columns 120 to 256, so the canyon stands there.
 */
import type {Phase} from '../../room/RoomFurniture';
import {bird, visit, type Visitor} from './actors';
import {cap, dot, drawAnimal, ell, footfall, type DrawOpts, type Part} from './creatures';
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
  put,
  ramp,
  tint,
  VISTAS,
  W,
  type Buf,
  type Ramp,
  type RGB,
  type Season,
} from './gfx';
import {at, ball, flat, gradient, LIGHTS, orb, pick, rect, stars, type Stops, type Weather} from './kit';

const EYE = 210; // canvas row at eye level; the canyon runs toward it
const LEDGE = VISTAS.cyberpunk!.horizon; // top of the parapet across the street
const BOTTOM = LEDGE + 2; // below this the wall across the street hides the city
/** A taller building stands at each end of the low roof; the animals come and go behind them. */
const END = 70;
const CANYON = 198;
const MOON = 196; // column of the moon, or the setting sun, at the canyon's end
const SKY: Record<Phase, Stops> = {
  day: [
    [0, '#4c7cac'],
    [0.6, '#9cbccc'],
    [1, '#e8d8c8'],
  ],
  dusk: [
    [0, '#1c1444'],
    [0.45, '#84308c'],
    [0.8, '#f0647c'],
    [1, '#ffb070'],
  ],
  night: [
    [0, '#07041c'],
    [0.55, '#20104c'],
    [1, '#7c2878'],
  ],
};
const PINK: RGB = [255, 84, 176],
  CYAN: RGB = [84, 232, 255],
  AMBER: RGB = [255, 192, 84];
const NEON = [PINK, CYAN, AMBER];
/** Towers of the middle rank: left edge, right edge, roof row, how far off (0 nearest), window colour. */
const TOWERS: [number, number, number, number, RGB][] = [
  [-10, 34, 150, 0, AMBER],
  [40, 62, 172, 1, CYAN],
  [66, 100, 118, 0, AMBER],
  [104, 150, 88, 0, AMBER],
  [152, 172, 164, 1, PINK],
  [174, 186, 188, 2, AMBER],
  [210, 222, 193, 2, AMBER],
  [224, 252, 158, 1, AMBER],
  [254, 296, 122, 0, CYAN],
  [300, 318, 168, 1, AMBER],
  [322, 360, 104, 0, AMBER],
  [384, 410, 150, 1, PINK],
  [414, 452, 132, 0, AMBER],
  [456, 476, 176, 1, CYAN],
  [480, 530, 110, 0, AMBER],
];
/** Cables hung between the close things: from column and row, to column and row, sag. */
const CABLES = [
  [54, 136, 276, 147, 14],
  [304, 147, 468, 138, 22],
];
const cableRow = ([x0, y0, x1, y1, sag]: number[], x: number) => {
  const u = (x - x0) / (x1 - x0);
  return Math.round(y0 + (y1 - y0) * u + sag * 4 * u * (1 - u));
};
const CROWN: Record<Season, string[]> = {
  spring: ['#ffd6e6', '#f6a8c8', '#d87ca8', '#a85884'],
  summer: ['#a8dc7c', '#6cb858', '#448c4c', '#2c6444'],
  autumn: ['#ffc45c', '#f08c34', '#c45c2c', '#883c2c'],
  winter: ['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'],
};

type Sign = {x: number; y: number; w: number; h: number; c: RGB; seed: number; px?: number};
type Scenery = {
  far: Buf;
  mid: Buf;
  near: Buf;
  front: Buf;
  /** How strongly lights show: pale by day, full after dark. */
  glow: number;
  signs: Sign[];
  bigSign: Sign;
  cats: Ramp[][];
  pigeon: Ramp[];
  outline: RGB;
  steam: RGB;
  wet: boolean;
};
let cache: {key: string; s: Scenery} | null = null;

/** A light's colour for the time of day: washed out in daylight. */
const lit = (c: RGB, glow: number, under: RGB): RGB => mix(under, c, 0.35 + 0.65 * glow);

/** A tower with a lit face and a shaded face, and windows lit in runs of one colour. */
function tower(
  buf: Buf,
  x0: number,
  x1: number,
  top: number,
  body: Ramp,
  seed: number,
  glow: number,
  step: number,
  light: readonly [number, number],
  hue: RGB,
) {
  const corner = x0 + (x1 - x0) * (0.3 + hash(seed) * 0.4);
  for (let y = top; y <= BOTTOM; y++)
    for (let x = x0; x <= x1; x++)
      put(
        buf,
        x,
        y,
        pick(body, (x < corner === light[0] > 0 ? 0.3 : 0.6) + clamp((y - top) / 200) * 0.25, x, y, 0.2),
      );
  rect(buf, x0, top, x1, top, body[0]);
  // Whole floors are busy or dark, so the lights gather in bands instead of scattering like confetti.
  const chance = 0.08 + glow * 0.24;
  for (let y = top + step; y < BOTTOM; y += step + 1) {
    const busy = hash(y * 5.3 + seed);
    const k = chance * (busy > 0.75 ? 2.3 : busy < 0.35 ? 0.2 : 0.8);
    for (let x = x0 + 2; x <= x1 - step + 1; x += step + 1) {
      const h = hash(x * 7.1 + y * 3.3 + seed);
      const c = h < k ? lit(h < k * 0.12 ? CYAN : hue, glow, body[0]) : h > 0.8 ? body[3] : null;
      if (c) rect(buf, x, y, x + step - 2, y + step - 2, c);
    }
  }
}

/** Strokes a made-up glyph may use, on a 4 x 5 grid: column, row, columns, rows. */
const STROKES = [
  [0, 0, 4, 1],
  [0, 2, 4, 1],
  [0, 4, 4, 1],
  [0, 0, 1, 3],
  [0, 2, 1, 3],
  [3, 0, 1, 3],
  [3, 2, 1, 3],
  [1, 1, 1, 4],
];
/** Sign board: dark backing, a bright border and made-up glyphs, `px` dots to a stroke. `on` dims it for flicker. */
function sign(buf: Buf, sg: Sign, glow: number, on: number, tick = 0) {
  const px = sg.px ?? 1;
  const c = mix([30, 24, 48], sg.c, (0.4 + 0.6 * glow) * on);
  rect(buf, sg.x, sg.y, sg.x + sg.w, sg.y + sg.h, c);
  rect(buf, sg.x + px, sg.y + px, sg.x + sg.w - px, sg.y + sg.h - px, [22, 18, 38]);
  const vertical = sg.h > sg.w;
  for (let g = 0; g < Math.floor(((vertical ? sg.h : sg.w) - 2 * px) / (6 * px)); g++) {
    const gx = sg.x + (vertical ? Math.floor((sg.w + 1 - 4 * px) / 2) : (2 + g * 6) * px),
      gy = sg.y + (vertical ? (2 + g * 6) * px : Math.floor((sg.h + 1 - 5 * px) / 2));
    STROKES.forEach(([i, j, w, h], k) => {
      if (hash(sg.seed + g * 13 + k * 7 + tick) > 0.55)
        rect(buf, gx + i * px, gy + j * px, gx + (i + w) * px - 1, gy + (j + h) * px - 1, c);
    });
  }
  // Halo.
  if (glow * on > 0.3)
    for (let y = sg.y - 4 * px; y <= sg.y + sg.h + 4 * px; y++)
      for (let x = sg.x - 4 * px; x <= sg.x + sg.w + 4 * px; x++) {
        const d = Math.max(sg.x - x, x - sg.x - sg.w, sg.y - y, y - sg.y - sg.h) / px;
        if (d > 0 && bayer(x, y) < 0.9 - d * 0.2) tint(buf, x, y, sg.c, 0.3 * glow * on);
      }
}

/** A window in a near wall: frame and sill, dark glass with a glint, or lamplight behind blinds. */
function pane(buf: Buf, x: number, y: number, w: number, h: number, frame: Ramp, glass: RGB, lamp?: RGB) {
  rect(buf, x - 1, y - 1, x + w + 1, y + h + 1, frame[3]);
  rect(buf, x - 2, y + h + 2, x + w + 2, y + h + 3, frame[1]);
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      if (i === w >> 1 || j === Math.floor(h * 0.4)) continue;
      const glint = (i + j) % 19 < 3 && j < h * 0.4;
      put(
        buf,
        x + i,
        y + j,
        lamp
          ? mix(
              lamp,
              j % 3 === 2 && j < h * 0.62 ? [20, 16, 36] : [255, 255, 255],
              j % 3 === 2 && j < h * 0.62 ? 0.5 : 0.2 * (1 - j / h),
            )
          : glint
            ? mix(glass, [255, 255, 255], 0.16)
            : glass,
      );
    }
}

function build(season: Season, phase: Phase, weather: Weather): Scenery {
  const far = newBuf(),
    mid = newBuf(),
    near = newBuf(),
    front = newBuf();
  const light = LIGHTS[phase],
    grey = weather !== 'clear',
    snowy = weather === 'snow' || season === 'winter';
  const glow = phase === 'night' ? 1 : phase === 'dusk' ? 0.8 : grey ? 0.45 : 0.15;
  const haze = at(SKY[phase], 0.85);
  const street = phase === 'day' ? haze : mix(PINK, AMBER, phase === 'dusk' ? 0.6 : 0.25);

  // Far: sky, the sun or moon low over the canyon, megatowers and the last skyline before the smog.
  gradient(far, SKY[phase], 24, EYE + 12);
  if (grey)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) tint(far, x, y, grade(hex('#6c7484'), phase), 0.55);
  else
    orb(
      far,
      phase === 'day' ? 330 : MOON,
      phase === 'day' ? 64 : phase === 'dusk' ? 190 : 164,
      phase === 'day' ? 8 : phase === 'dusk' ? 21 : 16,
      phase === 'day' ? 38 : 54,
      hex(phase === 'night' ? '#ffe4f4' : phase === 'dusk' ? '#ffd08c' : '#fff8e0'),
      phase === 'night' ? PINK : phase === 'dusk' ? [255, 140, 110] : [255, 240, 210],
      0.6,
    );
  // Seas on the moon.
  if (!grey && phase === 'night')
    for (const [dx, dy, r] of [
      [-6, -4, 5],
      [5, 6, 4],
      [7, -7, 2.5],
      [-3, 8, 2.5],
    ])
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++)
          if (x * x + y * y <= r * r && (x + y) % 2) put(far, MOON + dx + x, 164 + dy + y, [246, 212, 236]);
  // Megatowers at the edge of sight, stepped toward their tops and nearly lost in the smog.
  const megaBody = ramp(
    ['#9c9cc4', '#7c7cac', '#5c5c90', '#444474'],
    phase,
    phase === 'day' ? 0.64 : 0.78,
    haze,
  );
  const megas = [
    [14, 40, 104],
    [92, 106, 140],
    [132, 166, 84],
    [138, 160, 58],
    [145, 153, 38],
    [262, 280, 118],
    [338, 392, 150],
    [346, 384, 118],
    [356, 376, 86],
    [436, 454, 128],
  ];
  megas.forEach(([x0, x1, top], i) => {
    tower(far, x0, x1, top, megaBody, i * 41 + 3, glow * 0.45, 2, light, AMBER);
    // A seam of light up each one, and a lit band near the top.
    for (let y = top + 4; y < BOTTOM; y++)
      if (y % 3) tint(far, (x0 + x1) >> 1, y, NEON[i % 2], 0.2 + 0.35 * glow);
    for (let x = x0 + 1; x < x1; x++)
      tint(far, x, top + 10 + (i % 3) * 6, NEON[(i + 1) % 2], 0.25 + 0.45 * glow);
  });
  for (const [x, y0, y1] of [
    [149, 38, 18],
    [366, 86, 68],
    [99, 140, 128],
    [271, 118, 106],
  ])
    line(far, x, y0, x, y1, megaBody[2]);
  // Sky-bridges strung between them.
  for (const [x0, x1, y] of [
    [166, 262, 132],
    [40, 92, 152],
    [392, 436, 162],
  ]) {
    rect(far, x0, y, x1, y + 1, megaBody[2]);
    for (let x = x0 + 2; x < x1; x += 3) put(far, x, y + 1, lit(AMBER, glow, megaBody[0]));
  }
  // Bands of smog drift across them, and it thickens toward the streets.
  for (const [row, thick, seed] of [
    [88, 7, 1],
    [124, 9, 5],
    [152, 6, 9],
  ])
    for (let x = 0; x < W; x++) {
      const cy = row + (noise1(x * 0.018 + seed) - 0.5) * 18,
        half = thick * (0.3 + noise1(x * 0.011 + seed * 3) * 1.2);
      for (let y = Math.floor(cy - half); y <= cy + half; y++)
        if (bayer(x, y) < (1 - ((y - cy) / half) ** 2) * 0.85) tint(far, x, y, haze, 0.42);
    }
  for (let y = 110; y < H; y++)
    for (let x = 0; x < W; x++) tint(far, x, y, haze, clamp((y - 110) / 100) * 0.55);
  // Far skyline, pale with haze.
  const farBody = ramp(['#9c9cc4', '#7c7cac', '#5c5c90', '#444474'], phase, 0.5, haze);
  for (let i = 0, x = -6; x < W; i++) {
    const w = 9 + Math.floor(hash(i * 3.1) * 14),
      top = EYE - 6 - Math.floor(hash(i * 7.7) * 32);
    tower(far, x, x + w, top, farBody, i * 31, glow * 0.5, 2, light, AMBER);
    if (hash(i * 5.3) > 0.6) line(far, x + w / 2, top, x + w / 2, top - 6 - hash(i) * 10, farBody[2]);
    x += w + 1 + Math.floor(hash(i * 2.2) * 3);
  }
  // The glow of the streets far below, rising through the haze, brightest where the canyon ends.
  for (let y = 180; y < H; y++)
    for (let x = 0; x < W; x++)
      if (bayer(x, y) < clamp((y - 180) / 50) * 1.3) tint(far, x, y, street, 0.2 + 0.3 * glow);
  if (glow > 0.3) orb(far, CANYON, EYE + 4, 0, 44, street, street, 0.45 * glow);

  // Middle rank: two banks of towers with a canyon between, lower and hazier the farther off they stand,
  // so the eye runs down the middle into the distance.
  const hexes = [
    ['#747c9c', '#545c7c', '#3a4260', '#262c46'],
    ['#84748c', '#64546c', '#463a52', '#2e263a'],
  ];
  for (let tier = 2; tier >= 0; tier--)
    TOWERS.forEach(([x0, x1, top, depth, hue], i) => {
      if (depth !== tier) return;
      const b = ramp(hexes[i % 2], phase, tier * 0.28, haze);
      tower(mid, x0, x1, top, b, i * 17 + 5, glow * (1 - tier * 0.35), tier ? 2 : 3, light, hue);
      if (tier === 2) return;
      // Roof plant, and a neon strip down the corner that faces the canyon.
      rect(mid, x0 - 1, top - 1, x1 + 1, top, b[1]);
      rect(mid, x0 + 3, top - 5, x0 + 8, top - 2, b[2]);
      if (!tier) line(mid, x1 - 4, top - 1, x1 - 4, top - 12, b[2]);
      const edge = x1 < CANYON ? x1 : x0;
      for (let y = top + 2; y < top + 80; y++)
        tint(mid, edge, y, NEON[i % 2], (0.25 + 0.6 * glow) * (1 - (y - top) / 80));
    });
  const signs: Sign[] = [
    {x: 136, y: 152, w: 10, h: 44, c: PINK, seed: 3},
    {x: 262, y: 138, w: 26, h: 10, c: AMBER, seed: 9},
    {x: 327, y: 122, w: 10, h: 50, c: CYAN, seed: 15},
    {x: 420, y: 150, w: 26, h: 10, c: PINK, seed: 21},
    {x: 72, y: 136, w: 10, h: 38, c: CYAN, seed: 27},
  ];
  for (const sg of signs.slice(2)) sign(mid, sg, glow, 1);
  // Street glow climbing the feet of the towers.
  for (let y = 176; y <= BOTTOM; y++)
    for (let x = 0; x < W; x++) tint(mid, x, y, street, clamp((y - 176) / 50) * (0.16 + 0.3 * glow));
  // Elevated rail on pylons.
  const steel = ramp(['#8c94a8', '#687088', '#4a5068', '#30364c'], phase);
  rect(mid, 0, 214, W - 1, 215, steel[1]);
  rect(mid, 0, 216, W - 1, 217, steel[3]);
  for (let x = 20; x < W; x += 58) rect(mid, x, 218, x + 2, BOTTOM, steel[2]);

  // Near: the rooftop across the street. Things on the roof first, then the parapet in front of them.
  const wood = ramp(['#b08c6c', '#8c6c54', '#684c40', '#463430'], phase);
  const metal = ramp(['#b4bcc8', '#8c94a4', '#666e80', '#444a5c'], phase);
  const snow = ramp(['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'], phase);
  const brick = ramp(['#a47470', '#805658', '#5c3e48', '#3e2a38'], phase);
  const stone = ramp(['#ccc8cc', '#a4a0a8', '#7c7884', '#585460'], phase);
  const slab = ramp(['#8c90a8', '#686c88', '#4a4e68', '#32364e'], phase);
  const lid = (tone: number) => (snowy ? snow[tone] : metal[tone]);
  // Planter with a tree.
  rect(near, 112, 215, 146, LEDGE, wood[2]);
  rect(near, 112, 215, 146, 215, wood[0]);
  const trunk = ramp(['#8c6c58', '#6c5044', '#4c3836', '#30242a'], phase);
  rect(near, 128, 190, 128, 215, trunk[1]);
  rect(near, 129, 190, 129, 215, trunk[2]);
  const crown = ramp(CROWN[snowy ? 'winter' : season], phase);
  if (season === 'winter')
    for (let b = 0; b < 8; b++) {
      const a = -1.57 + (b - 3.5) * 0.4,
        len = 9 + hash(b) * 9;
      line(near, 128, 197, 128 + Math.cos(a) * len, 197 + Math.sin(a) * len, trunk[2]);
      ball(near, 128 + Math.cos(a) * len, 196 + Math.sin(a) * len, 2.6, 1.4, crown, light);
    }
  else
    for (const [dx, dy, r] of [
      [-9, 0, 8],
      [9, -1, 8],
      [0, -3, 10],
      [-4, -10, 7],
      [5, -11, 7],
    ])
      ball(near, 128 + dx, 187 + dy, r, r * 0.9, crown, light);
  // Vent pipe.
  rect(near, 175, 207, 177, LEDGE, metal[2]);
  rect(near, 173, 205, 179, 206, metal[1]);
  // Air conditioner.
  rect(near, 232, 210, 258, LEDGE, metal[1]);
  rect(near, 232, 210, 258, 210, lid(0));
  for (let y = 213; y < LEDGE; y += 2) rect(near, 247, y, 256, y, metal[3]);
  // Mast.
  line(near, 283, LEDGE, 283, 164, metal[2]);
  line(near, 278, 174, 288, 174, metal[2]);
  line(near, 280, 182, 286, 182, metal[2]);
  // Water tank on its stand.
  for (const x of [322, 348]) line(near, x, LEDGE, x, 197, metal[3]);
  line(near, 322, 218, 348, 202, metal[3]);
  for (let y = 170; y <= 196; y++)
    for (let x = 318; x <= 352; x++)
      put(
        near,
        x,
        y,
        pick(wood, 0.5 + ((x - 318) / 34 - 0.5) * light[0] + ((x - 318) % 4 ? 0 : 0.25), x, y, 0.2),
      );
  for (const y of [175, 191]) rect(near, 318, y, 352, y, metal[2]);
  for (let j = 0; j < 9; j++)
    rect(near, 318 + j * 1.9, 169 - j, 352 - j * 1.9, 169 - j, lid(j > 6 ? 0 : j > 3 ? 1 : 2));
  // Stair head, with a lamp over its door.
  rect(near, 386, 197, 420, LEDGE, slab[2]);
  rect(near, 386, 197, 395, LEDGE, slab[light[0] > 0 ? 1 : 3]);
  rect(near, 384, 195, 422, 196, snowy ? snow[0] : slab[0]);
  rect(near, 400, 205, 411, LEDGE, metal[3]);
  rect(near, 403, 208, 408, 212, lit(AMBER, glow, metal[2]));
  if (glow > 0.3) orb(near, 405, 201, 1, 7, [255, 236, 190], AMBER, 0.5 * glow);
  // Parapet and the wall below it, with a conduit and the top-floor windows.
  for (let y = LEDGE; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (y < LEDGE + 3)
        put(near, x, y, y === LEDGE ? (snowy ? snow[0] : stone[0]) : stone[y === LEDGE + 1 ? 1 : 3]);
      else {
        const row = Math.floor((y - LEDGE) / 3);
        const mortar = (y - LEDGE) % 3 === 0 || (x + (row % 2) * 4) % 8 === 0;
        put(
          near,
          x,
          y,
          mortar
            ? brick[3]
            : pick(brick, 0.4 + hash(Math.floor((x + (row % 2) * 4) / 8) * 3.3 + row) * 0.3, x, y, 0.15),
        );
      }
    }
  if (grey || snowy)
    for (let x = 0; x < W; x++)
      if (hash(x * 1.9) > 0.5) put(near, x, LEDGE + 3 + Math.floor(hash(x) * 3), snowy ? snow[1] : stone[0]);
  rect(near, 0, 238, W - 1, 238, metal[2]);
  rect(near, 0, 239, W - 1, 239, metal[3]);
  for (let x = 90; x < W; x += 52) rect(near, x, 237, x + 1, 240, metal[1]);
  rect(near, 214, LEDGE + 3, 215, H - 1, metal[2]);
  rect(near, 216, LEDGE + 3, 216, H - 1, metal[3]);
  rect(near, 314, 323, 336, 334, metal[1]);
  rect(near, 314, 323, 336, 323, lid(0));
  for (let y = 326; y < 334; y += 2) rect(near, 317, y, 327, y, metal[3]);
  const glass = mix(grade(hex('#1c2238'), phase, 3), at(SKY[phase], 0.3), phase === 'day' ? 0.35 : 0.12);
  [
    [96, 0],
    [154, 0],
    [236, 1],
    [306, 0],
    [384, 2],
  ].forEach(([x, lamp]) =>
    pane(
      near,
      x,
      254,
      38,
      62,
      stone,
      glass,
      lamp ? mix(glass, lamp > 1 ? CYAN : AMBER, 0.25 + 0.4 * glow) : undefined,
    ),
  );
  // The taller neighbours at each end: bare slab, a few windows.
  for (const [x0, x1, top] of [
    [0, END - 1, 184],
    [W - END, W - 1, 200],
  ]) {
    for (let y = top; y < H; y++)
      for (let x = x0; x <= x1; x++) {
        const seam = (y - top) % 26 === 25 || x === (x0 ? x0 : x1);
        put(
          near,
          x,
          y,
          seam ? slab[3] : pick(slab, 0.52 + hash(Math.floor((y - top) / 26) + x0) * 0.2, x, y, 0.2),
        );
      }
    rect(near, x0 ? x0 - 1 : x0, top - 2, x0 ? x1 : x1 + 1, top, snowy ? snow[0] : slab[0]);
    for (let n = 0, y = top + 12; y < H; y += 44, n++)
      for (const x of [x0 + 10, x0 + 40]) {
        const h = hash(x * 3.7 + n * 9.1 + top);
        pane(near, x, y, 18, 26, slab, glass, h < 0.3 ? lit(h < 0.1 ? CYAN : AMBER, glow, glass) : undefined);
      }
  }
  // A dish on the left roof, a rail on the right one.
  ball(near, 30, 178, 9, 6, metal, light, 180);
  line(near, 30, 180, 34, 184, metal[3]);
  rect(near, W - END, 192, W - 1, 192, metal[2]);
  for (let x = W - END; x < W; x += 9) line(near, x, 192, x, 199, metal[3]);

  // Front: the corner of the building next door, a fire escape, and a pylon carrying cables and a sign.
  const dark = ramp(['#565274', '#3a3654', '#24203a', '#161224'], phase);
  const rim = (x: number, y: number, c: RGB) => tint(front, x, y, c, 0.2 + 0.45 * glow);
  for (let y = 12; y < H; y++)
    for (let x = 0; x <= 53; x++)
      put(front, x, y, (y - 12) % 30 === 29 ? dark[3] : pick(dark, 0.62 + (1 - x / 53) * 0.2, x, y, 0.16));
  rect(front, 0, 10, 55, 12, dark[1]);
  line(front, 14, 10, 14, 2, dark[2]);
  line(front, 40, 10, 40, 5, dark[2]);
  line(front, 37, 7, 43, 7, dark[2]);
  for (let n = 0, y = 30; y < H; y += 44, n++)
    for (const x of [9, 31]) {
      const h = hash(x * 5.1 + n * 7.3);
      pane(front, x, y, 13, 26, dark, dark[3], h < 0.22 ? lit(AMBER, glow * 0.7, dark[2]) : undefined);
    }
  for (let y = 13; y < H; y++) rim(53, y, CYAN);
  rect(front, 54, 236, 90, 237, dark[1]);
  rect(front, 54, 238, 90, 238, dark[3]);
  rect(front, 54, 221, 90, 221, dark[1]);
  for (let x = 60; x <= 90; x += 6) line(front, x, 222, x, 235, dark[2]);
  line(front, 54, 252, 68, 239, dark[3]);
  rect(front, 72, 229, 83, 235, dark[2]);
  rect(front, 72, 229, 83, 229, dark[0]);
  // The other neighbour, lower, at the right edge.
  for (let y = 128; y < H; y++)
    for (let x = 468; x < W; x++)
      put(
        front,
        x,
        y,
        (y - 128) % 30 === 29 ? dark[3] : pick(dark, 0.62 + ((x - 468) / 52) * 0.2, x, y, 0.16),
      );
  rect(front, 466, 126, W - 1, 128, dark[1]);
  rect(front, 468, 118, W - 1, 118, dark[1]);
  for (let x = 470; x < W; x += 7) line(front, x, 119, x, 126, dark[2]);
  for (let y = 129; y < H; y++) rim(468, y, PINK);
  for (let n = 0, y = 146; y < H; y += 44, n++)
    pane(front, 486, y, 15, 26, dark, dark[3], n === 1 ? lit(AMBER, glow * 0.7, dark[2]) : undefined);
  // Pylon: pole, crossarm with insulators, a drum, and the sign on brackets.
  rect(front, 289, 140, 291, H - 1, dark[2]);
  rect(front, 291, 140, 291, H - 1, dark[3]);
  rect(front, 274, 146, 306, 147, dark[1]);
  for (const x of [276, 304]) rect(front, x, 148, x, 150, dark[0]);
  rect(front, 293, 236, 301, 252, dark[1]);
  for (const y of [236, 244, 252]) rect(front, 293, y, 302, y, dark[3]);
  for (const y of [162, 226]) rect(front, 283, y, 289, y + 1, dark[1]);
  const bigSign: Sign = {x: 264, y: 156, w: 18, h: 77, c: PINK, seed: 51, px: 2};
  const cable = dark[3];
  for (const c of CABLES) for (let x = c[0]; x <= c[2]; x++) put(front, x, cableRow(c, x), cable);
  return {
    far,
    mid,
    near,
    front,
    glow,
    signs,
    bigSign,
    wet: weather === 'rain',
    steam: grade(hex('#e8ecf4'), phase, 0),
    outline: grade(hex('#18142a'), phase, 3),
    cats: [
      ['#ffb060', '#e88838', '#b8602c', '#804024'],
      ['#c8c8d0', '#9c9ca8', '#74747e', '#50505a'],
      ['#ffffff', '#ececf0', '#ccccd8', '#a4a4b8'],
    ].map(c => [
      ramp(c, phase),
      ramp(['#ffffff', '#f0f0f0', '#d4d4dc', '#b0b0c0'], phase),
      ramp(['#4c4048', '#382e36', '#261e26', '#18121a'], phase),
      phase === 'day' ? ramp(['#c8e060', '#a8c048', '#84983c', '#5c6c30'], phase) : flat([220, 255, 130]),
    ]),
    pigeon: [
      ramp(['#b4bcc8', '#8c96a8', '#687084', '#484e60'], phase),
      ramp(['#8cd0b0', '#7c9cc4', '#6c6ca8', '#4c4878'], phase),
      ramp(['#4c4048', '#382e36', '#261e26', '#18121a'], phase),
      ramp(['#f08c8c', '#d07070', '#a85858', '#7c4040'], phase),
    ],
  };
}

const lerp = (a: [number, number], b: [number, number], k: number): [number, number] => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
];

/** Cat, walking or (sit = 1) sitting with its tail wrapped round. */
function catParts(travel: number, moving: number, sit: number, t: number): Part[] {
  const parts: Part[] = [];
  const sway = Math.sin(t * 1.6) * (1.2 + sit),
    bob = moving * 0.3 * Math.sin(travel * 1.1);
  const hip = lerp([-5, 6.4], [-3.4, 3.4], sit),
    chest = lerp([4, 6.6], [2.4, 7.8], sit),
    head = lerp([7.4, 9.6], [4.4, 11.6], sit);
  hip[1] += bob;
  chest[1] -= bob;
  // Tail: carried up when walking, curled on the ledge when sitting.
  const t1 = lerp([-10.5, 9.5 + sway * 0.5], [-8, 1.6], sit),
    t2 = lerp([-12, 13 + sway], [-12 + sway * 0.6, 2.4 + Math.max(0, sway) * 0.6], sit);
  parts.push(cap([hip[0] - 2.4, hip[1] + 0.6], t1, 1.1, 0.9, 0), cap(t1, t2, 0.9, 0.7, 0));
  for (const [hx, off, far] of [
    [-5, 0.5, 1],
    [4, 0, 1],
    [-4.4, 0, 0],
    [4.6, 0.5, 0],
  ] as const) {
    const hind = hx < 0;
    const foot = footfall(travel / 6 + off, hx, 6, 0.6, 1.8, moving * (1 - sit));
    if (hind) foot[0] = foot[0] * (1 - sit) + -1 * sit;
    else foot[0] = foot[0] * (1 - sit) + 3.6 * sit;
    const top: [number, number] = hind ? [hip[0] + 0.6, hip[1] - 1] : [chest[0] - 0.4, chest[1] - 1.6];
    parts.push(
      cap(top, [foot[0], foot[1] + 0.7], 1.25, 0.85, 0, far),
      cap([foot[0], foot[1] + 0.7], [foot[0] + 0.9, foot[1] + 0.5], 0.8, 0.7, 1, far),
    );
  }
  parts.push(
    cap(hip, chest, 3.3 + sit * 0.5, 3, 0),
    cap(chest, [head[0] - 1, head[1] - 1], 2.6, 2.2, 0),
    cap([head[0] - 1.6, head[1] + 1.6], [head[0] - 2.2, head[1] + 4], 1.1, 0.3, 0),
    cap([head[0] + 0.8, head[1] + 1.8], [head[0] + 1.2, head[1] + 4.2], 1.1, 0.3, 0),
    ell(head, 2.9, 2.6, 0, 0),
    ell([head[0] + 1.8, head[1] - 0.9], 1.4, 1.1, 0, 1),
    dot([head[0] + 1.5, head[1] + 0.5], 3, 0, 0.6),
    dot([head[0] + 3, head[1] - 0.7], 2, 3, 0.45),
  );
  return parts;
}

function pigeonParts(travel: number, moving: number, peck: number, t: number): Part[] {
  const parts: Part[] = [];
  for (const [off, sh] of [
    [0.5, 1],
    [0, 0],
  ]) {
    const foot = footfall(travel / 4 + off, 0, 4, 0.5, 1.2, moving);
    parts.push(cap([0, 2.6], [foot[0], foot[1] + 0.3], 0.45, 0.4, 3, sh, 1));
  }
  // The head pumps forward with each step.
  const pump = moving * 0.9 * Math.sin(travel * 1.57) + (1 - moving) * 0.1 * Math.sin(t * 2);
  const hx = 3.4 + pump + peck * 1.2,
    hy = 8.4 - peck * 5;
  parts.push(
    cap([-3, 4.6], [-7, 3.6], 1.6, 0.6, 0, 1),
    ell([0, 4.8], 4.4, 3, 0.2 - peck * 0.25, 0),
    cap([2.2, 6], [hx, hy], 1.7, 1.5, 1),
    ell([hx, hy], 1.7, 1.6, 0, 0),
    cap([hx + 1.4, hy - 0.3 - peck * 0.6], [hx + 2.8, hy - 0.6 - peck * 1.4], 0.5, 0.3, 2, 0, 1),
    dot([hx + 0.5, hy + 0.3], 3, 0, 0.5),
  );
  return parts;
}

// The animals step out from behind the taller building at one end of the parapet and leave behind the other.
const CAT: Visitor = {
  chance: 0.7,
  loop: 84,
  baseline: LEDGE,
  route: [
    [3, 46, 'walk'],
    [13, 122, 'walk'],
    [16, 122, 'still'],
    [26, 210, 'walk'],
    [41, 210, 'alert'],
    [72, W - 46, 'walk'],
  ],
};
const PIGEON: Visitor = {
  chance: 0.75,
  loop: 47,
  baseline: LEDGE,
  route: [
    [2, W - 36, 'walk'],
    [12, 372, 'walk'],
    [17, 372, 'graze'],
    [23, 300, 'walk'],
    [29, 300, 'graze'],
    [43, W - 36, 'walk'],
  ],
};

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
  outline = s.outline,
) {
  const o: DrawOpts = {x: Math.round(x), baseline, scale, flip, light: LIGHTS[phase], mats, outline};
  drawAnimal(out, parts, o);
}

/** Puts the still roof back over the two ends of the parapet, so an animal there is behind the building. */
function hideEnds(near: Buf, still: Buf) {
  for (let y = LEDGE - 28; y < LEDGE + 4; y++)
    for (const x of [0, W - END]) {
      const i = (y * W + x) * 4;
      near.set(still.subarray(i, i + END * 4), i);
    }
}

const NO_BOXES = new Float32Array(MAX_ACTORS * 5);
let farKey = '';
let frontKey = '';
/**
 * Paints one frame into the layer buffers: far, middle rank, the roof across the street, front. Returns the
 * layers left as they were: the far one is redone three times a second, the front one when a sparrow moves or
 * the big sign flickers, and the animals' layer is not used (they are painted on the roof they walk on).
 */
export function paintCity(buffers: Buf[], t: number, season: Season, phase: Phase, weather: Weather) {
  const key = season + phase + weather;
  if (cache?.key !== key) cache = {key, s: build(season, phase, weather)};
  const s = cache.s;
  const [far, mid, near, front] = buffers;
  const clear = weather === 'clear';
  const skip = [4];

  // The page sends the same buffers back each tick, so the far and front pictures from last time are in them.
  const nextFar = key + Math.floor(t * 3);
  if (nextFar === farKey) skip.push(0);
  else {
    far.set(s.far);
    if (phase === 'night' && clear) {
      stars(far, t, 120, 150);
      far.set(s.far.subarray(0, W * 4)); // the top row carries on upward, so it stays plain
    }
    // Searchlights raking the smog from somewhere down in the city.
    if (s.glow > 0.3)
      for (const [bx, speed, c] of [
        [140, 0.23, CYAN],
        [318, 0.17, PINK],
        [468, 0.2, CYAN],
      ] as [number, number, RGB][]) {
        const lean = 0.55 * Math.sin(t * speed + bx);
        for (let d = 0; d < 190; d++) {
          const x = bx + lean * d,
            half = 1 + d * 0.035;
          for (let j = -Math.ceil(half); j <= half; j++)
            if (bayer(Math.round(x + j), d) < 0.75)
              tint(far, x + j, BOTTOM - d, c, 0.2 * s.glow * (1 - d / 190) * (1 - Math.abs(j) / (half + 1)));
        }
      }
  }
  farKey = nextFar;

  mid.set(s.mid);
  // Air traffic passes behind the towers: slow lights far off, and two lanes of nearer ones with trails.
  const open = (x: number, y: number) => x >= 0 && x < W && !s.mid[(y * W + Math.round(x)) * 4 + 3];
  for (let i = 0; i < 10; i++) {
    const u = (hash(i * 4.7 + 2) * 640 + t * (7 + hash(i) * 6)) % 640;
    const x = i % 2 ? u - 60 : W + 60 - u,
      y = EYE - 44 + (i % 3) * 9;
    if (open(x, y)) put(mid, x, y, lit(NEON[i % 3], s.glow, [210, 210, 230]));
  }
  for (let i = 0; i < 10; i++) {
    const lane = i % 2,
      dir = lane ? 1 : -1;
    const u = (hash(i * 9.1) * 700 + t * (26 + hash(i * 3.3) * 22)) % 700;
    const x = dir > 0 ? u - 90 : W + 90 - u,
      y = 118 + lane * 28 + Math.round(hash(i * 5.7) * 8);
    const c = NEON[i % 3];
    for (let k = 8; k >= 0; k--)
      if (open(x - dir * k, y))
        put(
          mid,
          x - dir * k,
          y,
          k ? mix(at(SKY[phase], y / EYE), c, (0.2 + 0.6 * s.glow) * (1 - k / 9)) : [255, 255, 255],
        );
  }
  // Two signs flicker; one changes its glyphs now and then.
  sign(mid, s.signs[0], s.glow, hash(Math.floor(t * 9) * 1.3) > 0.12 ? 1 : 0.35);
  sign(mid, s.signs[1], s.glow, 1, Math.floor(t / 4));
  // Warning lights wink on the roof masts.
  TOWERS.forEach(([, x1, top, depth], i) => {
    if (!depth && Math.sin(t * 2.2 + i * 1.7) > 0.3)
      orb(mid, x1 - 4, top - 12, 0, 2 + Math.round(s.glow * 2), [255, 70, 70], [255, 70, 70], 0.6);
  });
  // The elevated train.
  const tn = Math.floor(t / 29),
    tu = (t % 29) / 11;
  if (hash(tn * 3.7 + 1) < 0.8 && tu < 1) {
    const dir = hash(tn * 1.9) < 0.5 ? 1 : -1,
      len = 150;
    const head = dir > 0 ? -10 + tu * (W + len + 20) : W + 10 - tu * (W + len + 20);
    for (let k = 0; k < len; k++) {
      const x = Math.round(head - dir * k);
      if (x < 0 || x >= W) continue;
      const gap = k % 38 >= 36;
      for (let y = 206; y <= 213; y++) {
        if (gap && y < 212) continue;
        const win = !gap && y >= 208 && y <= 210 && k % 38 > 2 && k % 38 < 34 && k % 5 !== 0;
        put(
          mid,
          x,
          y,
          win
            ? lit(AMBER, Math.max(0.5, s.glow), [200, 210, 220])
            : y === 206
              ? [150, 158, 176]
              : y === 212
                ? PINK
                : [70, 76, 100],
        );
      }
    }
    put(mid, head, 209, [255, 255, 255]);
  }
  // Crows by day, bats after dark.
  const wing = grade(hex('#14121e'), phase, 3);
  for (let i = 0; i < 6; i++) {
    const loop = 31 + i * 7,
      u = ((t + i * 7) % loop) / loop;
    if (hash(Math.floor((t + i * 7) / loop) * 2.9 + i) > 0.55) continue;
    const dir = i % 2 ? 1 : -1,
      night = phase === 'night';
    const x = dir > 0 ? -20 + u * (W + 40) : W + 20 - u * (W + 40),
      y = 96 + i * 16 + (night ? 9 * Math.sin(u * 60 + i) : 6 * Math.sin(u * 11 + i));
    bird(mid, x, y, night ? 3 : 4, t * (night ? 16 : 5) + i, wing);
  }

  near.set(s.near);
  // Steam from the vent pipe.
  for (let i = 0; i < 14; i++) {
    const age = (t * 0.3 + i / 14) % 1;
    const cx = 176 + Math.sin(age * 5 + i) * (1 + age * 6) + age * 12,
      cy = 203 - age * 44,
      r = 1 + age * 3.2;
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++)
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r && bayer(x, y) < 1.1 - age * 1.3)
          tint(near, x, y, s.steam, 0.6, true);
  }
  // Mast light, the fan, a string of lamps on summer and winter nights.
  if (Math.sin(t * 3) > 0) orb(near, 283, 163, 1, 3, [255, 80, 80], [255, 80, 80], 0.6);
  const fan = t * 9;
  for (let b = 0; b < 4; b++)
    put(near, 239 + Math.cos(fan + b * 1.57) * 3, 217 + Math.sin(fan + b * 1.57) * 3, [36, 40, 56]);
  if (season === 'summer' || season === 'winter')
    for (let i = 0; i <= 140; i++) {
      const u = i / 140,
        x = 142 + i,
        y = Math.round(188 + 44 * u * (1 - u) - u * 14);
      put(near, x, y, [40, 36, 56]);
      if (i % 9 !== 4) continue;
      const c = NEON[((i / 9) % 3) | 0];
      const on = 0.6 + 0.4 * Math.sin(t * 2 + i);
      const bulb = mix([70, 66, 90], c, (0.5 + 0.5 * s.glow) * on);
      rect(near, x, y + 1, x + 1, y + 2, bulb);
      if (s.glow > 0.5)
        for (let yy = y - 1; yy <= y + 4; yy++)
          for (let xx = x - 2; xx <= x + 3; xx++) tint(near, xx, yy, c, 0.22 * on);
    }
  // Neon reflected in the wet ledge when it rains.
  if (s.wet)
    for (let x = 0; x < W; x++)
      tint(near, x, LEDGE, NEON[Math.floor(noise1(x * 0.06 + t * 0.2) * 3) % 3], 0.35 * (0.5 + 0.5 * s.glow));

  // Pigeons work along the parapet; the cat patrols it and sits a while. Pigeons leave when the cat is about.
  const cat = visit(CAT, 1, t);
  const pig = cat ? null : visit(PIGEON, 2, t);
  if (pig)
    for (let i = 0; i < 3; i++) {
      const p = visit(PIGEON, 2, t, i * 1.3);
      if (!p) continue;
      const st = p.st;
      actor(
        near,
        s,
        phase,
        s.pigeon,
        pigeonParts(Math.abs(st.x), st.moving, st.graze * (0.5 + 0.5 * Math.sin(t * 7 + i * 2)), t),
        st.x - st.dir * i * 12,
        LEDGE,
        1.05,
        st.dir < 0,
      );
    }
  if (cat) {
    const st = cat.st;
    const sit = st.stop === 'alert' ? st.alert : 0;
    actor(
      near,
      s,
      phase,
      s.cats[Math.floor(t / CAT.loop) % s.cats.length],
      catParts(Math.abs(st.x) / 1.3, st.moving, sit, t),
      st.x,
      LEDGE,
      1.3,
      st.dir < 0,
    );
  }
  if (cat || pig) hideEnds(near, s.near);

  // Seasonal drift in the air.
  if (clear && (season === 'spring' || season === 'autumn'))
    for (let i = 0; i < 44; i++) {
      const fall = (t * (6 + hash(i) * 6) + hash(i * 3.1) * H) % H;
      const x = (hash(i * 7.7) * W + fall * 0.4 + 6 * Math.sin(t * 0.8 + i)) % W;
      const c = season === 'spring' ? hex(i % 2 ? '#ffd0dc' : '#ffffff') : hex(i % 2 ? '#f0952e' : '#d4502c');
      put(i % 3 ? near : mid, x, fall, grade(c, phase, 0));
    }
  if (season === 'winter' && clear)
    for (let i = 0; i < 70; i++)
      put(
        i % 3 ? near : mid,
        (hash(i * 1.3) * W + 7 * Math.sin(t * 0.5 + i)) % W,
        (hash(i * 7.7) * H + t * (9 + hash(i) * 9)) % H,
        [255, 255, 255],
      );
  if (season === 'summer' && phase === 'night')
    for (let i = 0; i < 9; i++) {
      // Moths round the mast light.
      const a = t * (2 + hash(i)) + i * 2;
      put(
        near,
        283 + Math.cos(a) * (4 + hash(i) * 6),
        164 + Math.sin(a * 1.3) * (3 + hash(i * 3) * 4),
        [240, 236, 220],
      );
    }

  // Front: the big sign, which stutters now and then, and sparrows on the wire.
  const stutter = hash(Math.floor(t / 7) * 3.1) < 0.6 && t % 7 < 0.6 && hash(Math.floor(t * 12)) < 0.5;
  const birds = [0, 1, 2, 3].map(i =>
    hash(Math.floor(t / 47) * 5.1 + i) > 0.6 ? 0 : Math.sin(t * 0.7 + i * 2) > 0 ? 1 : -1,
  );
  const nextFront = key + stutter + birds.join() + Math.floor(t / 4);
  if (nextFront === frontKey) skip.push(3);
  else {
    front.set(s.front);
    sign(front, s.bigSign, s.glow, stutter ? 0.3 : 1);
    const c = grade(hex('#2a2434'), phase, 3);
    birds.forEach((look, i) => {
      if (!look) return;
      const x = 104 + i * 36 + Math.round(hash(i * 3.3) * 12),
        y = cableRow(CABLES[0], x);
      rect(front, x - 2, y - 4, x + 1, y - 1, c);
      rect(front, x - 1 + look, y - 6, x + look, y - 5, c);
      put(front, x + look * 2, y - 5, c);
      put(front, x - look * 3, y - 2, c);
    });
  }
  frontKey = nextFront;
  return {skip, boxes: NO_BOXES};
}
