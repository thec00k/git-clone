/**
 * Animals for the Woodland dot-grid scene. Each is a small jointed figure (capsules and ellipses) posed from
 * the clock and drawn as shaded pixels, so walk cycles, grazing and ear flicks are smooth instead of two-frame flips.
 */
import {bayer, clamp, put, tint, type Buf, type Ramp, type RGB} from './gfx';

/** Body part in the animal's own space: x forward, y up from the ground, in dots at scale 1. */
export type Part = {
  ellipse?: boolean;
  /** Capsule from a to b with radii ra, rb. For an ellipse: centre a, radii ra, rb, and b[0] is its tilt. */
  a: [number, number];
  b: [number, number];
  ra: number;
  rb: number;
  mat: number;
  /** Tone shift: far-side limbs are a step darker. */
  shift?: number;
  /** Fixed tone, ignoring the light (eyes, hooves, noses). */
  flat?: number;
};
export const cap = (
  a: [number, number],
  b: [number, number],
  ra: number,
  rb: number,
  mat: number,
  shift = 0,
  flat?: number,
): Part => ({a, b, ra, rb, mat, shift, flat});
export const ell = (
  c: [number, number],
  rx: number,
  ry: number,
  tilt: number,
  mat: number,
  shift = 0,
  flat?: number,
): Part => ({ellipse: true, a: c, b: [tilt, 0], ra: rx, rb: ry, mat, shift, flat});
export const dot = (p: [number, number], mat: number, tone: number, r = 0.55): Part =>
  cap(p, p, r, r, mat, 0, tone);

export type DrawOpts = {
  x: number;
  baseline: number;
  scale: number;
  /** Facing left when true. */
  flip: boolean;
  light: readonly [number, number];
  mats: Ramp[];
  /** Thin dark edge so the animal reads against the meadow. */
  outline: RGB;
};

const SCRATCH_W = 150,
  SCRATCH_H = 110;
const scratch = new Int16Array(SCRATCH_W * SCRATCH_H);

function draw(buf: Buf, parts: Part[], o: DrawOpts) {
  const sx = o.flip ? -o.scale : o.scale;
  // Bounds in canvas dots.
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9,
    y1 = -1e9;
  const T = parts.map(p => {
    const ax = o.x + p.a[0] * sx,
      ay = o.baseline - p.a[1] * o.scale;
    const ra = p.ra * o.scale,
      rb = p.rb * o.scale;
    if (p.ellipse) {
      const r = Math.max(ra, rb);
      x0 = Math.min(x0, ax - r);
      x1 = Math.max(x1, ax + r);
      y0 = Math.min(y0, ay - r);
      y1 = Math.max(y1, ay + r);
      // Tilt is counter-clockwise in animal space; canvas y points down and a flip mirrors x.
      return {p, ax, ay, bx: Math.cos(p.b[0]) * (o.flip ? -1 : 1), by: -Math.sin(p.b[0]), ra, rb};
    }
    const bx = o.x + p.b[0] * sx,
      by = o.baseline - p.b[1] * o.scale;
    const r = Math.max(ra, rb);
    x0 = Math.min(x0, ax - r, bx - r);
    x1 = Math.max(x1, ax + r, bx + r);
    y0 = Math.min(y0, ay - r, by - r);
    y1 = Math.max(y1, ay + r, by + r);
    return {p, ax, ay, bx, by, ra, rb};
  });
  x0 = Math.floor(x0) - 1;
  y0 = Math.floor(y0) - 1;
  const w = Math.min(SCRATCH_W, Math.ceil(x1) - x0 + 3),
    h = Math.min(SCRATCH_H, Math.ceil(y1) - y0 + 3);
  scratch.fill(-1, 0, w * h);
  for (const t of T) {
    const r = Math.max(t.ra, t.rb);
    const px0 = Math.max(0, Math.floor(Math.min(t.ax, t.p.ellipse ? t.ax : t.bx) - r) - x0),
      px1 = Math.min(w - 1, Math.ceil(Math.max(t.ax, t.p.ellipse ? t.ax : t.bx) + r) - x0);
    const py0 = Math.max(0, Math.floor(Math.min(t.ay, t.p.ellipse ? t.ay : t.by) - r) - y0),
      py1 = Math.min(h - 1, Math.ceil(Math.max(t.ay, t.p.ellipse ? t.ay : t.by) + r) - y0);
    const dx = t.bx - t.ax,
      dy = t.by - t.ay;
    const len2 = dx * dx + dy * dy;
    for (let py = py0; py <= py1; py++)
      for (let px = px0; px <= px1; px++) {
        const cx = px + x0,
          cy = py + y0;
        let nx: number, ny: number;
        if (t.p.ellipse) {
          const rx = cx - t.ax,
            ry = cy - t.ay;
          const lx = (rx * t.bx + ry * t.by) / t.ra,
            ly = (-rx * t.by + ry * t.bx) / t.rb;
          if (lx * lx + ly * ly > 1) continue;
          nx = lx * t.bx - ly * t.by;
          ny = lx * t.by + ly * t.bx;
        } else {
          const k = len2 ? clamp(((cx - t.ax) * dx + (cy - t.ay) * dy) / len2) : 0;
          const r2 = t.ra + (t.rb - t.ra) * k;
          const qx = cx - (t.ax + dx * k),
            qy = cy - (t.ay + dy * k);
          const d = Math.hypot(qx, qy);
          if (d > r2) continue;
          nx = qx / Math.max(r2, 0.75);
          ny = qy / Math.max(r2, 0.75);
        }
        let tone: number;
        if (t.p.flat !== undefined) tone = t.p.flat;
        else {
          // Tone boundaries are dithered a touch, which reads as fur instead of plastic.
          const lam = nx * o.light[0] + ny * o.light[1] + (bayer(px + x0, py + y0) - 0.5) * 0.22;
          tone = (lam > 0.34 ? 0 : lam > -0.2 ? 1 : lam > -0.66 ? 2 : 3) + (t.p.shift ?? 0);
        }
        scratch[py * w + px] = t.p.mat * 4 + clamp(tone, 0, 3);
      }
  }
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const v = scratch[py * w + px];
      if (v >= 0) put(buf, px + x0, py + y0, o.mats[v >> 2][v & 3]);
      else if (
        (px > 0 && scratch[py * w + px - 1] >= 0) ||
        (px < w - 1 && scratch[py * w + px + 1] >= 0) ||
        (py > 0 && scratch[(py - 1) * w + px] >= 0) ||
        (py < h - 1 && scratch[(py + 1) * w + px] >= 0)
      )
        tint(buf, px + x0, py + y0, o.outline, 0.62);
    }
}

