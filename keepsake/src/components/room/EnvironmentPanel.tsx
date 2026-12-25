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
import {useRef} from 'react';
import {Lamp, Library, Lightbulb} from 'lucide-react';
import {useApp, useSaveStatus} from '../../store/appStore';
import {useNav} from '../../store/nav';
import {useListen} from '../../store/listen';
import {useFocusTrap} from '../../hooks/useFocusTrap';
import {VolumeSlider} from '../VolumeSlider';
import {LearnMore} from '../LearnMore';
import {UiSwitch} from '../UiSwitch';
import {VIEW_AS_LABEL} from '../../lib/permissions';
import type {Environment, TimeMode, ViewAs, Weather} from '../../types/app';
import {SeasonSettings} from './SeasonSettings';
const sections = {
  appearance: 'Room',
  music: 'Sound',
  more: 'More',
};
export type SettingsSection = keyof typeof sections;
/** Sits at the side of the screen, with the room still live beside it, so every change can be watched. */
export function EnvironmentPanel({
  onClose,
  section,
  onSection,
}: {
  onClose: () => void;
  section: SettingsSection;
  onSection: (section: SettingsSection) => void;
}) {
  const {state, environment, setEnvironment, setProfile, flushSave, recordProgress} = useApp();
  const saveStatus = useSaveStatus();
  const {startTour, isVisitor, viewAs, setViewAs} = useNav();
  const {preview, setPreview} = useListen();
  const room = environment.roomTheme ?? 'woodland';
  const panel = useRef<HTMLDivElement>(null);
  useFocusTrap(panel, onClose);
  return (
    <div ref={panel} className="ks-panel ks-settings" role="dialog" aria-label="Room settings">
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
            onClick={() => onSection(id as SettingsSection)}
          >
            {label}
          </button>
        ))}
      </nav>
      <section aria-label={sections[section]}>
        {section === 'appearance' && (
          <>
            {!isVisitor && (
              <div className="mb-3">
                <ShopRoomVariants />
              </div>
            )}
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
            <div className="mb-3">
              <span className="text-sm text-paper/60">Lights</span>
              <UiSwitch
                checked={environment.lampOn}
                onChange={() => setEnvironment({lampOn: !environment.lampOn})}
              >
                <Lamp size={16} />
                {room === 'cyberpunk' ? 'Lava lamp' : 'Desk lamp'}
              </UiSwitch>
              <UiSwitch
                checked={environment.ceilingOn !== false}
                onChange={() => setEnvironment({ceilingOn: environment.ceilingOn === false})}
              >
                <Lightbulb size={16} />
                Ceiling light
              </UiSwitch>
              <UiSwitch
                checked={environment.shelfLit}
                onChange={() => setEnvironment({shelfLit: !environment.shelfLit})}
              >
                <Library size={16} />
                Bookshelf lights
              </UiSwitch>
              {!isVisitor && (
                <UiSwitch
                  checked={environment.displayCaseLit !== false}
                  onChange={() => setEnvironment({displayCaseLit: environment.displayCaseLit === false})}
                >
                  <Lightbulb size={16} />
                  Display case
                </UiSwitch>
              )}
              {room === 'beachfront' && (
                <UiSwitch
                  checked={environment.coastalWindowOpen !== false}
                  onChange={() =>
                    setEnvironment({coastalWindowOpen: environment.coastalWindowOpen === false})
                  }
                >
                  Ocean window open
                </UiSwitch>
              )}
            </div>
            {room === 'cyberpunk' && (
              <>
                <label className="block my-3">
                  Infinity mirror
                  <select
                    aria-label="Infinity mirror"
                    value={environment.cloudPalette ?? 'multicolor'}
                    onChange={e =>
                      setEnvironment({cloudPalette: e.target.value as Environment['cloudPalette']})
                    }
                  >
                    <option value="multicolor">Multicolor</option>
                    <option value="crt">Match CRT</option>
                    <option value="off">Off</option>
                  </select>
                </label>
                <label className="block my-3">
                  Time capsule
                  <select
                    aria-label="Time capsule finish"
                    value={environment.capsuleFinish ?? 'metal'}
                    onChange={e =>
                      setEnvironment({capsuleFinish: e.target.value as Environment['capsuleFinish']})
                    }
                  >
                    <option value="metal">Metallic</option>
                    <option value="wood">Attic wood</option>
                  </select>
                </label>
              </>
            )}
            <details>
              <summary>More options</summary>
              <label className="block my-3">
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
              {!isVisitor && <MemoryAtmosphereSettings />}
            </details>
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
        {section === 'more' && (
          <>
            <details name="ks-settings-more">
              <summary>Privacy</summary>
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
            </details>
            <details name="ks-settings-more">
              <summary>Storage</summary>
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
            </details>
            <details name="ks-settings-more">
              <summary>Help</summary>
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
            </details>
          </>
        )}
      </section>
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
      <div className="ks-seg" role="group" aria-labelledby={`ks-seg-${label}`}>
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
