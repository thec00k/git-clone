import {queryStudyView, type WoodlandStudyView} from './woodlandStudy';
import {WoodlandStudyExterior} from './WoodlandStudyExterior';
import {DotGridWindow, type DotRoom} from './DotGridWindow';
import {WoodlandStudyControls} from './WoodlandStudyControls';
import {useActiveRoom} from './useActiveRoom';
import {BeachfrontScenery} from './BeachfrontScenery';
import {RoomSound} from './RoomSound';
import {RoomPerformance} from './RoomPerformance';
import {playRoomSound} from '../../lib/audio';
import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Canvas} from '@react-three/fiber';
import * as THREE from 'three';
import type {HotspotId} from '../../lib/hotspots';
import type {RoomFace} from '../../lib/roomLayout';
import type {Environment} from '../../types/app';
import type {Phase} from '../room/RoomFurniture';
import {StickerStore} from '../StickerStore';
import {useApp} from '../../store/appStore';
import {useNav} from '../../store/nav';
import {useListen} from '../../store/listen';
import {EyeCamera} from './RoomCamera';
import {startCamera} from './startCamera';
import {RoomModel} from './RoomModel';
import type {HotspotAction} from './RoomInteractions';
import {useRoomRenderProfile} from './useRoomRenderProfile';
import {SkyCastleScenery} from './SkyCastleScenery';
import {OutdoorWeather} from './OutdoorWeather';
import {RoomControls} from './RoomControls';
import {WalkJoystick} from './WalkJoystick';
import {RoomShadowQuality} from './RoomShadowQuality';
import {RoomRenderGate, ShaderWarmup} from './ShaderWarmup';
import {useWorkbench} from '../../store/workbench';
import {archiveFiles} from '../../lib/archiveFiles';
import {ArchiveFolders} from './ArchiveFolders';
import {ArchiveDrawerHud} from './ArchiveDrawerHud';
const CardBinders = lazy(() => import('../CardBinders').then(m => ({default: m.CardBinders})));
export function RoomScene3D({
  roomFace,
  setRoomFace,
  phase: basePhase,
  environment: baseEnvironment,
  tourFocus,
  touring,
  onOpenWindow,
  onOpenMusic,
  onOpenDoor,
  onOpenKeepsakes,
  onGo,
}: {
  roomFace: RoomFace;
  setRoomFace: (face: RoomFace) => void;
  phase: Phase;
  environment: Environment;
  tourFocus: HotspotId | null;
  touring: boolean;
  onOpenWindow: () => void;
  onOpenMusic: () => void;
  onOpenDoor: () => void;
  onOpenKeepsakes: () => void;
  onGo: (view: 'shelf' | 'atlas' | 'archive' | 'book' | 'guestbook') => void;
}) {
  const activeRoom = useActiveRoom();
  const study = activeRoom.study === true;
  // The dot-grid view is what every room shows outside its window; `?window=painted` brings back the
  // earlier scenery for comparison.
  const dotWindow =
    new URLSearchParams(window.location.search).get('window') !== 'painted' &&
    (study || ['beachfront', 'sky-castle', 'cyberpunk'].includes(activeRoom.id));
  const review = activeRoom.review === true;
  const [studyView, setStudyView] = useState<WoodlandStudyView | null>(
    review ? 'establishing' : study ? queryStudyView(window.location.search) : null,
  );
  const [studyPhase, setStudyPhase] = useState<Phase>('dusk');
  const [winter, setWinter] = useState(false);
  const phase = review ? studyPhase : basePhase;
  const environment = review
    ? {...baseEnvironment, season: (winter ? 'winter' : 'autumn') as Environment['season']}
    : baseEnvironment;
  const {phase: workbenchPhase, openBinder} = useWorkbench();
  const atWorkbench = workbenchPhase !== 'room';
  const quality = environment.roomQuality ?? 'balanced';
  // Each room/quality loads a different model, so its shaders are compiled before it is shown.
  const [warmedAsset, setWarmedAsset] = useState<string | null>(null);
  const shadersReady = warmedAsset === activeRoom.asset;
  const markShadersReady = useCallback(() => setWarmedAsset(activeRoom.asset), [activeRoom.asset]);
  const {
    discoveryOpen,
    isVisitor,
    view,
    archiveFolder,
    openArchiveFolder,
    filing: drawerOpen,
    setFiling,
  } = useNav();
  const [tabVisible, setTabVisible] = useState(!document.hidden);
  useEffect(() => {
    const change = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  const [viewRevision, setViewRevision] = useState(0);
  const [reading, setReading] = useState(false);
  const [displayCase, setDisplayCase] = useState(false);
  const [binderOpen, setBinderOpen] = useState(false);
  useEffect(() => {
    if (roomFace !== 'front' || touring) setReading(false);
  }, [roomFace, touring]);
  const lookAt = (face: RoomFace) => {
    setStudyView(null);
    setDisplayCase(false);
    setReading(false);
    setSeated(false);
    setShopOpen(false);
    setRoomFace(face);
    setViewRevision(v => v + 1);
  };
  const profile = useRoomRenderProfile(quality);
  const [seated, setSeated] = useState(false);
  useEffect(() => {
    if (atWorkbench || touring || seated) setDisplayCase(false);
  }, [atWorkbench, touring, seated]);
  useEffect(() => {
    if (workbenchPhase === 'leaving') setSeated(false);
  }, [workbenchPhase]);
  const [shopOpen, setShopOpen] = useState(false);
  // The owner's archive is the cabinet's real drawer, looked through here in the room.
  const filing = drawerOpen && !isVisitor;
  const cabinetOpen = filing || view === 'archive';
  const {bindScene} = useListen();
  const {state, setEnvironment} = useApp();
  const {archive, archiveTabs} = state;
  const files = useMemo(() => archiveFiles({archive, archiveTabs}), [archive, archiveTabs]);
  // The folder under the pointer is remembered by name, so adding or removing a tab never moves the choice.
  const [fileFocus, setFileFocus] = useState('all');
  const focused = Math.max(
    0,
    files.findIndex(file => file.id === fileFocus),
  );
  const focusFile = useCallback((index: number) => setFileFocus(files[index].id), [files]);
  const [pulling, setPulling] = useState<string | null>(null);
  const pullTimer = useRef<number | null>(null);
  const pullFolder = useCallback(
    (index: number) => {
      if (pullTimer.current != null) return;
      const id = files[index].id;
      setFileFocus(id);
      setPulling(id);
      // Long enough to watch the folder lift out of the drawer before its photographs take the screen.
      pullTimer.current = window.setTimeout(
        () => {
          pullTimer.current = null;
          setPulling(null);
          openArchiveFolder(id);
        },
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 480,
      );
    },
    [files, openArchiveFolder],
  );
  useEffect(
    () => () => {
      if (pullTimer.current != null) window.clearTimeout(pullTimer.current);
    },
    [],
  );
  const [drawerView, setDrawerView] = useState<{position: THREE.Vector3; target: THREE.Vector3} | null>(null);

  const stand = useCallback(() => {
    setShopOpen(false);
    setSeated(false);
  }, []);

  const sit = useCallback(() => {
    setRoomFace('front');
    setReading(false);
    setSeated(true);
    onGo('book');
  }, [setRoomFace, onGo]);

  const openCraft = useCallback(() => {
    if (isVisitor) return;
    playRoomSound('drawer', environment.ambienceVolume);
    setShopOpen(true);
  }, [environment.ambienceVolume, isVisitor]);
  const toggleLamp = useCallback(
    () => setEnvironment({lampOn: !environment.lampOn}),
    [setEnvironment, environment.lampOn],
  );
  const toggleCeiling = useCallback(
    () => setEnvironment({ceilingOn: environment.ceilingOn === false}),
    [setEnvironment, environment.ceilingOn],
  );

  const openArchive = useCallback(() => {
    if (drawerOpen) return;
    playRoomSound('drawer', environment.ambienceVolume);
    if (isVisitor) onGo('archive');
    else setFiling(true);
  }, [drawerOpen, environment.ambienceVolume, isVisitor, onGo, setFiling]);
  const closeFiles = useCallback(() => {
    playRoomSound('drawer', environment.ambienceVolume);
    setFiling(false);
  }, [environment.ambienceVolume, setFiling]);

  useEffect(() => {
    bindScene({
      sit,
      stand,
      openDrawer: openCraft,
      openArchive,
      openDoor: onOpenDoor,
      toggleLamp,
      toggleCeiling,
      seated,
      shopOpen,
    });
    return () => bindScene(null);
  }, [
    bindScene,
    seated,
    shopOpen,
    sit,
    stand,
    onOpenDoor,
    toggleLamp,
    toggleCeiling,
    openCraft,
    openArchive,
  ]);

  const activate = (id: HotspotAction) => {
    if (id === 'window') onOpenWindow();
    else if (id === 'crt') onOpenMusic();
    else if (id === 'book') onGo('book');
    else if (id === 'archive') openArchive();
    else if (id === 'guestbook') onGo('guestbook');
    else if (id === 'map') onGo('atlas');
    else if (id === 'shelf') onGo('shelf');
  };

  useEffect(() => {
    if (touring) stand();
  }, [touring, stand]);

  useEffect(() => {
    if (touring) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      if (e.key === 'Escape' && shopOpen) {
        e.preventDefault();
        setShopOpen(false);
        return;
      }
      if (e.key === 'Escape' && seated) {
        e.preventDefault();
        stand();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [touring, seated, shopOpen, stand]);

  return (
    <div
      className="ks-room3d"
      data-room-face={roomFace}
      data-study={study ? 'woodland' : undefined}
      data-study-view={review ? (studyView ?? 'free') : undefined}
      data-study-season={study ? environment.season : undefined}
      data-workbench={workbenchPhase}
      data-seated={seated ? '1' : '0'}
      data-ceiling={environment.ceilingOn !== false ? '1' : '0'}
      data-lamp={environment.lampOn ? '1' : '0'}
      data-archive-open={cabinetOpen ? '1' : '0'}
      aria-label="The scrapbook room"
    >
      <RoomSound environment={environment} face={roomFace} reading={workbenchPhase === 'editing'} />
      <div className="ks-room3d-picture" role="group" aria-label="Interactive room">
        <Canvas
          frameloop={tabVisible && !discoveryOpen && !binderOpen ? 'always' : 'demand'}
          camera={{
            ...startCamera(activeRoom.views.front),
            fov: seated ? 38 : activeRoom.fov,
            near: 0.08,
            far: 40,
          }}
          dpr={[1, profile.dpr]}
          // Always on: Balanced turns shadows off with RoomShadowQuality instead, without rebuilding every shader.
          // Named explicitly: a bare `shadows` asks for the soft type, which three.js no longer supports and swaps
          // for this one on the first shadow pass. That swap changes every shader and built each one twice.
          shadows="percentage"
          // Reading shader logs after every compile is a blocking round trip per program; keep it for development.
          onCreated={({gl}) => {
            gl.debug.checkShaderErrors = import.meta.env.DEV;
          }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: activeRoom.id === 'beachfront' ? 1.12 : 1.05,
            failIfMajorPerformanceCaveat: false,
            powerPreference: 'default',
          }}
        >
          <color
            attach="background"
            args={[
              activeRoom.id === 'cyberpunk'
                ? '#070b20'
                : phase === 'night'
                  ? '#12161c'
                  : phase === 'dusk'
                    ? '#2a1c14'
                    : '#5a6570',
            ]}
          />
          <RoomPerformance />
          <RoomShadowQuality enabled={profile.shadows} />
          <RoomRenderGate ready={shadersReady} />
          <Suspense fallback={null}>
            <RoomModel
              phase={phase}
              environment={environment}
              tourFocus={tourFocus}
              seated={seated}
              drawerOpen={shopOpen}
              cabinetOpen={cabinetOpen}
              onActivate={activate}
              onOpenArchive={openArchive}
              onOpenDrawer={openCraft}
              onSit={sit}
              onOpenDoor={onOpenDoor}
              onToggleLamp={toggleLamp}
              onToggleCeiling={toggleCeiling}
            />
            {dotWindow ? (
              <>
                <DotGridWindow
                  room={study ? 'woodland' : (activeRoom.id as DotRoom)}
                  season={environment.season}
                  phase={phase}
                  weather={environment.weather}
                />
                {environment.weather !== 'clear' && activeRoom.id !== 'sky-castle' && (
                  <OutdoorWeather
                    kind={environment.weather}
                    count={profile.particles}
                    room={study ? 'woodland' : (activeRoom.id as 'beachfront' | 'cyberpunk')}
                  />
                )}
              </>
            ) : (
              <>
                {study && <WoodlandStudyExterior season={environment.season} phase={phase} />}
                {study && environment.weather !== 'clear' && (
                  <OutdoorWeather kind={environment.weather} count={profile.particles} room="woodland" />
                )}
                {activeRoom.id === 'beachfront' && (
                  <BeachfrontScenery phase={phase} environment={environment} particles={profile.particles} />
                )}
                {activeRoom.id === 'sky-castle' && (
                  <SkyCastleScenery phase={phase} environment={environment} />
                )}
                {activeRoom.id === 'cyberpunk' && environment.weather !== 'clear' && (
                  <OutdoorWeather kind={environment.weather} count={profile.particles} room="cyberpunk" />
                )}
              </>
            )}
            {filing && (
              <ArchiveFolders
                files={files}
                focus={focused}
                pulled={view === 'archiveFolder' ? archiveFolder : pulling}
                onFocus={focusFile}
                onPull={pullFolder}
                onView={setDrawerView}
              />
            )}
            <ShaderWarmup key={activeRoom.asset} onReady={markShadersReady} />
          </Suspense>
          <EyeCamera
            studyView={study ? studyView : null}
            displayCase={displayCase}
            drawerView={drawerView}
            workbench={atWorkbench}
            reading={reading}
            face={roomFace}
            seated={seated}
            touring={touring}
            viewRevision={viewRevision}
          />
        </Canvas>
      </div>
      {review && !touring && !atWorkbench && (
        <WoodlandStudyControls
          view={studyView}
          onView={v => {
            setStudyView(v);
            setDisplayCase(false);
            setReading(false);
            setSeated(false);
            setShopOpen(false);
            setRoomFace('front');
            setViewRevision(n => n + 1);
          }}
          winter={winter}
          onWinter={setWinter}
          phase={studyPhase}
          onPhase={setStudyPhase}
        />
      )}
      <div id="ks-workbench-controls" className="ks-workbench-controls" />
      {binderOpen && !isVisitor && (
        <Suspense fallback={<p>Opening binders…</p>}>
          <CardBinders
            onPick={id => {
              setBinderOpen(false);
              openBinder(id);
            }}
            onClose={() => setBinderOpen(false)}
          />
        </Suspense>
      )}
      {filing && view === 'room' && !pulling && (
        <ArchiveDrawerHud
          files={files}
          focus={focused}
          onFocus={focusFile}
          onPull={pullFolder}
          onClose={closeFiles}
        />
      )}
      {!touring && !atWorkbench && !seated && !filing && <WalkJoystick />}
      {!touring && !atWorkbench && !filing && (
        <RoomControls
          onSettings={onOpenWindow}
          onKeepsakes={onOpenKeepsakes}
          onCardBinders={() => setBinderOpen(true)}
          onDisplayCase={() => {
            setRoomFace('right');
            setSeated(false);
            setReading(false);
            setDisplayCase(true);
            setViewRevision(v => v + 1);
          }}
          onLibrary={() => onGo('shelf')}
          onReading={() => {
            setDisplayCase(false);
            setRoomFace('front');
            setSeated(false);
            setReading(true);
            setViewRevision(v => v + 1);
          }}
          seated={seated}
          environment={environment}
          onBook={() => onGo('book')}
          onFiles={openArchive}
          onSeat={seated ? stand : sit}
          onDoor={onOpenDoor}
          onMusic={onOpenMusic}
          onLamp={toggleLamp}
          onCeiling={toggleCeiling}
          onLook={face => {
            stand();
            lookAt(face);
          }}
          onDrawer={openCraft}
        />
      )}
      {shopOpen && <StickerStore onClose={() => setShopOpen(false)} />}
    </div>
  );
}