/** Soft shadow on the ground under an animal, pushed away from the light. */
export function groundShadow(
  buf: Buf,
  x: number,
  baseline: number,
  halfLen: number,
  light: readonly [number, number],
) {
  const reach = light[1] > -0.6 ? 2.2 : 1; // a low sun throws it long
  const cx = x - Math.sign(light[0]) * halfLen * 0.35 * reach;
  const rx = halfLen * (0.9 + 0.3 * reach),
    ry = Math.max(1.2, halfLen * 0.16);
  for (let y = Math.floor(-ry); y <= ry; y++)
    for (let dx = Math.floor(-rx); dx <= rx; dx++)
      if ((dx / rx) ** 2 + (y / ry) ** 2 <= 1) tint(buf, cx + dx, baseline + 1 + y, [8, 14, 40], 0.3);
}

/** Two-bone leg: the joint between hip and foot, bending toward `bend` (+1 forward, -1 back). */
export function knee(
  hip: [number, number],
  foot: [number, number],
  l1: number,
  l2: number,
  bend: number,
): [number, number] {
  const dx = foot[0] - hip[0],
    dy = foot[1] - hip[1];
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const hgt = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d,
    uy = dy / d;
  // The perpendicular whose x points along `bend`.
  let px = -uy,
    py = ux;
  if (px * bend < 0) {
    px = -px;
    py = -py;
  }
  return [hip[0] + ux * a + px * hgt, hip[1] + uy * a + py * hgt];
}

/** Foot position through one stride: planted and sliding back, then lifted and swung forward. */
export function footfall(
  phase: number,
  hipX: number,
  stride: number,
  duty: number,
  lift: number,
  moving: number,
): [number, number] {
  const f = phase - Math.floor(phase);
  if (f < duty) return [hipX + moving * stride * (0.5 - f / duty), 0];
  const u = (f - duty) / (1 - duty);
  return [hipX + moving * stride * (-0.5 + u), moving * lift * Math.sin(Math.PI * u)];
}

