/**
 * Neon City scene for the dot-grid window (`?window=dots`): megatowers fading into smog, a canyon of towers
 * with neon signs opening down the middle, searchlights, an elevated train, and the rooftop across the street where a cat and pigeons come and go.
 * The Neon City window is wide and low, so the picture is composed for the middle band of rows.
 */
import type {Phase} from '../../room/RoomFurniture';
import {bird, swayCopy, visit, type Visitor} from './actors';
import {cap, dot, drawAnimal, ell, footfall, type DrawOpts, type Part} from './creatures';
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
  put,
  ramp,
  tint,
  W,
  type Buf,
  type Ramp,
  type RGB,
  type Season,
} from './gfx';
import {at, ball, flat, gradient, LIGHTS, orb, pick, rect, stars, type Stops, type Weather} from './kit';

const LEDGE = 204; // top of the near rooftop's parapet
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
  AMBER: RGB = [255, 192, 84],
  VIOLET: RGB = [184, 116, 255],
  GREEN: RGB = [124, 255, 164];
const NEON = [PINK, CYAN, AMBER, VIOLET, GREEN];
/** Mid towers: left edge, right edge, roof row, and whether it takes the second wall colour. */
const BLOCKS: [number, number, number, boolean][] = [
  [-4, 30, 96, false],
  [34, 58, 126, true],
  [62, 80, 152, false],
  [164, 200, 88, false],
  [204, 226, 124, true],
  [228, 252, 72, false],
];
const CROWN: Record<Season, string[]> = {
  spring: ['#ffd6e6', '#f6a8c8', '#d87ca8', '#a85884'],
  summer: ['#a8dc7c', '#6cb858', '#448c4c', '#2c6444'],
  autumn: ['#ffc45c', '#f08c34', '#c45c2c', '#883c2c'],
  winter: ['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'],
};

type Sign = {x: number; y: number; w: number; h: number; c: RGB; seed: number};
type Scenery = {
  far: Buf;
  mid: Buf;
  near: Buf;
  front: Buf;
  frontSway: Uint8Array;
  /** How strongly lights show: pale by day, full after dark. */
  glow: number;
  signs: Sign[];
  cats: Ramp[][];
  pigeon: Ramp[];
  outline: RGB;
  steam: RGB;
  wet: boolean;
};
let cache: {key: string; s: Scenery} | null = null;

/** A light's colour for the time of day: washed out in daylight. */
const lit = (c: RGB, glow: number, under: RGB): RGB => mix(under, c, 0.35 + 0.65 * glow);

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
) {
  for (let y = top; y < H; y++)
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      const side = light[0] > 0 ? u : 1 - u;
      put(buf, x, y, pick(body, 0.55 - side * 0.3 + clamp((y - top) / 260) * 0.3, x, y, 0.2));
    }
  rect(buf, x0, top, x1, top, body[0]);
  // Windows: a regular grid, some lit.
  const chance = 0.12 + glow * 0.36;
  for (let y = top + step; y < H - 2; y += step + 1)
    for (let x = x0 + 2; x <= x1 - step + 1; x += step + 1) {
      const h = hash(x * 7.1 + y * 3.3 + seed);
      const on = h < chance;
      const c = on
        ? lit(NEON[Math.floor(hash(x + y * 9 + seed) * 3)], glow, body[0])
        : h > 0.8
          ? body[3]
          : null;
      if (c) for (let j = 0; j < step - 1; j++) for (let i = 0; i < step - 1; i++) put(buf, x + i, y + j, c);
    }
}

