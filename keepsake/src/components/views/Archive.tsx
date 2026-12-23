import {BatchPhotoReview} from '../BatchPhotoReview';
import {useEffect, useMemo, useRef, useState, type CSSProperties} from 'react';
import {BookPlus, Check, Heart, Lock, Pencil, Plus, Search, Upload, X} from 'lucide-react';
import {useApp} from '../../store/appStore';
import {useNav} from '../../store/nav';
import {describeImport, importBusy, importPhotos, type ImportState} from '../../lib/photoImport';
import {uid} from '../../lib/id';
import {bookPhotoCount, LIMITS} from '../../lib/limits';
import {queuePhotos} from '../../lib/photoInbox';
import {freeSpot} from '../../lib/freeSpot';
import {hangPhoto, hungAt} from '../../lib/hungPhotos';
import {MAX_PHOTOS_PER_PAGE, type PhotoElement} from '../../types/scrapbook';
import {ViewShell} from './ViewShell';
import {FoundPhotos} from '../FoundPhotos';
import {TicketCompanion} from '../TicketCompanion';
import {FolderUpload} from '../FolderUpload';
import {downloadOriginal} from '../../lib/originalPhotos';

type TabKey = 'all' | 'favorites' | string;

export function Archive() {
  const {
    state,
    update,
    activeBook,
    addArchivePhoto,
    toggleFavorite,
    updateActiveBook,
    setCategories,
    addArchiveTab,
    renameArchiveTab,
    removeArchiveTab,
  } = useApp();
  const {isVisitor, archiveFolder, back} = useNav();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<TabKey>(archiveFolder);
  useEffect(() => {
    setTab(archiveFolder);
  }, [archiveFolder]);
  const [picked, setPicked] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [reviewIds, setReviewIds] = useState<string[]>([]);
  const [upload, setUpload] = useState<ImportState>({step: 'idle'});
  const uploading = importBusy(upload);
  const [downloadProblem, setDownloadProblem] = useState('');
  const [placed, setPlaced] = useState('');
  const uploadStatus = downloadProblem || describeImport(upload).text;
  const stopUpload = useRef(false);
  useEffect(
    () => () => {
      stopUpload.current = true;
    },
    [],
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const tabs = state.archiveTabs;
  useEffect(() => {
    setEditingId(null);
    setAdding(false);
  }, [tab]);

  const recent = useMemo(() => [...state.archive].sort((a, b) => b.createdAt - a.createdAt), [state.archive]);

  const filtered = recent.filter(a => {
    if (tab === 'favorites' && !a.favorite) return false;
    if (tab !== 'all' && tab !== 'favorites' && !a.categories.includes(tab)) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    const names = a.categories.map(id => tabs.find(t => t.id === id)?.name ?? id).join(' ');
    if (a.favorite && ('favourites'.includes(q) || 'favorites'.includes(q))) return true;
    return names.toLowerCase().includes(q);
  });

  // A strip of film holds up to ten frames from one month, so a long folder reads as a few short rolls.
  const rolls: {month: string; photos: typeof filtered}[] = [];
  for (const photo of filtered) {
    const month = new Date(photo.createdAt).toLocaleDateString(undefined, {month: 'long', year: 'numeric'});
    const last = rolls[rolls.length - 1];
    if (last && last.month === month && last.photos.length < 10) last.photos.push(photo);
    else rolls.push({month, photos: [photo]});
  }
  const folderName =
    tab === 'all'
      ? 'All'
      : tab === 'favorites'
        ? 'Favourites'
        : (tabs.find(t => t.id === tab)?.name ?? 'Folder');

  async function uploadFiles(files: FileList | null) {
    if (!files || uploading) return;
    const list = Array.from(files),
      cats = tab !== 'all' && tab !== 'favorites' ? [tab] : [];
    stopUpload.current = false;
    setDownloadProblem('');
    setUpload({step: 'preparing', done: 0, total: list.length});
    const result = await importPhotos(list, {
      archiveCount: state.archive.length,
      preserveOriginals: state.profile.preserveOriginals !== false,
      add: photo => addArchivePhoto(photo.src, photo.aspect, cats, photo.original),
      shouldStop: () => stopUpload.current,
      onProgress: (done, total) =>
        setUpload(s => (s.step === 'stopping' ? s : {step: 'preparing', done, total})),
    });
    setUpload({step: 'finished', result});
    if (result.ids.length) setReviewIds(result.ids);
  }

  function hangInRoom(photoId: string) {
    const hung = hangPhoto(state, photoId);
    if (hung) update(s => hangPhoto(s, photoId) ?? s);
    setPlaced(
      hung
        ? 'Hung in your room.'
        : 'Every peg and windowsill spot is taken. Take a photo down in the room first.',
    );
  }

  function placeInBook(src: string, photoId: string) {
    if (!activeBook) return;
    const target = activeBook.pages[activeBook.pages.length - 1];
    if (bookPhotoCount(activeBook) >= LIMITS.photosPerBook) {
      setPlaced(`“${activeBook.title}” is full (${LIMITS.photosPerBook} photos).`);
      return;
    }
    if (target.titlePage || target.elements.filter(e => e.type === 'photo').length >= MAX_PHOTOS_PER_PAGE) {
      updateActiveBook(b => queuePhotos(b, [photoId]));
      setPlaced(`The last page is full, so this photo is waiting beside “${activeBook.title}”.`);
      return;
    }
    setPlaced(`Placed on the last page of “${activeBook.title}”.`);
    updateActiveBook(b => {
      const pages = [...b.pages];
      const el: PhotoElement = {
        id: uid('el'),
        type: 'photo',
        src,
        photoId,
        x: 50,
        y: 45,
        w: 46,
        rotation: -3,
        z: (target.elements.reduce((m, e) => Math.max(m, e.z), 0) || 0) + 1,
        frame: 'polaroid',
      };
      pages[pages.length - 1] = {...target, elements: [...target.elements, freeSpot(target, el)]};
      return {...b, pages};
    });
  }

  function startRename(id: string, name: string) {
    setEditingId(id);
    setDraftName(name);
  }

  function commitRename() {
    if (editingId && draftName.trim()) renameArchiveTab(editingId, draftName.trim());
    setEditingId(null);
  }

  function commitNewTab() {
    const name = newName.trim();
    if (name) {
      const id = addArchiveTab(name);
      setTab(id);
    }
    setNewName('');
    setAdding(false);
  }

  function toggleTabOnPhoto(photoId: string, tabId: string, current: string[]) {
    const next = current.includes(tabId) ? current.filter(c => c !== tabId) : [...current, tabId];
    setCategories(photoId, next);
  }

  if (isVisitor) {
    return (
      <ViewShell title="The archive" subtitle="filing cabinet">
        <div className="mt-16 flex flex-col items-center gap-3 text-paper/60">
          <Lock size={26} /> The archive is private.
        </div>
      </ViewShell>
    );
  }

  return (
    <ViewShell
      title="The archive"
      subtitle="a folder out of the drawer"
      actions={
        <>
          <button type="button" className="ks-tool" data-archive-back-files onClick={back}>
            Put the folder back
          </button>
          <button className="ks-tool ks-tool--accent" onClick={() => inputRef.current?.click()}>
            <Upload size={16} /> Upload
          </button>
          <FolderUpload onImported={setTab} />
          {uploading && (
            <button
              className="ks-tool"
              onClick={() => {
                stopUpload.current = true;
                setUpload(s => (s.step === 'preparing' ? {...s, step: 'stopping'} : s));
              }}
            >
              Stop import
            </button>
          )}
          <span role="status">{uploadStatus}</span>
        </>
      }
    >
      {!!reviewIds.length && (
        <BatchPhotoReview photoIds={reviewIds} notice={uploadStatus} onClose={() => setReviewIds([])} />
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Upload photographs"
        onChange={e => {
          uploadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {placed && (
        <p className="ks-archive-placed" role="status">
          {placed}
        </p>
      )}
      <div className="ks-folder-open" data-archive-folder={tab}>
        <span className="ks-folder-open-tab">{folderName}</span>
        <p className="ks-folder-open-count">
          {filtered.length} photo{filtered.length === 1 ? '' : 's'} · newest first
          {tab !== 'all' && tab !== 'favorites' ? ' · uploads join this tab' : ''}
        </p>
        {filtered.length === 0 && <p className="ks-folder-open-count">Nothing filed here yet.</p>}
        {rolls.map((roll, r) => {
          const a = roll.photos.find(photo => photo.id === picked);
          return (
            <section key={roll.photos[0].id} className="ks-film-roll" aria-label={`${roll.month} film strip`}>
              <div className="ks-film-strip" style={{'--ks-roll': r} as CSSProperties}>
                <span className="ks-film-leader">{roll.month}</span>
                {roll.photos.map((photo, i) => (
                  <button
                    key={photo.id}
                    type="button"
                    className="ks-film-frame"
                    style={{aspectRatio: Math.max(0.6, Math.min(1.8, photo.aspect || 1))}}
                    aria-pressed={picked === photo.id}
                    aria-label={`${roll.month}, photograph ${i + 1}${photo.favorite ? ', a favourite' : ''}`}
                    onClick={() => setPicked(picked === photo.id ? null : photo.id)}
                  >
                    <img src={photo.src} alt="" loading="lazy" decoding="async" />
                    {photo.favorite && <Heart size={13} fill="currentColor" aria-hidden="true" />}
                    <i aria-hidden="true">{i + 1}</i>
                  </button>
                ))}
              </div>
              {a && (
                <div className="ks-film-slip">
                  <button
                    className={`ks-tool ${a.favorite ? 'ks-tool--accent' : ''}`}
                    aria-pressed={a.favorite}
                    onClick={() => toggleFavorite(a.id)}
                  >
                    <Heart size={14} fill={a.favorite ? 'currentColor' : 'none'} />
                    {a.favorite ? 'A favourite' : 'Favourite'}
                  </button>
                  <button className="ks-tool" onClick={() => placeInBook(a.src, a.id)}>
                    <BookPlus size={14} /> Place in current book
                  </button>
                  {[...hungAt(state, 'line'), ...hungAt(state, 'sill')].includes(a.id) ? (
                    <span>Hanging in your room</span>
                  ) : (
                    <button className="ks-tool" onClick={() => hangInRoom(a.id)}>
                      Hang in the room
                    </button>
                  )}
                  {a.original ? (
                    <button
                      className="ks-tool"
                      onClick={() =>
                        void downloadOriginal(a.original!).catch(e =>
                          setDownloadProblem(e instanceof Error ? e.message : 'Download failed.'),
                        )
                      }
                    >
                      Download original
                    </button>
                  ) : (
                    <span>Display copy only</span>
                  )}
                  {tabs.length > 0 && (
                    <div
                      className="ks-film-slip-tabs"
                      role="group"
                      aria-label="Folders this photograph is filed in"
                    >
                      {tabs.map(t => (
                        <button
                          key={t.id}
                          aria-pressed={a.categories.includes(t.id)}
                          onClick={() => toggleTabOnPhoto(a.id, t.id, a.categories)}
                        >
                          {t.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-full bg-black/25 px-3 py-1.5">
        <Search size={15} className="text-paper/50" />
        <input
          name="search"
          aria-label="Search photos by tab"
          className="w-full bg-transparent text-paper outline-none"
          placeholder="search by tab…"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
      </div>

      <div className="ks-archive-category-tabs" role="tablist" aria-label="Archive tabs">
        <button
          className={`ks-tool ${tab === 'all' ? 'ks-tool--accent' : ''}`}
          role="tab"
          aria-selected={tab === 'all'}
          onClick={() => setTab('all')}
        >
          All
        </button>
        <button
          className={`ks-tool ${tab === 'favorites' ? 'ks-tool--accent' : ''}`}
          role="tab"
          aria-selected={tab === 'favorites'}
          onClick={() => setTab('favorites')}
        >
          <Heart size={13} fill={tab === 'favorites' ? 'currentColor' : 'none'} /> Favourites
        </button>
        {tabs.map(t =>
          editingId === t.id && tab === t.id ? (
            <span key={t.id} className="flex items-center gap-1">
              <input
                className="w-28 rounded bg-black/30 px-2 py-1 text-sm text-paper outline-none"
                value={draftName}
                aria-label="Tab name"
                autoFocus
                onChange={e => setDraftName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setEditingId(null);
                }}
              />
              <button className="ks-chip h-7 w-7" aria-label="Save tab name" onClick={commitRename}>
                <Check size={13} />
              </button>
            </span>
          ) : (
            <span key={t.id} className="flex items-center">
              <button
                className={`ks-tool ${tab === t.id ? 'ks-tool--accent' : ''}`}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
              >
                {t.name}
              </button>
              {tab === t.id && (
                <>
                  <button
                    className="ks-chip ml-0.5 h-7 w-7"
                    aria-label={`Rename ${t.name}`}
                    onClick={() => startRename(t.id, t.name)}
                  >
                    <Pencil size={11} />
                  </button>
                  <button
                    className="ks-chip h-7 w-7"
                    aria-label={`Remove ${t.name} tab`}
                    onClick={() => {
                      if (tab === t.id) setTab('all');
                      removeArchiveTab(t.id);
                    }}
                  >
                    <X size={12} />
                  </button>
                </>
              )}
            </span>
          ),
        )}
      </div>
      <div className="ks-archive-category-actions">
        {adding ? (
          <span className="flex items-center gap-1">
            <input
              className="w-28 rounded bg-black/30 px-2 py-1 text-sm text-paper outline-none"
              placeholder="tab name"
              aria-label="New tab name"
              value={newName}
              autoFocus
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') commitNewTab();
                if (e.key === 'Escape') setAdding(false);
              }}
            />
            <button className="ks-chip h-7 w-7" aria-label="Create tab" onClick={commitNewTab}>
              <Check size={13} />
            </button>
          </span>
        ) : (
          <button className="ks-tool" onClick={() => setAdding(true)}>
            <Plus size={13} /> New tab
          </button>
        )}
      </div>

      <TicketCompanion />
      <FoundPhotos />
    </ViewShell>
  );
}