export type Pose = {
  /** Distance walked, in dots at scale 1: drives the gait so feet do not slide. */
  travel: number;
  /** 1 walking, 0 standing; in between while starting and stopping. */
  moving: number;
  /** 0 head up .. 1 head down to the grass. */
  graze: number;
  /** Clock, for ear and tail flicks and breathing. */
  t: number;
  seed: number;
};

const MAT = {coat: 0, pale: 1, dark: 2, extra: 3};

export function deerParts(pose: Pose, kind: 'buck' | 'doe' | 'fawn'): Part[] {
  const {travel, moving, graze, t, seed} = pose;
  const stride = 10,
    duty = 0.62;
  const ph = (travel * duty) / stride;
  const bob = 0.5 * Math.sin(ph * Math.PI * 4) * moving;
  const breathe = 0.15 * Math.sin(t * 1.8 + seed);
  const parts: Part[] = [];
  const leg = (hipX: number, hipY: number, phase: number, hind: boolean, far: boolean) => {
    const off = far ? 1.8 : 0;
    const hip: [number, number] = [hipX + off, hipY + bob];
    const foot = footfall(ph + phase, hipX + off + (hind ? -1.5 : 0.5), stride, duty, 3.2, moving);
    foot[1] += 0.8;
    const k = knee(hip, foot, hind ? 9.4 : 8.8, hind ? 9.8 : 9.6, hind ? -1 : 1);
    const sh = far ? 1 : 0;
    parts.push(cap(hip, k, hind ? 2.9 : 2, 1.25, MAT.coat, sh));
    parts.push(cap(k, foot, 1.15, 0.85, MAT.coat, sh));
    parts.push(cap(foot, [foot[0] + 0.6, foot[1] - 0.2], 0.95, 0.95, MAT.dark, 0, far ? 3 : 2));
  };
  const Y = 22.5 + bob; // height of the spine
  // Far-side legs first, then the body, then the near legs.
  leg(-10.5, 18, 0.5, true, true);
  leg(9, 17.5, 0.75, false, true);
  // Tail: white underneath, flicking now and then.
  const flick = Math.max(0, Math.sin(t * 0.9 + seed * 3)) ** 12;
  const tailTip: [number, number] = [-18.2 - flick * 1.5, Y - 3.6 + flick * 5];
  parts.push(cap([-15.2, Y + 1.2], tailTip, 1.7, 1, MAT.pale));
  parts.push(cap([-15, Y + 1.8], [tailTip[0] + 0.7, tailTip[1] + 1], 1.2, 0.7, MAT.coat));
  // Barrel with a tucked belly, then haunch and shoulder as their own rounded forms.
  parts.push(cap([-9, Y - 1.2], [8.5, Y - 0.6], 4.7 + breathe, 5.6, MAT.coat));
  parts.push(ell([-10.6, Y - 1.4], 5.7, 6.3, 0.25, MAT.coat));
  parts.push(ell([9.2, Y - 1.4], 5.2, 6.6, -0.2, MAT.coat));
  parts.push(ell([-15, Y - 1.6], 1.5, 2.8, 0.2, MAT.pale, 1)); // rump patch
  if (kind === 'fawn')
    for (let i = 0; i < 9; i++)
      parts.push(dot([-11 + i * 2.4, Y + 1.6 + ((i * 7) % 3) - (i % 2) * 2.2], MAT.pale, 0));
  leg(-10.5, 18, 0, true, false);
  leg(9, 17.5, 0.25, false, false);
  // Neck and head swing down to graze; a slow nod while walking.
  const nod = 0.05 * Math.sin(ph * Math.PI * 4 + 1) * moving;
  const neckA = (60 - 106 * graze) * (Math.PI / 180) + nod;
  const neckL = 11.5 + 6 * graze;
  const n0: [number, number] = [11.4 + graze, Y + 1.4 - 3.4 * graze];
  const n1: [number, number] = [n0[0] + Math.cos(neckA) * neckL, n0[1] + Math.sin(neckA) * neckL];
  parts.push(cap(n0, n1, 3.9, 2.4, MAT.coat));
  const chew = graze > 0.9 ? 0.06 * Math.sin(t * 9) : 0;
  const headA = (-12 - 56 * graze) * (Math.PI / 180) + chew;
  const hx = Math.cos(headA),
    hy = Math.sin(headA);
  const at = (f: number, up: number): [number, number] => [
    n1[0] + hx * f - hy * up,
    n1[1] + hy * f + hx * up,
  ];
  parts.push(cap(at(-0.6, -2), at(1.6, -2.4), 1.3, 1, MAT.pale, 1)); // throat patch
  // Ears: the far one first. They twitch independently of the tail.
  const ear = Math.max(0, Math.sin(t * 1.3 + seed * 5)) ** 10 * 0.7;
  parts.push(cap(at(-0.5, 2.2), at(-2.6 - ear, 6.4), 1.5, 0.7, MAT.coat, 1));
  if (kind === 'buck')
    for (const far of [1, 0]) {
      // Each antler: a beam sweeping back then up, with three tines.
      const o = far ? 2.6 : 0;
      const bone = (a: [number, number], b: [number, number]) =>
        parts.push(cap(a, b, 0.55, 0.45, MAT.extra, 0, far ? 2 : 0));
      const root = at(0.4 + o, 2.4),
        mid = at(-3.2 + o, 8.4),
        top = at(-0.4 + o, 15);
      bone(root, mid);
      bone(mid, top);
      bone(mid, at(-7 + o, 11.6));
      bone(at(-2.2 + o, 11), at(2.6 + o, 13.4));
      bone(at(-1 + o, 4.8), at(3 + o, 7.6));
    }
  parts.push(ell(at(2, 0.2), 4.1, 3, headA, MAT.coat));
  parts.push(cap(at(3, -0.3), at(7.6, -0.9), 2.2, 1.5, MAT.coat));
  parts.push(cap(at(5.4, -1.7), at(7.4, -1.8), 0.8, 0.7, MAT.pale, 0, 1)); // chin
  parts.push(dot(at(8.6, -0.7), MAT.dark, 3, 0.8)); // nose
  parts.push(dot(at(2.6, 1), MAT.dark, 3, 0.7)); // eye
  parts.push(cap(at(-1.2, 2.4), at(-4.2 + ear * 2, 6.6 + ear), 1.6, 0.7, MAT.coat));
  parts.push(cap(at(-1.7, 3), at(-3.5 + ear * 2, 5.8 + ear), 0.7, 0.4, MAT.pale, 1));
  return parts;
}

