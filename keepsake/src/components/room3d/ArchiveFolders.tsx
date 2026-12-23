import {createPortal, useFrame, useThree, type ThreeEvent} from '@react-three/fiber';
import {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {ARCHIVE_DRAWER} from '../../lib/roomHotspots';
import {motionFactor, MOTION} from '../../lib/motion';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import type {ArchiveFile} from '../../lib/archiveFiles';
import {ARCHIVE_DRAWER_OPEN_Z} from './RoomProps';

/** Folder sizes in metres, in the drawer's own space. */
const HEIGHT = 0.3;
const TAB_HEIGHT = 0.05;
const THICKNESS = 0.006;
/** The tab is bent back so its name faces someone standing over the drawer. */
const TAB_TILT = -0.55;
/** Folders stand almost upright. The one under the pointer comes up by most of a tab's height. */
const STAND = -0.08;
const RISE = 0.035;
/** Where the middle of a standing folder's tab is, measured from the folder's foot. */
const TAB_AT = new THREE.Vector3(
  0,
  HEIGHT + (TAB_HEIGHT / 2) * Math.cos(TAB_TILT),
  -THICKNESS / 2 + (TAB_HEIGHT / 2) * Math.sin(TAB_TILT),
).applyAxisAngle(new THREE.Vector3(1, 0, 0), STAND);
const COLORS = {
  all: {paper: '#87917b', ink: '#17271f'},
  favorites: {paper: '#b78e76', ink: '#362319'},
  tab: {paper: '#e4d7bb', ink: '#3a2a1c'},
} as const;

function drawLabel(canvas: HTMLCanvasElement, file: ArchiveFile) {
  const g = canvas.getContext('2d')!;
  const {paper, ink} = COLORS[file.kind];
  g.fillStyle = paper;
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = ink;
  g.textBaseline = 'middle';
  g.font = '600 58px Fraunces, Georgia, serif';
  let name = file.name;
  while (name.length > 1 && g.measureText(name).width > canvas.width - 44) name = name.slice(0, -2) + '…';
  g.fillText(name, 22, canvas.height / 2 + 4);
}

/**
 * The folders standing in the open filing-cabinet drawer. Passing a pointer or a finger over the tabs brings each
 * folder up in turn and nudges its neighbours apart, the way you flick through real files. The chosen folder
 * lifts out toward you.
 *
 * No tab leaves its place except the chosen one, which only comes straight up under the pointer. So the tab you
 * point at is always the folder you get, and the choice cannot run off on its own.
 */
export function ArchiveFolders({
  files,
  focus,
  pulled,
  onFocus,
  onPull,
  onView,
}: {
  files: ArchiveFile[];
  focus: number;
  pulled: string | null;
  onFocus: (index: number) => void;
  onPull: (index: number) => void;
  /** Where to stand to look into the drawer, or null once it is shut. */
  onView: (view: {position: THREE.Vector3; target: THREE.Vector3} | null) => void;
}) {
  const scene = useThree(s => s.scene);
  const camera = useThree(s => s.camera);
  const size = useThree(s => s.size);
  const reduced = useReducedMotion();
  const drawer = useMemo(() => {
    const found = scene.getObjectByName(ARCHIVE_DRAWER);
    return found instanceof THREE.Mesh ? found : null;
  }, [scene]);
  const box = useMemo(() => {
    if (!drawer) return null;
    drawer.geometry.computeBoundingBox();
    return drawer.geometry.boundingBox as THREE.Box3;
  }, [drawer]);

  // The model's four painted tabs and their rail stand where the real folders go.
  useEffect(() => {
    const stand = drawer?.children.filter(c => /^(Archive_Tab|ks_archive_rail)/.test(c.name)) ?? [];
    stand.forEach(c => (c.visible = false));
    return () => stand.forEach(c => (c.visible = true));
  }, [drawer]);

  // Stand over the open drawer, far enough back that its whole width fits a narrow phone.
  useEffect(() => {
    if (!drawer || !box || !drawer.parent) return;
    const open = new THREE.Matrix4()
      .compose(
        drawer.position
          .clone()
          .setZ((drawer.userData.ksDrawerRestZ ?? drawer.position.z) + ARCHIVE_DRAWER_OPEN_Z),
        drawer.quaternion,
        drawer.scale,
      )
      .premultiply(drawer.parent.matrixWorld);
    const target = new THREE.Vector3(
      (box.min.x + box.max.x) / 2,
      box.max.y - 0.02,
      box.max.z - 0.19,
    ).applyMatrix4(open);
    const front = new THREE.Vector3(0, 0, 1).transformDirection(open);
    const fov = camera instanceof THREE.PerspectiveCamera ? camera.fov : 50;
    const distance = Math.max(
      0.76,
      0.37 / (Math.tan(THREE.MathUtils.degToRad(fov) / 2) * (size.width / size.height)),
    );
    const position = target
      .clone()
      .addScaledVector(front, distance * 0.5)
      .setY(target.y + distance * 0.866);
    onView({position, target});
  }, [drawer, box, camera, size.width, size.height, onView]);
  useEffect(() => () => onView(null), [onView]);

  const labels = useMemo(
    () =>
      files.map(file => {
        const canvas = document.createElement('canvas');
        canvas.width = 384;
        canvas.height = 112;
        drawLabel(canvas, file);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8;
        return texture;
      }),
    [files],
  );
  useEffect(() => {
    let live = true;
    // The room's own lettering may still be loading the first time the drawer opens.
    void document.fonts?.load('600 58px Fraunces').then(() => {
      if (!live) return;
      labels.forEach((texture, i) => {
        drawLabel(texture.image as HTMLCanvasElement, files[i]);
        texture.needsUpdate = true;
      });
    });
    return () => {
      live = false;
      labels.forEach(texture => texture.dispose());
    };
  }, [labels, files]);

  const frame = useMemo(() => {
    if (!box) return null;
    const width = box.max.x - box.min.x - 0.07;
    return {
      width,
      tabWidth: width * 0.31,
      x: (box.min.x + box.max.x) / 2,
      y: box.max.y - 0.012 - TAB_HEIGHT - HEIGHT,
      frontWall: box.max.z - 0.03,
      // The last folder's tab stays clear of the cabinet top that the drawer slides under.
      first: box.max.z - 0.06,
      last: box.max.z - ARCHIVE_DRAWER_OPEN_Z + 0.045 - TAB_AT.z,
    };
  }, [box]);
  const count = files.length;
  const layout = useMemo(() => {
    if (!frame) return null;
    const reach = frame.first - frame.last;
    const gap = count > 1 ? Math.min(0.03, reach / (count - 1)) : 0.03;
    const first = frame.first - (reach - gap * (count - 1)) / 2;
    return {
      ...frame,
      gap,
      part: Math.asin((gap * 0.5) / (HEIGHT + TAB_HEIGHT)),
      // A very full drawer holds thinner folders, so they never stand inside one another.
      thin: Math.min(1, (gap * 0.6) / THICKNESS),
      z: Array.from({length: count}, (_, i) => first - gap * i),
    };
  }, [frame, count]);

  // Every folder is the same card, paper and tab, so they share one of each.
  const parts = useMemo(() => {
    if (!frame) return null;
    const card = (color: string, roughness: number) => new THREE.MeshStandardMaterial({color, roughness});
    return {
      body: new THREE.BoxGeometry(frame.width, HEIGHT, THICKNESS),
      paper: new THREE.BoxGeometry(frame.width * 0.88, 0.012, THICKNESS * 0.5),
      tab: new THREE.BoxGeometry(frame.tabWidth, TAB_HEIGHT, 0.003),
      label: new THREE.PlaneGeometry(frame.tabWidth * 0.96, TAB_HEIGHT * 0.84),
      manila: card('#d9c59a', 0.9),
      photos: card('#f4efe4', 0.8),
      all: card(COLORS.all.paper, 0.85),
      favorites: card(COLORS.favorites.paper, 0.85),
      tabCard: card(COLORS.tab.paper, 0.85),
    };
  }, [frame]);
  useEffect(() => () => Object.values(parts ?? {}).forEach(part => part.dispose()), [parts]);

  const folders = useRef<(THREE.Group | null)[]>([]);
  useFrame((_, dt) => {
    if (!layout) return;
    const t = motionFactor(dt, MOTION.drawer, reduced);
    folders.current.forEach((folder, i) => {
      if (!folder || i >= count) return;
      const z = layout.z[i];
      const out = files[i].id === pulled;
      // The neighbours of the chosen folder lean half a gap away from it.
      const part = i === focus - 1 ? layout.part : i === focus + 1 ? -layout.part : 0;
      folder.rotation.x = THREE.MathUtils.lerp(folder.rotation.x, out ? -0.95 : STAND + part, t);
      folder.position.y = THREE.MathUtils.lerp(
        folder.position.y,
        layout.y + (out ? 0.2 : i === focus ? RISE : 0),
        t,
      );
      folder.position.z = THREE.MathUtils.lerp(folder.position.z, z + (out ? 0.16 : 0), t);
    });
  });

  const tabs = useRef<(THREE.Mesh | null)[]>([]);
  const press = useRef<{x: number; y: number; pull: number | null} | null>(null);
  const wheel = useRef(0);
  const caster = useMemo(() => new THREE.Raycaster(), []);
  if (!drawer || !layout || !parts) return null;
  /** The folder whose tab is under the pointer or, between tabs, the one standing nearest that depth of the drawer. */
  const indexAt = (e: ThreeEvent<PointerEvent>) => {
    caster.set(e.ray.origin, e.ray.direction);
    const seen = caster.intersectObjects(tabs.current.filter(tab => tab !== null))[0];
    if (seen) return tabs.current.indexOf(seen.object as THREE.Mesh);
    const z = drawer.worldToLocal(e.point.clone()).z - TAB_AT.z;
    let best = 0;
    for (let i = 1; i < count; i++) if (Math.abs(layout.z[i] - z) < Math.abs(layout.z[best] - z)) best = i;
    return best;
  };

  return createPortal(
    <group name="ks_archive_folders">
      {/* One still sheet at tab height takes the pointer. */}
      <mesh
        position={[layout.x, layout.y + TAB_AT.y, (layout.frontWall + layout.last + TAB_AT.z) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={e => {
          e.stopPropagation();
          const i = indexAt(e);
          // A mouse has already chosen by hovering. A finger chooses with one tap and pulls with the next.
          press.current = {
            x: e.clientX,
            y: e.clientY,
            pull: e.pointerType === 'mouse' || i === focus ? i : null,
          };
          onFocus(i);
        }}
        onPointerMove={e => {
          e.stopPropagation();
          // A resting finger wobbles; only a real drag across the tabs moves on to the next folder.
          const from = e.pointerType === 'mouse' ? null : press.current;
          if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 10) return;
          onFocus(indexAt(e));
        }}
        onClick={e => {
          e.stopPropagation();
          if (e.delta <= 6 && press.current?.pull != null) onPull(press.current.pull);
        }}
        onWheel={e => {
          // One notch of the wheel steps one folder, for a drawer too full to point into exactly.
          e.stopPropagation();
          wheel.current += e.deltaY;
          if (Math.abs(wheel.current) < 40) return;
          onFocus(THREE.MathUtils.clamp(focus + Math.sign(wheel.current), 0, count - 1));
          wheel.current = 0;
        }}
        onPointerOver={() => {
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        <planeGeometry args={[layout.width + 0.06, layout.frontWall - layout.last - TAB_AT.z + 0.06]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {files.map((file, i) => (
        <group
          key={file.id}
          ref={el => {
            folders.current[i] = el;
          }}
          position={[layout.x, layout.y, layout.z[i]]}
          rotation={[STAND, 0, 0]}
          scale={[1, 1, layout.thin]}
        >
          <mesh position={[0, HEIGHT / 2, 0]} geometry={parts.body} material={parts.manila} />
          {file.count > 0 && (
            <mesh position={[0, HEIGHT + 0.004, 0]} geometry={parts.paper} material={parts.photos} />
          )}
          <group
            position={[
              ((i % 3) - 1) * (layout.width - layout.tabWidth) * 0.5,
              HEIGHT - 0.002,
              -THICKNESS / 2,
            ]}
            rotation={[TAB_TILT, 0, 0]}
          >
            <mesh
              ref={el => {
                tabs.current[i] = el;
              }}
              position={[0, TAB_HEIGHT / 2, 0]}
              geometry={parts.tab}
              material={file.kind === 'tab' ? parts.tabCard : parts[file.kind]}
            />
            <mesh position={[0, TAB_HEIGHT / 2, 0.002]} geometry={parts.label}>
              <meshStandardMaterial map={labels[i]} roughness={0.85} />
            </mesh>
          </group>
        </group>
      ))}
    </group>,
    drawer,
  );
}
