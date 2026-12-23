import {useState} from 'react';
import {useApp} from '../store/appStore';
import {soundCloudUrl} from '../lib/soundcloud';
export function SoundCloudSetup() {
  const {environment, setEnvironment} = useApp();
  const [draft, setDraft] = useState(environment.soundCloudUrl ?? '');
  const [error, setError] = useState('');
  return (
    <>
      <p className="mb-3 text-sm">Paste a public profile, track or playlist link.</p>
      <form
        className="flex gap-2"
        onSubmit={e => {
          e.preventDefault();
          const url = soundCloudUrl(draft);
          if (!url) {
            setError('Paste a full public soundcloud.com profile, track or playlist link.');
            return;
          }
          setEnvironment({soundCloudUrl: url, musicProvider: 'soundcloud', musicOn: true});
          setError('');
        }}
      >
        <input
          className="min-w-0 flex-1 rounded bg-black/25 p-2"
          aria-label="SoundCloud profile or playlist link"
          placeholder="https://soundcloud.com/your-name/sets/playlist"
          value={draft}
          onChange={e => setDraft(e.target.value)}
        />
        <button className="ks-tool" type="submit">
          Use on CRT
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {environment.soundCloudUrl && (
        <button
          className="ks-tool mt-3"
          onClick={() => {
            setEnvironment({soundCloudUrl: undefined, musicOn: false});
            setDraft('');
          }}
        >
          Remove saved link
        </button>
      )}
    </>
  );
}
