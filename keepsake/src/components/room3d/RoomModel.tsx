import {DustBunnies} from './DustBunnies';
import {HolidayDecor} from './HolidayDecor';
import {WoodlandKeepsakes} from './WoodlandKeepsakes';
import {HearthFire} from './HearthFire';
import {WindowDustMotes} from './WindowDustMotes';
import {Vector3} from 'three';
import {TimeCapsuleChest} from './TimeCapsuleChest';
import {CabinetPhoto} from './CabinetPhoto';
import {HungPhotos} from './HungPhotos';
import {NeonAtmosphere} from './NeonAtmosphere';
import {SkyCastleFinish} from './SkyCastleFinish';
import {NeonExtras} from './NeonExtras';
import {useNav} from '../../store/nav';
import {useApp} from '../../store/appStore';
import {CoastalInteractions} from './CoastalInteractions';
import {useActiveRoom} from './useActiveRoom';
import {MemoryObjects} from './MemoryObjects';
import {Suspense, useMemo} from 'react';
import {RoomWorldMap} from './RoomWorldMap';
import type {HotspotId} from '../../lib/hotspots';
import type {Environment} from '../../types/app';
import type {Phase} from '../room/RoomFurniture';
import {collectHotspotRoots, HotspotAnchor, type HotspotAction} from './RoomInteractions';
import {RoomLights} from './RoomLighting';
import {
  DeskDrawer,
  ArchiveCabinet,
  DeskAssembly,
  LampFixture,
  DeskClock,
  CeilingSwitch,
  ChairSit,
  RoomDoor,
  DrawerPrompt,
} from './RoomProps';
import {useRoomAsset} from './useRoomAsset';
import {WorkbenchBook} from './WorkbenchBook';
import {useWorkbench} from '../../store/workbench';
import {FurnitureModels} from './FurnitureModels';
import {ArtifactDisplayCase, DisplayCaseLights} from './ArtifactDisplayCase';
import {ChairFloorContact} from './ChairFloorContact';
import {PropRefinements} from './PropRefinements';
export function RoomModel({
  phase,
  environment,
  tourFocus,
  seated,
  drawerOpen,
  cabinetOpen,
  onActivate,
  onOpenArchive,
  onOpenDrawer,
  onSit,
  onOpenDoor,
  onToggleLamp,
  onToggleCeiling,
}: {
  phase: Phase;
  environment: Environment;
  tourFocus: HotspotId | null;
  seated: boolean;
  drawerOpen: boolean;
  cabinetOpen: boolean;
  onActivate: (id: HotspotAction) => void;
  onOpenArchive: () => void;
  onOpenDrawer: () => void;
  onSit: () => void;
  onOpenDoor: () => void;
  onToggleLamp: () => void;
  onToggleCeiling: () => void;
}) {
  const {isVisitor} = useNav();
  const {phase: workbenchPhase, binderId} = useWorkbench();
  const {setEnvironment, activeBook} = useApp();
  const hasDeskBook = !!binderId || !!activeBook;
  const study = useActiveRoom().study === true;
  const coastal = useActiveRoom().id === 'beachfront';
  const neon = useActiveRoom().id === 'cyberpunk';
  const skyCastle = useActiveRoom().id === 'sky-castle';
  const cloned = useRoomAsset(phase, environment);
  const hearthPosition = useMemo(
    () => cloned.getObjectByName('Hearth_Light')?.getWorldPosition(new Vector3()),
    [cloned],
  );
  const roots = useMemo(() => collectHotspotRoots(cloned), [cloned]);

  return (
    <group>
      <primitive
        object={cloned}
        onClick={
          coastal
            ? (e: import('@react-three/fiber').ThreeEvent<MouseEvent>) => {
                if (coastal && e.object.name.startsWith('Beachfront_Casement_') && e.delta <= 4) {
                  e.stopPropagation();
                  setEnvironment({coastalWindowOpen: environment.coastalWindowOpen === false});
                }
              }
            : undefined
        }
      />
      {coastal && <CoastalInteractions scene={cloned} open={environment.coastalWindowOpen !== false} />}
      <MemoryObjects scene={cloned} onBook={() => onActivate('book')} />
      <CabinetPhoto scene={cloned} />
      <HungPhotos />
      {neon && (
        <>
          <NeonAtmosphere scene={cloned} />
          <NeonExtras />
        </>
      )}
      {skyCastle && <SkyCastleFinish scene={cloned} phase={phase} />}
      {!study && (
        <>
          <FurnitureModels scene={cloned} />
          <PropRefinements scene={cloned} />
        </>
      )}
      <DisplayCaseLights />
      <Suspense fallback={null}>
        <ArtifactDisplayCase />
      </Suspense>
      <Suspense fallback={null}>
        <TimeCapsuleChest />
      </Suspense>
      <Suspense fallback={null}>
        <WorkbenchBook roomScene={cloned} />
      </Suspense>
      {!study && <ChairFloorContact scene={cloned} />}
      {study && <HolidayDecor />}
      {study && <WoodlandKeepsakes scene={cloned} />}
      {coastal && <HolidayDecor room="beachfront" />}
      {neon && <HolidayDecor room="cyberpunk" />}
      {skyCastle && <HolidayDecor room="sky-castle" />}
      {(study || coastal) && <DustBunnies />}
      {study && <WindowDustMotes phase={phase} />}
      {study && hearthPosition && (
        <HearthFire phase={phase} lit={environment.season === 'winter' || environment.season === 'autumn'} />
      )}
      <Suspense fallback={null}>
        <RoomWorldMap scene={cloned} onOpen={() => onActivate('map')} />
      </Suspense>
      <DeskDrawer scene={cloned} open={drawerOpen} />
      <ArchiveCabinet
        scene={cloned}
        open={cabinetOpen}
        active={tourFocus === 'archive'}
        onOpen={onOpenArchive}
      />
      <DeskAssembly scene={cloned} timeMode={environment.timeMode} />
      <LampFixture scene={cloned} on={environment.lampOn} onToggle={onToggleLamp} />
      <DeskClock scene={cloned} timeMode={environment.timeMode} />
      <CeilingSwitch scene={cloned} on={environment.ceilingOn !== false} onToggle={onToggleCeiling} />
      <ChairSit scene={cloned} seated={seated} onSit={onSit} />
      <RoomDoor scene={cloned} onOpen={onOpenDoor} />
      <RoomLights phase={phase} environment={environment} scene={cloned} />
      {!isVisitor && !drawerOpen && workbenchPhase === 'room' && (
        <DrawerPrompt scene={cloned} onOpen={onOpenDrawer} />
      )}
      {workbenchPhase === 'room' &&
        roots
          .filter(({id}) => id !== 'archive' && id !== 'shelf' && (id !== 'book' || hasDeskBook))
          .map(({id, object}) => (
            <HotspotAnchor
              key={id}
              id={id}
              object={object}
              active={tourFocus === id}
              onActivate={() => onActivate(id)}
              prompt={seated && !drawerOpen && id === 'book' ? 'Open the scrapbook' : undefined}
              ariaLabel={neon && id === 'map' ? 'Holographic world map' : undefined}
            />
          ))}
    </group>
  );
}
