import {useEffect, useMemo, useRef, useState} from 'react';
import {Html} from '@react-three/drei';
import {useFrame, useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {useApp} from '../../store/appStore';
import {useNav} from '../../store/nav';
import {useWorkbench} from '../../store/workbench';
import {loadImageFile} from '../../lib/image';
import {checkImportCapacity, checkStorageCapacity} from '../../lib/importLimits';
import {HANG_SLOTS, hungAt, setHungPhoto, type HangSpot} from '../../lib/hungPhotos';
import type {RoomThemeId} from '../../lib/roomThemes';
import type {ArchivePhoto} from '../../types/app';

type Vec = [number, number, number];
/**
 * Where each room strings its line and props its sill photos. The line starts on the window wall (`a`), right of
 * the window and above the filing cabinet, and crosses the corner to the right wall (`b`). Neon City's hexagon shelves
 * fill that corner, so its line crosses the left one. `sill` is the sill top (y), how far back the
 * photos stand (z) and their three places along it (x), clear of each room's own sill props.
 */
const PLACES: Record<RoomThemeId, {a: Vec; b: Vec; sill: {y: number; z: number; x: Vec}}> = {
  woodland: {a: [1.05, 2.0, -2.07], b: [2.43, 2.0, -1.2], sill: {y: 1.14, z: -1.97, x: [-0.16, 0.01, 0.18]}},
  beachfront: {
    a: [1.25, 2.58, -2.12],
    b: [2.49, 2.58, -1.0],
    sill: {y: 1.14, z: -2.05, x: [-0.16, 0.01, 0.18]},
  },
  cyberpunk: {
    a: [-1.35, 2.25, -2.12],
    b: [-2.49, 2.25, -1.2],
    sill: {y: 1.14, z: -2.05, x: [-0.16, 0.01, 0.18]},
  },
  'sky-castle': {
    a: [1.25, 2.05, -2.12],
    b: [2.49, 2.05, -1.2],
    sill: {y: 1.12, z: -2.05, x: [-1.03, -0.74, 0.42]},
  },
};
const SAG = 0.14;
/** Small fixed differences so no two photos hang or lean exactly alike. */
const TILT = [0.05, -0.035, 0.02, -0.06, 0.04];
const SILL_TURN = [0.28, -0.08, -0.3];
const PAPER = '#f4eedf';

/** The photo printed small, cropped from its centre to the print's shape. */
function usePrint(src: string, shape: number) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    let live = true;
    let made: THREE.Texture | null = null;
    const image = new Image();
    // A photo restored from the account comes from another origin; without this the canvas could not be drawn in 3D.
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (!live) return;
      const canvas = document.createElement('canvas');
      canvas.width = shape >= 1 ? 512 : Math.round(512 * shape);
      canvas.height = shape >= 1 ? Math.round(512 / shape) : 512;
      const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
      const w = image.width * scale,
        h = image.height * scale;
      canvas.getContext('2d')?.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      made = new THREE.CanvasTexture(canvas);
      made.colorSpace = THREE.SRGBColorSpace;
      made.anisotropy = 4;
      setTexture(made);
    };
    image.src = src;
    return () => {
      live = false;
      setTexture(null);
      made?.dispose();
    };
  }, [src, shape]);
  return texture;
}

/** An instant print: cream paper with a wider strip under the picture. `grip` is where it is held. */
function Print({photo, size, grip}: {photo: ArchivePhoto; size: number; grip: 'top' | 'bottom'}) {
  const shape = Math.min(1.25, Math.max(0.8, photo.aspect || 1));
  const texture = usePrint(photo.src, shape);
  const w = shape >= 1 ? size : size * shape,
    h = shape >= 1 ? size / shape : size;
  const edge = size * 0.07,
    foot = size * 0.2;
  const paperH = h + edge + foot;
  return (
    <group position={[0, grip === 'top' ? -paperH / 2 : paperH / 2, 0]}>
      <mesh castShadow>
        <boxGeometry args={[w + edge * 2, paperH, 0.002]} />
        <meshStandardMaterial color={PAPER} roughness={0.9} />
      </mesh>
      {/* Mounted only once the picture is ready: a material made without a picture would not pick one up later. */}
      {texture && (
        <mesh position={[0, (foot - edge) / 2, 0.0015]}>
          <planeGeometry args={[w, h]} />
          <meshStandardMaterial map={texture} roughness={0.7} />
        </mesh>
      )}
    </group>
  );
}

/** Lets a hanging print stir slightly, as if the room had a draught. Still when the system asks for less motion. */
function Sway({index, children}: {index: number; children: React.ReactNode}) {
  const group = useRef<THREE.Group>(null);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useFrame(({clock}) => {
    if (group.current && !still)
      group.current.rotation.z = TILT[index] + Math.sin(clock.elapsedTime * 0.7 + index * 1.9) * 0.018;
  });
  return (
    <group ref={group} rotation={[0, 0, TILT[index]]}>
      {children}
    </group>
  );
}

