import {useEffect, useRef, useState} from 'react';
import {useApp} from '../store/appStore';
import type {ArchivePhoto} from '../types/app';
import {useFocusTrap} from '../hooks/useFocusTrap';
import {describeImport, importBusy, importPhotos, type ImportState} from '../lib/photoImport';
import {BatchPhotoReview} from './BatchPhotoReview';

type Placeable = Pick<ArchivePhoto, 'id' | 'src' | 'aspect'>;

/** One photo goes straight onto the page. Several go through the review stack and wait beside the book. */
export function PhotoImportDialog({
  onPlace,
  onClose,
}: {
  /** Puts the photo on a page; false when the book has no room for it. */
  onPlace: (photo: Placeable) => boolean;
  onClose: () => void;
}) {
  const {state, addArchivePhoto} = useApp();
  const root = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    alive = useRef(true);
  const [upload, setUpload] = useState<ImportState>({step: 'idle'}),
    [reviewIds, setReviewIds] = useState<string[]>([]),
    [selected, setSelected] = useState<string[]>([]),
    [several, setSeveral] = useState(false),
    [full, setFull] = useState(false),
    [category, setCategory] = useState('all');
  const busy = importBusy(upload),
    {text: message, isProblem: problem} = describeImport(upload);
  useFocusTrap(root, () => {
    if (!busy && !reviewIds.length) onClose();
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const place = (photo: Placeable) => {
    if (onPlace(photo)) onClose();
    else setFull(true);
  };
  async function files(input: FileList | null) {
    if (!input?.length) return;
    // The input is cleared right after this starts, which empties a live FileList.
    const chosen = Array.from(input);
    setFull(false);
    let added: Placeable | undefined;
    setUpload({step: 'preparing', done: 0, total: chosen.length});
    const result = await importPhotos(chosen, {
      archiveCount: state.archive.length,
      preserveOriginals: state.profile.preserveOriginals !== false,
      add: photo => {
        const id = addArchivePhoto(photo.src, photo.aspect, [], photo.original);
        added = {id, src: photo.src, aspect: photo.aspect};
        return id;
      },
      shouldStop: () => !alive.current,
      onProgress: (done, total) => setUpload({step: 'preparing', done, total}),
    });
    if (!alive.current) return;
    setUpload({step: 'finished', result});
    if (chosen.length === 1 && added) place(added);
    else if (result.ids.length) setReviewIds(result.ids);
  }
  if (reviewIds.length)
    return (
      <BatchPhotoReview
        photoIds={reviewIds}
        notice={message}
        noticeIsProblem={problem}
        defaultBookId={state.activeBookId ?? undefined}
        onClose={onClose}
      />
    );
  return (
    <div className="ks-import-backdrop">
      <section
        ref={root}
        className="ks-import-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="photo-import-title"
      >
        <header>
          <h2 id="photo-import-title">Add a photo</h2>
          <button disabled={busy} onClick={onClose} aria-label="Close photo chooser">
            ×
          </button>
        </header>
        <div className="ks-import-start">
          <button className="is-primary" disabled={busy} onClick={() => input.current?.click()}>
            Upload from device
          </button>
          <button
            disabled={busy}
            aria-pressed={several}
            onClick={() => {
              setSeveral(!several);
              setSelected([]);
            }}
          >
            Choose several
          </button>
        </div>
        <p>
          {several
            ? 'Pick the photos you want, then review them together.'
            : 'Or tap a photo below to put it on your page.'}
        </p>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          aria-label="Select photos from device"
          onChange={e => {
            void files(e.target.files);
            e.target.value = '';
          }}
        />
        {full && (
          <p role="alert" className="ks-import-problem">
            This book is full. Start a new book, or remove a photo first. Uploads are kept in your archive.
          </p>
        )}
        {problem ? (
          <p role="alert" className="ks-import-problem">
            {message}
          </p>
        ) : (
          <p role="status">{message}</p>
        )}
        <label>
          Archive category{' '}
          <select disabled={busy} value={category} onChange={e => setCategory(e.target.value)}>
            <option value="all">All photographs</option>
            {state.archiveTabs.map(t => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <div className="ks-import-grid">
          {state.archive
            .filter(p => category === 'all' || p.categories.includes(category))
            .map((p, i) => (
              <button
                key={p.id}
                disabled={busy}
                aria-label={`${several ? 'Select' : 'Place'} archive photograph ${i + 1}`}
                aria-pressed={several ? selected.includes(p.id) : undefined}
                onClick={() =>
                  several
                    ? setSelected(old =>
                        old.includes(p.id) ? old.filter(id => id !== p.id) : [...old, p.id],
                      )
                    : place(p)
                }
              >
                <img src={p.src} alt="" loading="lazy" />
                {several && (selected.includes(p.id) ? 'Selected' : 'Select')}
              </button>
            ))}
        </div>
        <footer>
          <button disabled={busy} onClick={onClose}>
            Cancel
          </button>
          {several && (
            <button disabled={busy || !selected.length} onClick={() => setReviewIds(selected)}>
              Review {selected.length || ''} photographs
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}
