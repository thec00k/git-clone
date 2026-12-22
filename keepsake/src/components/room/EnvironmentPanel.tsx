import {RoomBackup} from '../RoomBackup';
import {AccountBackup} from '../AccountBackup';
import {BlockedPeople} from '../BlockedPeople';
import {MemoryAtmosphereSettings} from '../MemoryAtmosphereSettings';
import {OfflineRoom} from '../OfflineRoom';
import {AssetCredits} from '../AssetCredits';

import {DiscoveryPreferences} from '../Discoveries';
import {ShopRoomVariants} from '../ShopRoomVariants';
import {MusicSettings} from './MusicPanel';
import {StorageSummary} from '../StorageSummary';
import {useRef, useState} from 'react';
import {useApp, useSaveStatus} from '../../store/appStore';
import {useNav} from '../../store/nav';
import {useListen} from '../../store/listen';
import {useFocusTrap} from '../../hooks/useFocusTrap';
import {VolumeSlider} from '../VolumeSlider';
import type {TimeMode, Weather} from '../../types/app';
import {SeasonSettings} from './SeasonSettings';
const sections = {
  appearance: 'Room',
  music: 'Sound',
  discoveries: 'Privacy',
  saving: 'Storage',
  help: 'Help',
};
type Section = keyof typeof sections;
export function EnvironmentPanel({
  onClose,
  initialSection = 'appearance',
}: {
  onClose: () => void;
  initialSection?: Section;
}) {
  const {state, environment, setEnvironment, setProfile, flushSave} = useApp();
  const saveStatus = useSaveStatus();
  const {startTour, isVisitor} = useNav();
  const {preview, setPreview} = useListen();
  const [section, setSection] = useState<Section>(initialSection);
  const panel = useRef<HTMLDivElement>(null);
  useFocusTrap(panel, onClose);
  return (
    <div className="ks-settings-backdrop" onClick={onClose}>
      <div
        ref={panel}
        className="ks-panel ks-settings"
        role="dialog"
        aria-modal="true"
        aria-label="Room settings"
        onClick={e => e.stopPropagation()}
      >
        <header>
          <div>
            <h2>Room settings</h2>
            <p>Make yourself at home.</p>
          </div>
          <button className="ks-tool" onClick={onClose} aria-label="Close room settings">
            Done
          </button>
        </header>
        <nav aria-label="Settings sections">
          {Object.entries(sections).map(([id, label]) => (
            <button
              key={id}
              className="ks-tool"
              aria-pressed={section === id}
              onClick={() => setSection(id as Section)}
            >
              {label}
            </button>
          ))}
        </nav>
        <section aria-label={sections[section]}>
          {section === 'appearance' && (
            <>
              <h3>Light and scenery</h3>
              <Segment
                label="Time"
                value={environment.timeMode}
                options={['auto', 'day', 'dusk', 'night']}
                onChange={v => setEnvironment({timeMode: v as TimeMode})}
              />
              <SeasonSettings />
              <Segment
                label="Weather"
                value={environment.weather}
                options={['clear', 'rain', 'snow']}
                onChange={v => setEnvironment({weather: v as Weather})}
              />
              <p className="text-sm my-3">
                Rain and snow stay outdoors and appear through the window in every room.
              </p>
              <label className="block my-4">
                Graphics quality
                <select
                  aria-label="Graphics quality"
                  value={environment.roomQuality ?? 'balanced'}
                  onChange={e => setEnvironment({roomQuality: e.target.value as 'balanced' | 'high'})}
                >
                  <option value="balanced">Balanced · smoother and lighter</option>
                  <option value="high">High · detailed shadows and scenery</option>
                </select>
              </label>
              <details>
                <summary>About graphics quality</summary>
                <p className="text-sm">
                  Balanced saves power. High adds sharper rendering, shadows, and scenery detail. Your choice
                  applies across rooms.
                </p>
              </details>
              <p className="text-sm my-4">Quick light switches are in Room → Atmosphere.</p>
              {!isVisitor && (
                <>
                  <MemoryAtmosphereSettings />
                  <details className="my-4">
                    <summary>Choose a room</summary>
                    <ShopRoomVariants closeHint="Close settings to look around." />
                  </details>
                </>
              )}
            </>
          )}
          {section === 'music' && (
            <>
              <MusicSettings />
              <VolumeSlider
                id="ks-settings-ambience"
                label="Room sounds and weather"
                value={environment.ambienceVolume}
                onChange={ambienceVolume => setEnvironment({ambienceVolume})}
              />
              <label className="block my-3">
                <input
                  type="checkbox"
                  checked={environment.fireplaceSound !== false}
                  onChange={e => setEnvironment({fireplaceSound: e.target.checked})}
                />{' '}
                Hearth crackle (Woodland, autumn and winter)
              </label>
            </>
          )}
          {section === 'discoveries' && (
            <>
              {!isVisitor && (
                <div className="mb-5">
                  <h3>Friends and scrapbooks</h3>
                  <button
                    className="ks-tool"
                    aria-label="Allow friends to view shared scrapbooks and leave sticky notes"
                    aria-pressed={state.profile.allowFriendScrapbooks === true}
                    onClick={() =>
                      setProfile({allowFriendScrapbooks: state.profile.allowFriendScrapbooks !== true})
                    }
                  >
                    Friend scrapbook access: {state.profile.allowFriendScrapbooks ? 'On' : 'Off'}
                  </button>
                  <p className="text-sm mt-3">
                    Friends and close friends can open books marked Friends or Public from your desk or
                    bookshelf and leave a sticky note of up to 20 characters. Private books stay private. New
                    notes wait for your approval before other visitors see them. Change each book’s sharing
                    level on the bookshelf.
                  </p>
                </div>
              )}
              {!isVisitor && <BlockedPeople />}
              <h3>Your information</h3>
              <p className="my-3">
                <a className="underline" href="/privacy.html" target="_blank" rel="noreferrer">
                  Read the privacy page
                </a>
              </p>
              <h3>Little things to find</h3>
              <DiscoveryPreferences />
            </>
          )}
          {section === 'saving' && (
            <>
              <h3>Your memories</h3>
              <p role="status">
                {saveStatus === 'saved'
                  ? 'All changes saved on this device.'
                  : saveStatus === 'error'
                    ? 'Saving failed. Retry or download a backup before leaving.'
                    : 'Saving your latest changes…'}
              </p>
              {saveStatus === 'error' && (
                <button className="ks-tool my-3" onClick={() => void flushSave()}>
                  Try again
                </button>
              )}
              <label className="block my-3">
                New photo uploads
                <select
                  className="block w-full my-2"
                  aria-label="Photo preservation"
                  value={state.profile.preserveOriginals === false ? 'display' : 'original'}
                  onChange={e => setProfile({preserveOriginals: e.target.value === 'original'})}
                >
                  <option value="original">Keep original + smaller display copy</option>
                  <option value="display">Save space — display copy only</option>
                </select>
              </label>
              <p>
                Applies to future uploads. Originals stay on this device and are included in room backups.
                Existing resized photos need re-importing to preserve their source files.
              </p>
              <StorageSummary />
              <AccountBackup />
              <RoomBackup />
              <OfflineRoom />
              <p className="text-sm mt-4">
                This prototype saves in this browser. Keep a downloaded backup before clearing browser data or
                changing devices. If another tab saves first, this tab will protect its unsaved changes and
                ask you to reload.
              </p>
            </>
          )}
          {section === 'help' && (
            <>
              <label>
                Your name
                <input
                  aria-label="Your name"
                  value={state.profile.displayName}
                  maxLength={80}
                  onChange={e => setProfile({displayName: e.target.value})}
                />
              </label>
              <button className="ks-tool my-4" aria-pressed={preview} onClick={() => setPreview(!preview)}>
                Show accessible room navigation: {preview ? 'On' : 'Off'}
              </button>
              <p>Provides a readable list of room objects for keyboard and screen-reader navigation.</p>
              <button
                className="ks-tool my-4"
                onClick={() => {
                  onClose();
                  startTour();
                }}
              >
                Show me around
              </button>
              <AssetCredits />
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Segment({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="mb-3">
      <span className="text-sm text-paper/60" id={`ks-seg-${label}`}>
        {label}
      </span>
      <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-labelledby={`ks-seg-${label}`}>
        {options.map(o => (
          <button
            key={o}
            className={`ks-tool ${value === o ? 'ks-tool--accent' : ''}`}
            aria-pressed={value === o}
            onClick={() => onChange(o)}
          >
            {o.charAt(0).toUpperCase() + o.slice(1)}
          </button>
        ))}
      </div>
    </div>
  );
}