/** Sign board: dark backing, a bright border and rows of made-up glyphs. `on` dims it for flicker. */
function sign(buf: Buf, sg: Sign, glow: number, on: number, tick = 0) {
  const c = mix([30, 24, 48], sg.c, (0.4 + 0.6 * glow) * on);
  rect(buf, sg.x, sg.y, sg.x + sg.w, sg.y + sg.h, [22, 18, 38]);
  for (let x = sg.x; x <= sg.x + sg.w; x++) {
    put(buf, x, sg.y, c);
    put(buf, x, sg.y + sg.h, c);
  }
  for (let y = sg.y; y <= sg.y + sg.h; y++) {
    put(buf, sg.x, y, c);
    put(buf, sg.x + sg.w, y, c);
  }
  const vertical = sg.h > sg.w;
  for (let g = 0; g < Math.floor(((vertical ? sg.h : sg.w) - 2) / 6); g++) {
    const gx = sg.x + 2 + (vertical ? Math.floor((sg.w - 5) / 2) : g * 6),
      gy = sg.y + 2 + (vertical ? g * 6 : Math.floor((sg.h - 5) / 2));
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 4; i++)
        if (hash(sg.seed + g * 13 + i * 3 + j * 7 + tick) > 0.48) put(buf, gx + i, gy + j, c);
  }
  // Halo.
  if (glow * on > 0.3)
    for (let y = sg.y - 4; y <= sg.y + sg.h + 4; y++)
      for (let x = sg.x - 4; x <= sg.x + sg.w + 4; x++) {
        const d = Math.max(sg.x - x, x - sg.x - sg.w, sg.y - y, y - sg.y - sg.h);
        if (d > 0 && bayer(x, y) < 0.9 - d * 0.2) tint(buf, x, y, sg.c, 0.3 * glow * on);
      }
}