export function HungPhotos() {
  const {state, update, addArchivePhoto} = useApp();
  const {isVisitor} = useNav();
  // Like the room's other clickable things, the line and sill only answer while walking the room, not at the desk.
  const inRoom = useWorkbench().phase === 'room';
  const size = useThree(three => three.size),
    camera = useThree(three => three.camera);
  const [focus, setFocus] = useState<HangSpot | null>(null),
    [picking, setPicking] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null),
    alive = useRef(true);
  const place = PLACES[state.environment.roomTheme as RoomThemeId] ?? PLACES.woodland;
  const line = useMemo(() => {
    const a = new THREE.Vector3(...place.a),
      b = new THREE.Vector3(...place.b);
    const at = (t: number) =>
      a
        .clone()
        .lerp(b, t)
        .setY(a.y + (b.y - a.y) * t - SAG * 4 * t * (1 - t));
    const along = b.clone().sub(a).setY(0).normalize();
    // Level, square to the line and pointing into the room (towards its middle, x 0 z 0).
    const facing = new THREE.Vector3(-along.z, 0, along.x);
    if (facing.dot(at(0.5)) > 0) facing.negate();
    const twine = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(Array.from({length: 13}, (_, i) => at(i / 12))),
      48,
      0.004,
      6,
    );
    return {
      a,
      b,
      twine,
      facing,
      turn: Math.atan2(facing.x, facing.z),
      pegs: Array.from({length: HANG_SLOTS.line}, (_, i) => at(0.14 + (i * 0.72) / (HANG_SLOTS.line - 1))),
    };
  }, [place]);
  useEffect(() => () => line.twine.dispose(), [line]);
  const sillPegs = useMemo(
    () => place.sill.x.map(x => new THREE.Vector3(x, place.sill.y, place.sill.z)),
    [place],
  );
  const photoAt = (spot: HangSpot) =>
    hungAt(state, spot).map(id => (isVisitor ? undefined : state.archive.find(a => a.id === id)));
  const onLine = photoAt('line'),
    onSill = photoAt('sill');
  const hungIds = [...onLine, ...onSill].map(p => p?.id);

  const close = () => {
    setFocus(null);
    setPicking(null);
    setError('');
  };
  const look = (spot: HangSpot) => {
    setFocus(spot);
    setPicking(null);
  };
  // Opening the scrapbook from the close-up, or switching to a visitor's view, ends it.
  if (focus && (!inRoom || isVisitor)) close();
  // While a spot is being looked at the camera stands in front of it: further back on a narrow phone, so that every
  // place on the line or sill is on screen. Leaving the close-up, by any route, gives the camera back.
  useEffect(() => {
    if (!focus) return;
    const fov = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov);
    const standBack = (width: number, nearest: number, furthest: number) =>
      Math.min(
        furthest,
        Math.max(nearest, (width / 2 + 0.12) / (Math.tan(fov / 2) * (size.width / size.height))),
      );
    let eye: THREE.Vector3, target: THREE.Vector3;
    if (focus === 'line') {
      target = line.pegs[2].clone().setY(line.pegs[2].y - 0.1);
      const width = line.pegs[0].distanceTo(line.pegs[HANG_SLOTS.line - 1]) + 0.25;
      eye = target.clone().addScaledVector(line.facing, standBack(width, 1.2, 4));
    } else {
      const left = sillPegs[0].x,
        right = sillPegs[HANG_SLOTS.sill - 1].x;
      target = new THREE.Vector3((left + right) / 2, place.sill.y + 0.07, place.sill.z);
      eye = target.clone().add(new THREE.Vector3(0, 0.1, standBack(right - left + 0.13, 0.55, 3.2)));
    }
    window.dispatchEvent(
      new CustomEvent('ks-frame-view', {detail: {position: eye.toArray(), target: target.toArray()}}),
    );
    return () => {
      window.dispatchEvent(new CustomEvent('ks-frame-view', {detail: null}));
    };
  }, [focus, line, sillPegs, place, camera, size]);
  // The Room menu's "Hang photos" opens the line without having to find it first.
  useEffect(() => {
    const open = () => look('line');
    window.addEventListener('ks-hang-photos', open);
    return () => window.removeEventListener('ks-hang-photos', open);
  }, []);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!focus) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        close();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [focus]);
  const hang = (photoId: string | null, index = picking) => {
    if (!focus || index === null) return;
    const spot = focus;
    update(s => setHungPhoto(s, spot, index, photoId));
    setPicking(null);
  };
  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      await checkImportCapacity([file], state.archive.length);
      const image = await loadImageFile(file, state.profile.preserveOriginals !== false);
      await checkStorageCapacity(image.src.length);
      if (alive.current) hang(addArchivePhoto(image.src, image.aspect, [], image.original));
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Could not load photo');
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  const pointer = {
    onPointerOver: () => {
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      document.body.style.cursor = '';
    },
  };
  /** The + or × beside one peg while its spot is being looked at. */
  const pegButton = (spot: HangSpot, index: number, photo: ArchivePhoto | undefined, y: number) =>
    focus === spot && (
      <Html center position={[0, y, 0.03]}>
        <button
          className="ks-hang-peg"
          aria-label={photo ? `Take down photo ${index + 1}` : `Hang a photo on spot ${index + 1}`}
          aria-pressed={picking === index}
          onClick={() => (photo ? hang(null, index) : setPicking(picking === index ? null : index))}
        >
          {photo ? '×' : '+'}
        </button>
      </Html>
    );

  return (
    <group name="Hung_Photos">
      <mesh geometry={line.twine}>
        <meshStandardMaterial color="#c8b48c" roughness={1} />
      </mesh>
      {[line.a, line.b].map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.014, 10, 8]} />
          <meshStandardMaterial color="#3b2a1c" roughness={0.6} metalness={0.3} />
        </mesh>
      ))}
      {line.pegs.map((p, i) => (
        <group key={i} position={p} rotation={[0, line.turn, 0]}>
          <Sway index={i}>
            {/* The clothespin stays on the line whether or not it holds a photo. */}
            <mesh position={[0, -0.012, 0.004]}>
              <boxGeometry args={[0.014, 0.05, 0.012]} />
              <meshStandardMaterial color="#d9b98a" roughness={0.85} />
            </mesh>
            {onLine[i] && (
              <group position={[0, -0.014, 0]}>
                <Print photo={onLine[i]} size={0.18} grip="top" />
              </group>
            )}
          </Sway>
          {!isVisitor && inRoom && (
            <mesh
              position={[0, -0.13, 0.01]}
              onClick={e => {
                e.stopPropagation();
                if (e.delta < 4 && focus !== 'line') look('line');
              }}
              {...pointer}
            >
              <planeGeometry args={[0.24, 0.3]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          )}
          {pegButton('line', i, onLine[i], onLine[i] ? -0.3 : -0.07)}
        </group>
      ))}
      {sillPegs.map((p, i) => (
        <group key={i} position={p} rotation={[-0.2, SILL_TURN[i], 0]}>
          {onSill[i] && <Print photo={onSill[i]} size={0.1} grip="bottom" />}
          {!isVisitor && inRoom && (
            <mesh
              position={[0, 0.07, 0.005]}
              onClick={e => {
                e.stopPropagation();
                if (e.delta < 4 && focus !== 'sill') look('sill');
              }}
              {...pointer}
            >
              <planeGeometry args={[0.13, 0.15]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          )}
          {pegButton('sill', i, onSill[i], onSill[i] ? -0.035 : 0.06)}
        </group>
      ))}
      {focus && (
        // The tray sits just above the photos and grows upwards from there (see `.ks-hang-tray`), so it never covers them.
        <Html
          position={
            focus === 'line'
              ? line.pegs[2].clone().setY(line.pegs[2].y + 0.1)
              : [(sillPegs[0].x + sillPegs[2].x) / 2, place.sill.y + 0.2, place.sill.z]
          }
        >
          <div className="ks-hang-tray" role="group" aria-label="Photos to hang">
            {picking !== null && (
              <div className="ks-hang-strip">
                {state.archive
                  .filter(a => !hungIds.includes(a.id))
                  .map((a, i) => (
                    <button key={a.id} aria-label={`Hang photograph ${i + 1}`} onClick={() => hang(a.id)}>
                      <img src={a.src} alt="" loading="lazy" decoding="async" />
                    </button>
                  ))}
                <button className="ks-hang-new" disabled={busy} onClick={() => input.current?.click()}>
                  {busy ? 'Preparing…' : 'New photo'}
                </button>
              </div>
            )}
            <p role="status">
              {error ||
                (picking !== null
                  ? 'Pick a photo to hang here.'
                  : focus === 'line'
                    ? 'Press + to hang a photo on the line.'
                    : 'Press + to stand a photo on the sill.')}
            </p>
            <button aria-label="Return to room from hung photos" onClick={close}>
              Done
            </button>
            <input
              ref={input}
              hidden
              type="file"
              accept="image/*"
              aria-label="Choose a new photo to hang"
              onChange={e => {
                void upload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </Html>
      )}
    </group>
  );
}
