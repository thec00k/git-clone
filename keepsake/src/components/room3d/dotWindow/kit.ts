/** Painting helpers shared by the Beachfront, Sky Castle and Neon City dot-grid scenes. */
import type {Phase} from '../../room/RoomFurniture';
import {bayer, clamp, H, hash, hex, mix, put, tint, W, type Buf, type Ramp, type RGB} from './gfx';

export type Weather = 'clear' | 'rain' | 'snow';
/** Direction the light travels toward, in canvas space (y down). */
export type Light = readonly [number, number];
export const LIGHTS: Record<Phase, Light> = {day: [0.5, -0.75], dusk: [-0.75, -0.4], night: [0.45, -0.7]};
/** Gradient stops: [position 0..1, colour]. */
export type Stops = [number, string][];

export const at = (stops: Stops, k: number): RGB => {
  for (let i = 1; i < stops.length; i++)
    if (k <= stops[i][0]) {
      const [a, ca] = stops[i - 1],
        [b, cb] = stops[i];
      return mix(hex(ca), hex(cb), (k - a) / (b - a));
    }
  return hex(stops[stops.length - 1][1]);
};

/** Dithered vertical gradient: stop 0 at row y0, stop 1 at row y1, painted over rows from..to. */
export function gradient(buf: Buf, stops: Stops, y0: number, y1: number, from = 0, to = H, bands = 24) {
  for (let y = from; y < to; y++)
    for (let x = 0; x < W; x++) {
      const k = clamp((y - y0) / (y1 - y0));
      put(buf, x, y, at(stops, Math.min(1, Math.floor(k * bands + bayer(x, y)) / bands)));
    }
}

/** Picks a ramp tone for v (0 lightest .. 1 darkest) with a dithered boundary. */
export const pick = (r: Ramp, v: number, x: number, y: number, spread = 0.18): RGB =>
  r[clamp(Math.floor(v * 4 + (bayer(x, y) - 0.5) * spread * 4), 0, 3)];

/** Sun or moon: a flat disc with a soft dithered halo. */
export function orb(
  buf: Buf,
  cx: number,
  cy: number,
  r: number,
  glowR: number,
  core: RGB,
  glow: RGB,
  k = 0.8,
) {
  for (let y = cy - glowR; y <= cy + glowR; y++)
    for (let x = cx - glowR; x <= cx + glowR; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r) put(buf, x, y, core);
      else if (d < glowR) {
        const q = Math.floor((1 - (d - r) / (glowR - r)) ** 2 * 5 + bayer(x, y)) / 5;
        if (q > 0) tint(buf, x, y, glow, q * k, true);
      }
    }
}

/** A shaded ball (cloud puff, bush, boulder). Rows below `maxY` are left out, for flat bases. */
export function ball(
  buf: Buf,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: Ramp,
  light: Light,
  maxY = H,
) {
  for (let y = Math.floor(cy - ry); y <= Math.min(maxY, cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x - cx) / rx,
        ny = (y - cy) / ry;
      if (nx * nx + ny * ny > 1) continue;
      const lam = nx * light[0] + ny * light[1] + (bayer(x, y) - 0.5) * 0.3;
      put(buf, x, y, r[lam > 0.3 ? 0 : lam > -0.15 ? 1 : lam > -0.6 ? 2 : 3]);
    }
}

/** A billowing cloud with a flat base, `w` dots wide, centred on cx. */
export function cloud(buf: Buf, cx: number, base: number, w: number, r: Ramp, light: Light, seed: number) {
  const n = 4 + Math.floor(w / 10);
  for (let i = 0; i < n; i++) {
    const fx = (i + 0.5 + (hash(seed + i) - 0.5) * 0.6) / n;
    const rr = (w * 0.17 * (1 - Math.abs(fx - 0.5) * 1.3) + 2.5) * (0.8 + hash(seed + i * 7) * 0.4);
    ball(buf, cx - w / 2 + fx * w, base - rr * 0.55, rr * 1.15, rr, r, light, base);
  }
}

export function rect(buf: Buf, x0: number, y0: number, x1: number, y1: number, c: RGB) {
  for (let y = Math.max(0, Math.round(y0)); y <= Math.min(H - 1, Math.round(y1)); y++)
    for (let x = Math.max(0, Math.round(x0)); x <= Math.min(W - 1, Math.round(x1)); x++) put(buf, x, y, c);
}

/** Twinkling stars above row maxY. */
export function stars(buf: Buf, t: number, count: number, maxY: number, tone: RGB = [226, 232, 255]) {
  for (let i = 0; i < count; i++) {
    const x = Math.round(hash(i + 3) * W),
      y = Math.round(hash(i + 99) ** 1.3 * maxY);
    const tw = 0.55 + 0.45 * Math.sin(t * (0.6 + hash(i) * 1.6) + i);
    tint(buf, x, y, tone, tw * (0.5 + hash(i + 7) * 0.5));
    if (hash(i + 31) > 0.93 && tw > 0.6)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        tint(buf, x + dx, y + dy, tone, 0.35);
  }
}

/** Rotates a point about the origin (animal space, y up). */
export const rot = (p: [number, number], a: number): [number, number] => [
  p[0] * Math.cos(a) - p[1] * Math.sin(a),
  p[0] * Math.sin(a) + p[1] * Math.cos(a),
];

/** Flat four-tone ramp for things that glow or stay one colour. */
export const flat = (c: RGB): Ramp => [c, c, c, c];
