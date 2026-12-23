/**
 * Paints the dot-grid window scenes off the main thread, so a slow phone spends its frame time on the room
 * and not on the picture outside. The page sends a moment to paint and the layer buffers; the worker paints
 * into them and hands them back. Each room's scene code is fetched the first time that room asks.
 */
import type {Phase} from '../../room/RoomFurniture';
import {ROOM_CANVAS, setCanvas, type DotRoom, type Season} from './gfx';
import type {Weather} from './kit';

export type {DotRoom};
export type PaintRequest = {
  room: DotRoom;
  t: number;
  season: Season;
  phase: Phase;
  weather: Weather;
  buffers: Uint8ClampedArray<ArrayBuffer>[];
};
/** `skip` lists layers left as they were; `boxes` is where Woodland's animals are (index.ts `BOX`). */
export type PaintReply = {buffers: Uint8ClampedArray<ArrayBuffer>[]; skip?: number[]; boxes?: Float32Array};
type Paint = (
  buffers: Uint8ClampedArray[],
  t: number,
  season: Season,
  phase: Phase,
  weather: Weather,
) => void | {skip: number[]; boxes: Float32Array};

const SCENES: Record<DotRoom, () => Promise<Paint>> = {
  woodland: () => import('./index').then(m => m.paintDotScene),
  beachfront: () => import('./beach').then(m => m.paintBeach),
  'sky-castle': () => import('./sky').then(m => m.paintSkyCastle),
  cyberpunk: () => import('./city').then(m => m.paintCity),
};
const loaded: Partial<Record<DotRoom, Promise<Paint>>> = {};

self.onmessage = async (event: MessageEvent<PaintRequest>) => {
  const {room, t, season, phase, weather, buffers} = event.data;
  const paint = await (loaded[room] ??= SCENES[room]());
  // The page waits for each reply before it asks again, so the canvas cannot change under a painter.
  setCanvas(ROOM_CANVAS[room]);
  const reply: PaintReply = {buffers, ...paint(buffers, t, season, phase, weather)};
  (self as unknown as Worker).postMessage(
    reply,
    buffers.map(b => b.buffer),
  );
};
