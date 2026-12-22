/**
 * Sky Castle scene for the dot-grid window (`?window=dots`): floating islands above a sea of cloud, a far
 * castle, waterfalls, and the animals of the high air. The Sky Castle window is round, so the picture is
 * composed for a circle in the middle of the canvas (see DotGridWindow).
 */
import type {Phase} from '../../room/RoomFurniture';
import {bird, swayCopy, visit, type Visitor} from './actors';
import {cap, deerParts, drawAnimal, groundShadow, type DrawOpts, type Part} from './creatures';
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
  stag: Ramp[];
  whale: Ramp[];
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

function castle(buf: Buf, cx: number, base: number, k: Tools, haze: RGB, lit: boolean) {
  const stone = ramp(['#f4f0ff', '#d8d4ec', '#b0acd0', '#8884b0'], k.phase, 0.45, haze);
  const roof = ramp(['#8cb4f0', '#648cd4', '#4868b0', '#34488c'], k.phase, 0.4, haze);
  const glow: RGB = [255, 226, 150];
  const towers: [number, number, number][] = [
    [-22, 5, 26],
    [-12, 7, 40],
    [0, 9, 58],
    [12, 6, 36],
    [21, 5, 24],
  ];
  rect(buf, cx - 26, base - 16, cx + 26, base, stone[2]);
  for (let x = cx - 26; x <= cx + 26; x++) {
    if ((x - cx + 26) % 4 < 2) put(buf, x, base - 17, stone[2]);
    put(buf, x, base - 16, stone[1]);
  }
  for (const [dx, w, h] of towers) {
    const x0 = cx + dx - w / 2;
    for (let y = base - h; y <= base; y++)
      for (let x = Math.round(x0); x < x0 + w; x++)
        put(
          buf,
          x,
          y,
          stone[(x - x0) / w < 0.4 === k.light[0] < 0 ? 0 : (x - x0) / w > 0.75 === k.light[0] < 0 ? 2 : 1],
        );
    // Conical roof with a pennant.
    const rh = w * 1.5;
    for (let j = 0; j < rh; j++) {
      const hw = ((w / 2 + 1) * (j + 1)) / rh;
      for (let x = Math.round(cx + dx - hw); x <= cx + dx + hw; x++)
        put(buf, x, base - h - rh + j, roof[x < cx + dx === k.light[0] < 0 ? 0 : 2]);
    }
    line(buf, cx + dx, base - h - rh, cx + dx, base - h - rh - 4, stone[3]);
    put(buf, cx + dx + 1, base - h - rh - 4, grade(hex('#ff8c8c'), k.phase));
    put(buf, cx + dx + 2, base - h - rh - 3, grade(hex('#ff8c8c'), k.phase));
    for (let y = base - h + 5; y < base - 4; y += 7)
      if (hash(dx * 3 + y) > 0.3) {
        put(buf, cx + dx, y, lit ? glow : stone[3]);
        put(buf, cx + dx, y + 1, lit ? glow : stone[3]);
      }
  }
  rect(buf, cx - 3, base - 8, cx + 2, base, stone[3]);
  if (lit) rect(buf, cx - 2, base - 6, cx + 1, base, glow);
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
  island(far, 150, 178, 40, 34, 7, farK);
  castle(far, 150, 178, k, haze, phase !== 'day');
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

  // Near: the cloud sea, and the grassy ledge the stag visits.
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
    stag: [
      ramp(['#fff0cc', '#ecc890', '#c49868', '#90684c'], phase),
      ramp(['#ffffff', '#f8f0e4', '#e0d0c0', '#bca898'], phase),
      ramp(['#6c6478', '#4c4658', '#34303e', '#221e2a'], phase),
      phase === 'day'
        ? ramp(['#fff0b0', '#f0d078', '#c8a050', '#987838'], phase)
        : [
            [255, 236, 170],
            [255, 226, 150],
            [236, 196, 120],
            [200, 160, 96],
          ],
    ],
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

const STAG: Visitor = {
  chance: 0.75,
  loop: 70,
  baseline: 224,
  oneSided: true,
  route: [
    [3, 270, 'walk'],
    [12, 164, 'walk'],
    [24, 164, 'graze'],
    [29, 126, 'walk'],
    [36, 126, 'alert'],
    [50, 270, 'walk'],
  ],
};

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
  const stag = visit(STAG, 1, t);
  if (stag) {
    const st = stag.st,
      scale = 0.8;
    const o: DrawOpts = {
      x: Math.round(st.x),
      baseline: stag.baseline,
      scale,
      flip: st.dir < 0,
      light,
      mats: s.stag,
      outline: s.outline,
    };
    groundShadow(near, st.x, stag.baseline, 18 * scale, light);
    drawAnimal(
      near,
      deerParts({travel: Math.abs(st.x) / scale, moving: st.moving, graze: st.graze, t, seed: 1}, 'buck'),
      o,
    );
  }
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
  if (clear && phase !== 'day')
    for (let i = 0; i < 16; i++) {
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
