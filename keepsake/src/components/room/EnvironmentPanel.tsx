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
import {LearnMore} from '../LearnMore';
import {VIEW_AS_LABEL} from '../../lib/permissions';
import type {TimeMode, ViewAs, Weather} from '../../types/app';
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
  const {state, environment, setEnvironment, setProfile, flushSave, recordProgress} = useApp();
  const saveStatus = useSaveStatus();
  const {startTour, isVisitor, viewAs, setViewAs} = useNav();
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
          <h2>Room settings</h2>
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
              <label className="block my-4">
                Graphics quality
                <select
                  aria-label="Graphics quality"
                  value={environment.roomQuality ?? 'balanced'}
                  onChange={e => setEnvironment({roomQuality: e.target.value as 'balanced' | 'high'})}
                >
                  <option value="balanced">Balanced · smoother</option>
                  <option value="high">High · more detail</option>
                </select>
              </label>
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
                  <label className="block mb-3">
                    See your room as
                    <select
                      name="viewAs"
                      aria-label="See your room as"
                      value={viewAs}
                      onChange={e => {
                        const v = e.target.value as ViewAs;
                        setViewAs(v);
                        if (v === 'owner') return;
                        recordProgress({previewedAsVisitor: true});
                        onClose();
                      }}
                    >
                      {(['owner', 'close', 'friend', 'public'] as ViewAs[]).map(v => (
                        <option key={v} value={v}>
                          {VIEW_AS_LABEL[v]}
                        </option>
                      ))}
                    </select>
                  </label>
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
                  <p className="text-sm mt-3">Friends see only the books you mark Friends or Public.</p>
                  <LearnMore>
                    <p>
                      They can open those books and leave a sticky note of up to 20 characters. New notes wait
                      for your approval. Set who can see each book on the bookshelf.
                    </p>
                  </LearnMore>
                </div>
              )}
              {!isVisitor && <BlockedPeople />}
              <DiscoveryPreferences />
              <p className="my-3">
                <a className="underline" href="/privacy.html" target="_blank" rel="noreferrer">
                  Read the privacy page
                </a>
              </p>
            </>
          )}
          {section === 'saving' && (
            <>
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
                  <option value="original">Keep the original</option>
                  <option value="display">Save space with a smaller copy</option>
                </select>
              </label>
              <StorageSummary />
              <AccountBackup />
              <RoomBackup />
              <OfflineRoom />
              <LearnMore>
                <p>
                  Your room is saved in this browser. Download a backup before you clear browser data or
                  change devices. You can add up to 100 photos or 200 MB at a time. Photos you already saved
                  as a smaller copy need to be added again to keep the original.
                </p>
              </LearnMore>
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
                Room as a list: {preview ? 'On' : 'Off'}
              </button>
              <p>A list of everything in the room, for keyboards and screen readers.</p>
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
