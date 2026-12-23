import {SpotifyVolume} from './SpotifyVolume';
import {SpotifyEmbed} from './SpotifyEmbed';
import {useState} from 'react';
import {ExternalLink, Music, Square, Play, Pause} from 'lucide-react';
import {useApp} from '../store/appStore';
import {useCrtPlayerSlot} from '../store/spotifyUi';
import {usePlayerPlace} from '../hooks/usePlayerPlace';
import {playlistEmbedId} from '../lib/spotify';
/** Keeps playing while hidden. It shows only in the sound settings, which open from the CRT or the Room menu. */
export function SpotifyDock() {
  const {environment, activeBook, setEnvironment} = useApp();
  const {slot, controls, nowPlaying} = useCrtPlayerSlot();
  const place = usePlayerPlace(slot);
  const [reload, setReload] = useState(0);
  const embedId = activeBook?.playlistUri ? playlistEmbedId(activeBook.playlistUri) : null;
  if (environment.musicProvider !== 'spotify' || !embedId) return null;
  return (
    <section
      data-music-controls
      className="ks-spotify-dock"
      hidden={!slot}
      aria-label="Spotify music player"
      style={place}
    >
      <div className="ks-music-dock-bar">
        <span>
          <Music size={15} /> Spotify
        </span>
        {controls && environment.musicOn && (
          <button aria-label="Toggle Spotify playback" title="Play or pause" onClick={controls.toggle}>
            {nowPlaying && !nowPlaying.paused ? <Pause size={14} /> : <Play size={14} />}
          </button>
        )}
        <SpotifyVolume />
        {environment.musicOn && (
          <button
            aria-label="Stop Spotify playback"
            title="Stop playback and close the player"
            onClick={() => setEnvironment({musicOn: false})}
          >
            <Square size={14} />
          </button>
        )}
        <a
          href={`https://open.spotify.com/playlist/${embedId}`}
          target="_blank"
          rel="noreferrer"
          aria-label="Open playlist in Spotify"
        >
          <ExternalLink size={15} />
        </a>
      </div>
      <div className="ks-music-player-body">
        {environment.musicOn ? (
          <SpotifyEmbed key={`${embedId}-${reload}`} id={embedId} height={352} />
        ) : (
          <button className="ks-music-start" onClick={() => setEnvironment({musicOn: true})}>
            Open player
          </button>
        )}
        <div className="ks-music-player-help">
          <span role="status">
            {nowPlaying
              ? `${nowPlaying.paused ? 'Paused' : 'Now playing'}: ${nowPlaying.title}`
              : 'Use Spotify’s playback controls.'}
          </span>
          <button
            onClick={() => {
              setReload(v => v + 1);
              setEnvironment({musicOn: true});
            }}
          >
            Reload player
          </button>
        </div>
      </div>
    </section>
  );
}
