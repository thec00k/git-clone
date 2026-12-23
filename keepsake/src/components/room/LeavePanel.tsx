import {useRef, useState} from 'react';
import {DoorOpen, Sparkles} from 'lucide-react';
import {useApp} from '../../store/appStore';
import {useNav} from '../../store/nav';
import {useFocusTrap} from '../../hooks/useFocusTrap';

export function LeavePanel({onClose}: {onClose: () => void}) {
  const {tidyRoom} = useApp();
  const {isVisitor} = useNav();
  const panelRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  useFocusTrap(panelRef, () => {
    if (!busy) onClose();
  });
  const tidy = async () => {
    setBusy(true);
    setNote('Putting the room in order…');
    const saved = await tidyRoom();
    setBusy(false);
    setNote(
      saved
        ? 'All settled. Every scrapbook and card binder is back on the bookshelf, the weather is clear, and the lights are on.'
        : 'The room is tidied, but saving failed. Please try again before leaving.',
    );
  };
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="ks-panel w-full max-w-md p-5"
        role="dialog"
        aria-modal="true"
        aria-label="The door"
        aria-busy={busy}
        data-leave-panel
        onClick={e => e.stopPropagation()}
      >
        <DoorOpen size={24} className="mb-3" />
        <h2 className="font-display text-2xl">Leave it tidy?</h2>
        <p className="mb-4 text-sm">
          Puts every book back on the shelf and resets the time, weather and lights. Your memories stay as
          they are.
        </p>
        {!isVisitor && (
          <button
            className="ks-tool mt-2 w-full justify-center"
            disabled={busy}
            data-leave-tidy
            onClick={() => void tidy()}
          >
            <Sparkles size={17} /> Tidy up room
          </button>
        )}
        <p className="mt-3 text-sm text-paper/80" role="status" data-leave-note>
          {note}
        </p>
        <button
          className="ks-tool ks-tool--accent mt-3 w-full justify-center"
          disabled={busy}
          onClick={onClose}
        >
          Stay in the room
        </button>
      </div>
    </div>
  );
}