function build(season: Season, phase: Phase, weather: Weather): Scenery {
  const far = newBuf(),
    mid = newBuf(),
    near = newBuf(),
    front = newBuf(),
    frontSway = new Uint8Array(W * H);
  const light = LIGHTS[phase],
    grey = weather !== 'clear',
    snowy = weather === 'snow' || season === 'winter';
  const glow = phase === 'night' ? 1 : phase === 'dusk' ? 0.8 : grey ? 0.45 : 0.15;
  const haze = at(SKY[phase], 0.85);

  gradient(far, SKY[phase], 50, 190);
  if (grey)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) tint(far, x, y, grade(hex('#6c7484'), phase), 0.55);
  else
    orb(
      far,
      phase === 'day' ? 70 : 176,
      phase === 'dusk' ? 150 : 112,
      phase === 'day' ? 9 : 19,
      phase === 'day' ? 40 : 52,
      hex(phase === 'night' ? '#ffe4f4' : phase === 'dusk' ? '#ffd08c' : '#fff8e0'),
      phase === 'night' ? PINK : phase === 'dusk' ? [255, 140, 110] : [255, 240, 210],
      0.6,
    );
  // Megatowers at the edge of sight: so tall their tops leave the window, nearly lost in the smog.
  const megaBody = ramp(['#9c9cc4', '#7c7cac', '#5c5c90', '#444474'], phase, 0.78, haze);
  const megas: [number, number, number][] = [
    [-2, 16, 70],
    [52, 70, 92],
    [100, 128, 40],
    [166, 186, 84],
    [214, 242, 58],
  ];
  megas.forEach(([x0, x1, top], i) => {
    tower(far, x0, x1, top, megaBody, i * 41 + 3, glow * 0.45, 2, light);
    // A seam of light up each one, and a lit band near the top.
    for (let y = top + 4; y < H; y++) if (y % 3) tint(far, (x0 + x1) >> 1, y, NEON[i % 2], 0.2 + 0.35 * glow);
    for (let x = x0 + 1; x < x1; x++)
      tint(far, x, top + 10 + (i % 3) * 6, NEON[(i + 1) % 2], 0.25 + 0.45 * glow);
  });
  // Sky-bridges strung between them.
  for (const [x0, x1, y] of [
    [128, 166, 112],
    [70, 100, 140],
    [186, 214, 150],
  ]) {
    rect(far, x0, y, x1, y + 1, megaBody[2]);
    for (let x = x0 + 2; x < x1; x += 3) put(far, x, y + 1, lit(AMBER, glow, megaBody[0]));
  }
  // Smog between the megatowers and the nearer skyline.
  for (let y = 96; y < H; y++) for (let x = 0; x < W; x++) tint(far, x, y, haze, clamp((y - 96) / 90) * 0.5);
  // Far skyline, pale with haze.
  const farBody = ramp(['#9c9cc4', '#7c7cac', '#5c5c90', '#444474'], phase, 0.5, haze);
  for (let i = 0, x = -6; x < W; i++) {
    const w = 9 + Math.floor(hash(i * 3.1) * 14),
      top = 132 + Math.floor(hash(i * 7.7) * 44);
    tower(far, x, x + w, top, farBody, i * 31, glow * 0.8, 2, light);
    if (hash(i * 5.3) > 0.6) line(far, x + w / 2, top, x + w / 2, top - 6 - hash(i) * 10, farBody[2]);
    x += w + 1 + Math.floor(hash(i * 2.2) * 3);
  }
  // The glow of the streets far below, rising through the haze.
  const street = phase === 'day' ? haze : mix(PINK, AMBER, phase === 'dusk' ? 0.6 : 0.25);
  for (let y = 150; y < H; y++)
    for (let x = 0; x < W; x++)
      if (bayer(x, y) < clamp((y - 150) / 70) * 1.4) tint(far, x, y, street, 0.2 + 0.3 * glow);

  // Mid towers with signs.
  const body = ramp(['#747c9c', '#545c7c', '#3a4260', '#262c46'], phase);
  const body2 = ramp(['#84748c', '#64546c', '#463a52', '#2e263a'], phase);
  const signs: Sign[] = [];
  // They stand in two banks with a canyon between, so the eye runs down the middle into the distance.
  BLOCKS.forEach(([x0, x1, top, alt], i) => {
    const b = alt ? body2 : body;
    tower(mid, x0, x1, top, b, i * 17 + 5, glow, 3, light);
    // Roof plant: tanks, masts, a ledge.
    rect(mid, x0 - 1, top - 1, x1 + 1, top, b[1]);
    rect(mid, x0 + 3, top - 5, x0 + 8, top - 2, b[2]);
    line(mid, x1 - 4, top - 1, x1 - 4, top - 12, b[2]);
    // A neon strip down the corner that faces the canyon.
    const edge = x1 < 124 ? x1 : x0;
    for (let y = top + 2; y < top + 70; y++)
      tint(mid, edge, y, NEON[i % 5], (0.25 + 0.6 * glow) * (1 - (y - top) / 70));
  });
  signs.push(
    {x: 8, y: 112, w: 8, h: 40, c: PINK, seed: 3},
    {x: 40, y: 146, w: 18, h: 9, c: AMBER, seed: 9},
    {x: 208, y: 138, w: 8, h: 34, c: GREEN, seed: 15},
    {x: 232, y: 92, w: 16, h: 9, c: VIOLET, seed: 21},
    {x: 68, y: 162, w: 8, h: 28, c: CYAN, seed: 27},
    {x: 166, y: 100, w: 9, h: 52, c: CYAN, seed: 33},
    {x: 180, y: 112, w: 18, h: 9, c: PINK, seed: 39},
  );
  for (const sg of signs.slice(2)) sign(mid, sg, glow, 1);
  // Street glow climbing the feet of the towers.
  for (let y = 160; y < H; y++)
    for (let x = 0; x < W; x++)
      if (bayer(x, y) < clamp((y - 160) / 60)) tint(mid, x, y, street, 0.12 + 0.3 * glow);
  // Elevated rail on pylons.
  const steel = ramp(['#8c94a8', '#687088', '#4a5068', '#30364c'], phase);
  rect(mid, 0, 190, W - 1, 191, steel[1]);
  rect(mid, 0, 192, W - 1, 193, steel[3]);
  for (let x = 14; x < W; x += 46) rect(mid, x, 194, x + 2, H - 1, steel[2]);

  // Near: the rooftop across the street. Things on the roof first, then the parapet in front of them.
  const wood = ramp(['#b08c6c', '#8c6c54', '#684c40', '#463430'], phase);
  const metal = ramp(['#b4bcc8', '#8c94a4', '#666e80', '#444a5c'], phase);
  const snow = ramp(['#ffffff', '#e6eef7', '#c2d3e8', '#9bb1d0'], phase);
  // Water tank.
  for (const x of [22, 44]) line(near, x, LEDGE, x, 184, metal[3]);
  line(near, 22, 200, 44, 188, metal[3]);
  for (let y = 158; y <= 184; y++)
    for (let x = 18; x <= 48; x++)
      put(
        near,
        x,
        y,
        pick(
          wood,
          0.25 + ((x - 18) / 30) * (light[0] > 0 ? -0.4 : 0.4) + 0.25 + ((x - 18) % 4 === 0 ? 0.25 : 0),
          x,
          y,
          0.2,
        ),
      );
  for (const y of [163, 178]) rect(near, 18, y, 48, y, metal[2]);
  for (let j = 0; j < 8; j++)
    rect(
      near,
      18 + j * 1.9,
      157 - j,
      48 - j * 1.9,
      157 - j,
      snowy ? snow[j > 5 ? 0 : 1] : metal[j > 5 ? 1 : 2],
    );
  // Air conditioner.
  rect(near, 66, 190, 90, LEDGE, metal[1]);
  rect(near, 66, 190, 90, 190, snowy ? snow[0] : metal[0]);
  for (let y = 193; y < LEDGE; y += 2) rect(near, 80, y, 88, y, metal[3]);
  // Mast.
  line(near, 122, LEDGE, 122, 150, metal[2]);
  line(near, 117, 160, 127, 160, metal[2]);
  line(near, 119, 168, 125, 168, metal[2]);
  // Planter with a tree.
  rect(near, 184, 196, 216, LEDGE, wood[2]);
  rect(near, 184, 196, 216, 196, wood[0]);
  const trunk = ramp(['#8c6c58', '#6c5044', '#4c3836', '#30242a'], phase);
  for (let y = 172; y < 196; y++) {
    put(near, 199, y, trunk[1]);
    put(near, 200, y, trunk[2]);
  }
  const crown = ramp(CROWN[snowy ? 'winter' : season], phase);
  if (season === 'winter')
    for (let b = 0; b < 8; b++) {
      const a = -1.57 + (b - 3.5) * 0.4,
        len = 9 + hash(b) * 9;
      line(near, 199, 178, 199 + Math.cos(a) * len, 178 + Math.sin(a) * len, trunk[2]);
      ball(near, 199 + Math.cos(a) * len, 177 + Math.sin(a) * len, 2.6, 1.4, crown, light);
    }
  else
    for (const [dx, dy, r] of [
      [-9, 0, 8],
      [9, -1, 8],
      [0, -3, 10],
      [-4, -10, 7],
      [5, -11, 7],
    ])
      ball(near, 199 + dx, 168 + dy, r, r * 0.9, crown, light);
  // Parapet and the wall below it.
  const brick = ramp(['#a47470', '#805658', '#5c3e48', '#3e2a38'], phase);
  const stone = ramp(['#ccc8cc', '#a4a0a8', '#7c7884', '#585460'], phase);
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
  // A lit window in the wall.
  rect(near, 88, 214, 108, H - 1, stone[3]);
  rect(near, 90, 216, 106, H - 1, lit(AMBER, glow, brick[1]));
  line(near, 98, 216, 98, H - 1, stone[3]);
  if (grey || snowy)
    for (let x = 0; x < W; x++)
      if (hash(x * 1.9) > 0.5) put(near, x, LEDGE + 3 + Math.floor(hash(x) * 3), snowy ? snow[1] : stone[0]);

  // Front: cables sagging across the view.
  const cable = grade(hex('#1c1828'), phase, 3);
  for (const [y0, sag] of [
    [84, 16],
    [98, 9],
  ])
    for (let x = 0; x < W; x++) {
      const y = Math.round(y0 + sag * 4 * (x / W) * (1 - x / W) + (y0 > 90 ? x * 0.05 : 0));
      put(front, x, y, cable);
      frontSway[y * W + x] = 0;
    }
  return {
    far,
    mid,
    near,
    front,
    frontSway,
    glow,
    signs,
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

const CAT: Visitor = {
  chance: 0.7,
  loop: 61,
  baseline: LEDGE,
  route: [
    [3, -16, 'walk'],
    [14, 60, 'walk'],
    [17, 60, 'still'],
    [26, 146, 'walk'],
    [41, 146, 'alert'],
    [54, 266, 'walk'],
  ],
};
const PIGEON: Visitor = {
  chance: 0.75,
  loop: 37,
  baseline: LEDGE,
  route: [
    [2, 264, 'walk'],
    [9, 226, 'walk'],
    [14, 226, 'graze'],
    [19, 176, 'walk'],
    [25, 176, 'graze'],
    [33, 150, 'walk'],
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

/** Paints one frame into the four layer buffers. */
export function paintCity(buffers: Buf[], t: number, season: Season, phase: Phase, weather: Weather) {
  const key = season + phase + weather;
  if (cache?.key !== key) cache = {key, s: build(season, phase, weather)};
  const s = cache.s;
  const [far, mid, near, front] = buffers;
  const clear = weather === 'clear';

  far.set(s.far);
  if (phase === 'night' && clear) stars(far, t, 60, 110);
  // Searchlights raking the smog from somewhere down in the city.
  if (s.glow > 0.3)
    for (const [bx, speed, c] of [
      [36, 0.23, CYAN],
      [150, 0.17, PINK],
    ] as [number, number, RGB][]) {
      const lean = 0.55 * Math.sin(t * speed + bx);
      for (let d = 0; d < 150; d++) {
        const x = bx + lean * d,
          half = 1 + d * 0.035;
        for (let j = -Math.ceil(half); j <= half; j++)
          if (bayer(Math.round(x + j), H - d) < 0.75)
            tint(far, x + j, 232 - d, c, 0.2 * s.glow * (1 - d / 150) * (1 - Math.abs(j) / (half + 1)));
      }
    }
  // Air traffic: two near lanes, and a far one threading the canyon.
  for (let i = 0; i < 6; i++) {
    const u = (hash(i * 4.7 + 2) * 300 + t * (7 + hash(i) * 6)) % 300;
    put(far, i % 2 ? u - 20 : W + 20 - u, 150 + (i % 3) * 7, lit(NEON[i % 3], s.glow, [210, 210, 230]));
  }
  for (let i = 0; i < 7; i++) {
    const lane = i % 2,
      speed = 26 + hash(i * 3.3) * 22,
      dir = lane ? 1 : -1;
    const u = (hash(i * 9.1) * 400 + t * speed) % 400;
    const x = dir > 0 ? u - 60 : W + 60 - u,
      y = 108 + lane * 22 + Math.round(hash(i * 5.7) * 8);
    const c = NEON[i % 3];
    for (let k = 1; k < 9; k++) tint(far, x - dir * k, y, c, (0.2 + 0.6 * s.glow) * (1 - k / 9), true);
    put(far, x, y, [255, 255, 255]);
    put(far, x - dir, y, lit(c, s.glow, [200, 200, 220]));
  }
  // Crows by day, bats after dark.
  const wing = grade(hex('#14121e'), phase, 3);
  for (let i = 0; i < 5; i++) {
    const loop = 19 + i * 6,
      u = ((t + i * 7) % loop) / loop;
    if (hash(Math.floor((t + i * 7) / loop) * 2.9 + i) > 0.55) continue;
    const dir = i % 2 ? 1 : -1,
      night = phase === 'night';
    const x = dir > 0 ? -20 + u * (W + 40) : W + 20 - u * (W + 40),
      y = 84 + i * 12 + (night ? 9 * Math.sin(u * 40 + i) : 6 * Math.sin(u * 7 + i));
    bird(far, x, y, night ? 3 : 4, t * (night ? 16 : 5) + i, wing);
  }

  mid.set(s.mid);
  // Two signs flicker; one changes its glyphs now and then.
  sign(mid, s.signs[0], s.glow, hash(Math.floor(t * 9) * 1.3) > 0.12 ? 1 : 0.35);
  sign(mid, s.signs[1], s.glow, 1, Math.floor(t / 4));
  // Warning lights wink on the roof masts.
  BLOCKS.forEach(([, x1, top], i) => {
    if (Math.sin(t * 2.2 + i * 1.7) > 0.3)
      orb(mid, x1 - 4, top - 12, 0, 2 + Math.round(s.glow * 2), [255, 70, 70], [255, 70, 70], 0.6);
  });
  // The elevated train.
  const tn = Math.floor(t / 29),
    tu = (t % 29) / 7;
  if (hash(tn * 3.7 + 1) < 0.8 && tu < 1) {
    const dir = hash(tn * 1.9) < 0.5 ? 1 : -1,
      len = 150;
    const head = dir > 0 ? -10 + tu * (W + len + 20) : W + 10 - tu * (W + len + 20);
    for (let k = 0; k < len; k++) {
      const x = Math.round(head - dir * k);
      if (x < 0 || x >= W) continue;
      const gap = k % 38 >= 36;
      for (let y = 182; y <= 189; y++) {
        if (gap && y < 188) continue;
        const win = !gap && y >= 184 && y <= 186 && k % 38 > 2 && k % 38 < 34 && k % 5 !== 0;
        put(
          mid,
          x,
          y,
          win
            ? lit(AMBER, Math.max(0.5, s.glow), [200, 210, 220])
            : y === 182
              ? [150, 158, 176]
              : y === 188
                ? PINK
                : [70, 76, 100],
        );
      }
    }
    put(mid, head, 185, [255, 255, 255]);
  }
  // Steam from a roof vent.
  for (let i = 0; i < 14; i++) {
    const age = (t * 0.35 + i / 14) % 1;
    const x = 52 + Math.sin(age * 5 + i) * (2 + age * 7) + age * 10,
      y = 130 - age * 40,
      r = 2 + age * 5;
    for (let yy = -r; yy <= r; yy++)
      for (let xx = -r; xx <= r; xx++)
        if (xx * xx + yy * yy <= r * r) tint(mid, x + xx, y + yy, s.steam, 0.2 * (1 - age));
  }

  near.set(s.near);
  // Mast light, the fan, a string of lamps on summer nights.
  if (Math.sin(t * 3) > 0) orb(near, 122, 149, 1, 3, [255, 80, 80], [255, 80, 80], 0.6);
  const fan = t * 9;
  for (let b = 0; b < 4; b++)
    put(near, 73 + Math.cos(fan + b * 1.57) * 3, 197 + Math.sin(fan + b * 1.57) * 3, [36, 40, 56]);
  if (season === 'summer' || season === 'winter')
    for (let i = 0; i <= 150; i++) {
      const u = i / 150,
        x = 48 + i,
        y = Math.round(158 + 44 * u * (1 - u) + (u > 0.5 ? (u - 0.5) * 24 : 0));
      put(near, x, y, [40, 36, 56]);
      if (i % 9 !== 4) continue;
      const c = NEON[((i / 9) % 5) | 0];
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
      tint(near, x, LEDGE, NEON[Math.floor(noise1(x * 0.06 + t * 0.2) * 5) % 5], 0.35 * (0.5 + 0.5 * s.glow));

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

  swayCopy(front, s.front, s.frontSway, t, 0);
  // Sparrows on the wire; seasonal drift in the air.
  for (let i = 0; i < 4; i++) {
    if (hash(Math.floor(t / 47) * 5.1 + i) > 0.6) continue;
    const x = 60 + i * 34 + Math.round(hash(i * 3.3) * 12),
      y = Math.round(84 + 64 * (x / W) * (1 - x / W));
    const c = grade(hex('#2a2434'), phase, 3);
    rect(front, x - 2, y - 4, x + 1, y - 1, c);
    const look = Math.sin(t * 0.7 + i * 2) > 0 ? 1 : -1;
    rect(front, x - 1 + look, y - 6, x + look, y - 5, c);
    put(front, x + look * 2, y - 5, c);
    put(front, x - look * 3, y - 2, c);
  }
  if (clear && (season === 'spring' || season === 'autumn'))
    for (let i = 0; i < 26; i++) {
      const fall = (t * (6 + hash(i) * 6) + hash(i * 3.1) * H) % H;
      const x = (hash(i * 7.7) * W + fall * 0.4 + 6 * Math.sin(t * 0.8 + i)) % W;
      const c = season === 'spring' ? hex(i % 2 ? '#ffd0dc' : '#ffffff') : hex(i % 2 ? '#f0952e' : '#d4502c');
      put(i % 3 ? near : front, x, fall, grade(c, phase, 0));
    }
  if (season === 'winter' && clear)
    for (let i = 0; i < 40; i++)
      put(
        i % 3 ? near : front,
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
        122 + Math.cos(a) * (4 + hash(i) * 6),
        150 + Math.sin(a * 1.3) * (3 + hash(i * 3) * 4),
        [240, 236, 220],
      );
    }
}
