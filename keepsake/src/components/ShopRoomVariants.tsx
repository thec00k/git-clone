import {useRef, useState, useEffect} from 'react';
import {useApp} from '../store/appStore';
import {useNav} from '../store/nav';
import {switchRoomTheme, type RoomThemeId} from '../lib/roomThemes';
import {roomAssets} from '../generated/roomAssets';
const rooms: [RoomThemeId, string][] = [
  ['woodland', 'Woodland'],
  ['beachfront', 'Beachfront'],
  ['cyberpunk', 'Neon City'],
  ['sky-castle', 'Sky Castle'],
];
/** One click on a room's name moves in. Rooms are free and every memory comes along, so there is no confirm step. */
export function ShopRoomVariants() {
  const {environment, flushSave} = useApp();
  const {isVisitor} = useNav();
  const [loading, setLoading] = useState<RoomThemeId | null>(null);
  const [note, setNote] = useState('');
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const current = environment.roomTheme ?? 'woodland';
  const choose = async (id: RoomThemeId) => {
    if (id === current) return;
    setLoading(id);
    setNote('');
    try {
      const {loadRoomAsset} = await import('./room3d/roomAssetCache');
      await loadRoomAsset(roomAssets[id][environment.roomQuality ?? 'balanced']);
      if (!alive.current) return;
      const saved = await flushSave(s => switchRoomTheme(s, id));
      if (alive.current)
        setNote(
          saved
            ? 'Moved in. Your memories came along.'
            : 'The room changed, but saving failed. Please retry before leaving.',
        );
    } catch {
      if (alive.current)
        setNote('That room could not load. Your current room is still here. Please try again.');
    } finally {
      if (alive.current) setLoading(null);
    }
  };
  return (
    <div className="ks-room-picker">
      <div className="ks-seg" role="group" aria-label="Choose a room">
        {rooms.map(([id, title]) => (
          <button
            key={id}
            className="ks-tool"
            aria-pressed={current === id}
            disabled={loading !== null || isVisitor}
            onClick={() => void choose(id)}
          >
            {loading === id ? 'Opening…' : title}
          </button>
        ))}
      </div>
      <p role="status">{note}</p>
    </div>
  );
}