export function foxParts(pose: Pose): Part[] {
  const {travel, moving, graze: alert, t, seed} = pose;
  const stride = 8.5,
    duty = 0.46;
  const ph = (travel * duty) / stride;
  const bob = 0.8 * Math.sin(ph * Math.PI * 4) * moving;
  const parts: Part[] = [];
  const leg = (hipX: number, phase: number, hind: boolean, far: boolean) => {
    const off = far ? 1.3 : 0;
    const hip: [number, number] = [hipX + off, 8.2 + bob];
    const foot = footfall(ph + phase, hipX + off + (hind ? -0.8 : 0.6), stride, duty, 2.6, moving);
    foot[1] += 0.7;
    const k = knee(hip, foot, 4.3, 4.5, hind ? -1 : 1);
    parts.push(cap(hip, k, hind ? 2.1 : 1.6, 1.15, MAT.coat, far ? 1 : 0));
    parts.push(cap(k, foot, 1.05, 0.85, MAT.dark, 0, far ? 3 : 2)); // black stockings
  };
  // Trot: diagonal pairs move together.
  leg(-8, 0.5, true, true);
  leg(6.5, 0, false, true);
  // Brush: three joints trailing behind, swinging with the trot and swishing when it stops.
  const wag = moving ? 0.22 * Math.sin(ph * Math.PI * 2) : 0.3 * Math.sin(t * 2.3 + seed);
  let a = Math.PI * (1.08 - 0.1 * alert) + wag * 0.4;
  let p: [number, number] = [-11, 11.2 + bob];
  const radii = [2.1, 3.3, 3, 1.3];
  for (let i = 0; i < 3; i++) {
    const q: [number, number] = [p[0] + Math.cos(a) * 5.2, p[1] + Math.sin(a) * 5.2];
    parts.push(cap(p, q, radii[i], radii[i + 1], i === 2 ? MAT.pale : MAT.coat));
    p = q;
    a += wag + 0.12;
  }
  parts.push(cap([-8, 10.8 + bob], [7, 11.2 + bob], 3.9, 4.2, MAT.coat));
  parts.push(ell([7.6, 9.4 + bob], 2.3, 3, 0.3, MAT.pale)); // chest
  leg(-8, 0, true, false);
  leg(6.5, 0.5, false, false);
  // Head lifts and the ears prick when it stops to listen.
  const hy = 15.6 + bob * 0.6 + 2.2 * alert,
    hx0 = 12.6 - 1.2 * alert;
  parts.push(cap([8.4, 12.8 + bob], [hx0, hy - 0.4], 3.1, 2.8, MAT.coat));
  const twitch = Math.max(0, Math.sin(t * 1.7 + seed * 2)) ** 14 * 0.8;
  parts.push(cap([hx0 + 0.6, hy + 2.2], [hx0 + 1.2 + twitch, hy + 6.4], 1.5, 0.45, MAT.coat, 1));
  parts.push(ell([hx0 + 0.4, hy], 3.6, 3.1, 0, MAT.coat));
  parts.push(cap([hx0 + 2.4, hy - 0.6], [hx0 + 7, hy - 1.7], 1.9, 0.75, MAT.coat));
  parts.push(ell([hx0 + 1.4, hy - 1.7], 2.7, 1.5, -0.2, MAT.pale)); // cheek
  parts.push(cap([hx0 + 3.4, hy - 1.9], [hx0 + 6.6, hy - 2.2], 0.8, 0.55, MAT.pale, 0, 0));
  parts.push(dot([hx0 + 7.5, hy - 1.6], MAT.dark, 3, 0.75)); // nose
  parts.push(dot([hx0 + 2.2, hy + 0.7], MAT.extra, 0, 0.6)); // eye
  parts.push(cap([hx0 - 1.4, hy + 2.3], [hx0 - 1.9 - twitch, hy + 6.8], 1.6, 0.45, MAT.coat));
  parts.push(dot([hx0 - 1.9 - twitch, hy + 6.6], MAT.dark, 3, 0.6)); // dark ear tip
  return parts;
}

