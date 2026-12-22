import {useState} from 'react';
import {Html, useProgress} from '@react-three/drei';
import {useWarmupProgress} from './warmupProgress';
/** Without this the overlay follows the scene's origin, which sits below the visible part of the room. */
const middleOfScreen = (_: unknown, __: unknown, size: {width: number; height: number}) => [
  size.width / 2,
  size.height / 2,
];
export function RoomLoading() {
  const {progress} = useProgress();
  const warmup = useWarmupProgress();
  // Downloading the room is the first part of the bar; drawing every material once (so the graphics driver
  // builds its shaders now, not on the first visible frame) is the rest.
  // Never steps backwards (a second loader starting resets the download figure).
  const raw = Math.round(progress * 0.6 + warmup * 40);
  const [peak, setPeak] = useState(raw);
  if (raw > peak) setPeak(raw);
  const value = Math.max(peak, raw);
  return (
    <Html fullscreen calculatePosition={middleOfScreen} zIndexRange={[16777272, 16777272]}>
      <div className="ks-room-loading-screen">
        <div className="ks-room-loading" role="status">
          <span>Opening your room</span>
          <progress aria-label="Room loading" max={100} value={value} />
        </div>
      </div>
    </Html>
  );
}
