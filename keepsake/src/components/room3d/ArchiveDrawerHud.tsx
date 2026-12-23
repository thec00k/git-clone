import {useEffect, useRef} from 'react';
import {ChevronLeft, ChevronRight} from 'lucide-react';
import type {ArchiveFile} from '../../lib/archiveFiles';
import {keyOwnedElsewhere} from '../../lib/keyTargets';

/** The words and buttons that go with the open drawer: which folder is under your hand, and the same moves for keys. */
export function ArchiveDrawerHud({
  files,
  focus,
  onFocus,
  onPull,
  onClose,
}: {
  files: ArchiveFile[];
  focus: number;
  onFocus: (index: number) => void;
  onPull: (index: number) => void;
  onClose: () => void;
}) {
  const file = files[focus];
  const pull = useRef<HTMLButtonElement>(null);
  useEffect(() => pull.current?.focus({preventScroll: true}), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // A dialog on top, or the framed or hung photos while they are being looked at, has the keys.
      if (keyOwnedElsewhere(e) || document.querySelector('.ks-frame-actions, .ks-hang-tray')) return;
      const step =
        e.key === 'ArrowUp' || e.key === 'ArrowRight'
          ? 1
          : e.key === 'ArrowDown' || e.key === 'ArrowLeft'
            ? -1
            : 0;
      if (step) onFocus(Math.max(0, Math.min(files.length - 1, focus + step)));
      else if (e.key === 'Escape') onClose();
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) onPull(focus);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [files.length, focus, onFocus, onPull, onClose]);

  return (
    <div className="ks-drawer-hud" data-archive-drawer>
      <button type="button" className="ks-tool ks-drawer-hud-close" onClick={onClose}>
        Close the drawer
      </button>
      <div className="ks-drawer-hud-slip">
        <button
          type="button"
          className="ks-chip h-9 w-9"
          aria-label="Folder in front"
          disabled={focus === 0}
          onClick={() => onFocus(focus - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        {/* A glance at what the folder holds: its newest photographs, as small prints on the slip. */}
        <span className="ks-drawer-hud-prints" aria-hidden="true">
          {file.peek.map(photo => (
            <img key={photo.id} src={photo.src} alt="" decoding="async" />
          ))}
        </span>
        <p role="status">
          <strong>{file.name}</strong>
          <span>
            {file.count} photograph{file.count === 1 ? '' : 's'}
          </span>
        </p>
        <button
          type="button"
          className="ks-chip h-9 w-9"
          aria-label="Folder behind"
          disabled={focus === files.length - 1}
          onClick={() => onFocus(focus + 1)}
        >
          <ChevronRight size={18} />
        </button>
        <button
          type="button"
          ref={pull}
          className="ks-tool ks-tool--accent"
          data-archive-file={file.id}
          onClick={() => onPull(focus)}
        >
          Pull this folder out
        </button>
      </div>
      <p className="ks-drawer-hud-hint">Run a finger across the tabs, then pull a folder out.</p>
    </div>
  );
}