/** Rabbit. `hop` 0..1 is progress through one bound; `sit` 0..1 raises it onto its haunches. */
export function rabbitParts(hop: number, sit: number, t: number): Part[] {
  const air = Math.sin(Math.PI * hop);
  const lift = air * 4.2;
  const stretch = air * 1.6;
  const tilt = (hop > 0 ? Math.cos(Math.PI * hop) * 0.35 : 0) + sit * 0.75;
  const parts: Part[] = [];
  const by = 4.2 + lift + sit * 0.8;
  // Hind foot kicks back while airborne.
  parts.push(
    cap([-2.6 - stretch, 0.9 + lift * 0.7], [0.8 - stretch * 2, 0.7 + lift * 0.55], 1.1, 0.9, MAT.coat, 1),
  );
  parts.push(dot([-5.3 - stretch * 0.5 + sit * 1.5, by + 0.4 - sit * 2], MAT.pale, 0, 1.7)); // scut
  parts.push(ell([0, by], 5.1 + stretch, 3.9 - stretch * 0.35, tilt, MAT.coat));
  parts.push(ell([-1.6 + sit, by - 0.6], 3.3, 3.3, 0, MAT.coat)); // haunch
  parts.push(
    cap(
      [3 + stretch - sit * 2.2, by - 1 + sit * 2],
      [4.6 + stretch * 1.8 - sit * 2, 0.8 + lift * 0.8 + sit * 2.6],
      0.95,
      0.8,
      MAT.coat,
      1,
    ),
  );
  const hx = 4.6 + stretch * 0.8 - sit * 2.6,
    hy = by + 2.4 + sit * 3.4;
  const earA = 1.9 - air * 0.7 + 0.12 * Math.sin(t * 3);
  for (const far of [1, 0]) {
    const o = far ? 0.9 : 0;
    parts.push(
      cap(
        [hx - 0.8 + o, hy + 1.6],
        [hx - 0.8 + o + Math.cos(earA) * 5.6, hy + 1.6 + Math.sin(earA) * 5.6],
        1.05,
        0.65,
        MAT.coat,
        far,
      ),
    );
  }
  parts.push(ell([hx, hy], 2.7, 2.35, 0, MAT.coat));
  parts.push(dot([hx + 1.1, hy + 0.5], MAT.dark, 3, 0.6));
  parts.push(dot([hx + 2.6, hy - 0.5 + (sit ? 0.25 * Math.sin(t * 11) : 0)], MAT.extra, 1, 0.55)); // twitching nose
  return parts;
}

export {draw as drawAnimal};
