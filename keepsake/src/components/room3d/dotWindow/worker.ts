/**
 * Paints the dot-grid window scenes off the main thread, so a slow phone spends its frame time on the room
 * and not on the picture outside. The page sends a moment to paint and four layer buffers; the worker paints
 * into them and hands them back. Each room's scene code is fetched the first time that room asks.
 */
import type {Phase} from '../../room/RoomFurniture';
import type {Season} from './gfx';
import type {Weather} from './kit';

export type DotRoom = 'woodland' | 'beachfront' | 'sky-castle' | 'cyberpunk';
export type PaintRequest = {
  room: DotRoom;
  t: number;
  season: Season;
  phase: Phase;
  weather: Weather;
  buffers: Uint8ClampedArray<ArrayBuffer>[];
};
export type PaintReply = {buffers: Uint8ClampedArray<ArrayBuffer>[]};
type Paint = (
  buffers: Uint8ClampedArray[],
  t: number,
  season: Season,
  phase: Phase,
  weather: Weather,
) => void;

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
  paint(buffers, t, season, phase, weather);
  const reply: PaintReply = {buffers};
  (self as unknown as Worker).postMessage(
    reply,
    buffers.map(b => b.buffer),
  );
};
