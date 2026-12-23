import {lazy, Suspense, use, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Html, useContextBridge} from '@react-three/drei';
import {useFrame, useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {useApp, AppContext} from '../../store/appStore';
import {useNav, NavContext} from '../../store/nav';
import {useWorkbench, Context as WorkbenchContext} from '../../store/workbench';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import {useLettering} from './MemoryObjects';
import {useActiveRoom} from './useActiveRoom';
import {WorldHtml} from './WorldHtml';
import {COVER_STYLES} from '../../types/scrapbook';
import {BookView} from '../BookView';
const CardBinders = lazy(() => import('../CardBinders').then(m => ({default: m.CardBinders})));
import {BINDER_COLORS} from '../../lib/cardBinders';
import {BookIdentityEditor} from '../BookIdentityEditor';
import {canSee} from '../../lib/permissions';
import {PageTurnContext, type PhysicalTurn} from '../../store/pageTurn';
import {pageTurnWeights, smootherstep, leftStackPose} from '../../lib/workbench';
import {MAX_FRAME_SECONDS, motionFactor, MOTION} from '../../lib/motion';
let bookAsset: ReturnType<GLTFLoader['loadAsync']> | undefined;
const loadBook = () =>
  (bookAsset ??= new GLTFLoader().loadAsync('/room/shared/scrapbook.glb').catch(error => {
    bookAsset = undefined;
    throw error;
  }));
const TURN_TARGETS = [1, 2, 3, 4].map(i => `Turn_${String(i * 25).padStart(3, '0')}`);
// Per-frame scratch: useFrame must not allocate.
/** Page pictures kept as GPU textures for the turning leaf (each is a few MB). */
const LEAF_TEXTURES = 6;
/** Seconds the finished leaf takes to fade into the live pages beneath it. */
const LEAF_FADE_S = 0.2;
const frame = {
  pose: {rotation: 0, x: 0, y: 0},
  weights: [0, 0, 0, 0] as [number, number, number, number],
  resting: new THREE.Vector3(),
  seat: new THREE.Vector3(),
  facing: new THREE.Quaternion(),
};

function EditorSurface({
  header,
  footer,
  children,
}: {
  header?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const Bridge = useContextBridge(AppContext, NavContext, WorkbenchContext, PageTurnContext);
  const host = document.getElementById('ks-workbench-controls');
  return (
    <>
      <Html>
        <Bridge>
          {host &&
            createPortal(
              <>
                <header className="ks-workbench-editor-header">{header}</header>
                <div className="ks-workbench-editor-footer">{footer}</div>
              </>,
              host,
            )}
        </Bridge>
      </Html>
      <WorldHtml
        occlude="blending"
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.027, 0]}
        distanceFactor={0.2666667}
        zIndexRange={[20, 10]}
      >
        <Bridge>
          <div className="ks-workbench-pages">{children}</div>
        </Bridge>
      </WorldHtml>
    </>
  );
}

export function WorkbenchBook({roomScene}: {roomScene: THREE.Object3D}) {
  const asset = use(loadBook());
  const study = useActiveRoom().study === true;
  const {activeBook, state, renameBook, setBookCover, update} = useApp();
  const {viewAs, isVisitor, goDesk} = useNav();
  const {phase, send, binderId} = useWorkbench();
  const binder = !isVisitor ? state.cardBinders?.find(b => b.id === binderId) : undefined;
  const changeBinder = (patch: {title?: string; color?: string}) =>
    update(s => ({...s, cardBinders: s.cardBinders?.map(b => (b.id === binder?.id ? {...b, ...patch} : b))}));
  const reduced = useReducedMotion();
  const [turn, setTurn] = useState<PhysicalTurn | null>(null);
  const gl = useThree(s => s.gl);
  // The last few page pictures stay on the GPU, so turning back and forth (and pictures taken ahead of time)
  // do not upload two fresh textures at the moment of the click.
  const textures = useMemo(() => new Map<HTMLCanvasElement, THREE.CanvasTexture>(), []);
  useEffect(() => () => textures.forEach(map => map.dispose()), [textures]);
  const textureFor = useMemo(
    () => (canvas: HTMLCanvasElement) => {
      let map = textures.get(canvas);
      if (map) textures.delete(canvas);
      else {
        map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        map.flipY = false;
        map.anisotropy = 4;
      }
      textures.set(canvas, map);
      for (const [old, oldMap] of textures) {
        if (textures.size <= LEAF_TEXTURES) break;
        oldMap.dispose();
        textures.delete(old);
      }
      return map;
    },
    [textures],
  );
  const turnApi = useMemo(
    () => ({
      start: (next: PhysicalTurn) => setTurn(next),
      cancel: () => setTurn(null),
      prepare: (canvas: HTMLCanvasElement) => gl.initTexture(textureFor(canvas)),
    }),
    [gl, textureFor],
  );
  const turnTime = useRef(0),
    turnFinished = useRef(false),
    fade = useRef(0);
  const group = useRef<THREE.Group>(null);
  const chair = useMemo(() => {
    const object = roomScene.getObjectByName('ks_chair');
    return object ? {object, position: object.position.clone(), rotation: object.quaternion.clone()} : null;
  }, [roomScene]);
  useEffect(
    () => () => {
      if (chair) {
        chair.object.position.copy(chair.position);
        chair.object.quaternion.copy(chair.rotation);
      }
    },
    [chair],
  );
  const {model, materials} = useMemo(() => {
    const model = asset.scene.clone(true);
    const materials: THREE.Material[] = [];
    model.traverse(o => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        const copy = (m: THREE.Material) => {
          const next = m.clone();
          if (study && next instanceof THREE.MeshStandardMaterial && next.name === 'Book_Linen') {
            next.roughness = 0.94;
            next.normalScale.set(0.24, 0.24);
          }
          materials.push(next);
          return next;
        };
        o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
      }
    });
    return {model, materials};
  }, [asset, study]);
  useEffect(() => () => materials.forEach(m => m.dispose()), [materials]);
  const visible =
    !!binder ||
    (activeBook && canSee(activeBook.visibility, viewAs, state.profile.allowFriendScrapbooks === true));
  const palette = binder
    ? {leather: binder.color, ink: '#f2e7cf'}
    : COVER_STYLES[activeBook?.coverStyle ?? 'forest'];
  const coverMap = useLettering(
    binder
      ? binder.title + '\nCard collection'
      : visible && activeBook
        ? activeBook.title + '\n' + activeBook.subtitle
        : 'Keepsake',
    palette.leather,
    palette.ink,
    false,
    false,
    true,
  );
  useEffect(() => {
    materials.forEach(m => {
      if (m instanceof THREE.MeshStandardMaterial && m.name === 'Book_Linen') m.color.set(palette.leather);
    });
  }, [materials, palette]);
  const hinge = model.getObjectByName('Book_Cover_Hinge');
  const leftPages = model.getObjectByName('Book_Left_Pages');
  const coverNormal = materials.find(m => m.name === 'Book_Linen') as THREE.MeshStandardMaterial | undefined;
  const leaf = model.getObjectByName('Book_Turning_Page');
  const leafMeshes = useMemo(() => {
    const meshes: THREE.Mesh[] = [];
    leaf?.traverse(o => {
      if (o instanceof THREE.Mesh && o.morphTargetInfluences) meshes.push(o);
    });
    return meshes;
  }, [leaf]);
  const leafMaterials = useMemo(() => {
    const found: THREE.MeshStandardMaterial[] = [];
    leaf?.traverse(o => {
      if (o instanceof THREE.Mesh)
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          if (m instanceof THREE.MeshStandardMaterial && !found.includes(m)) found.push(m);
    });
    return found;
  }, [leaf]);
  useEffect(() => {
    // A finished turn hands over to the live pages by fading the leaf out over them, so the picture's slightly
    // different text and paper do not snap to the real page.
    const handOver = !turn && turnFinished.current && !reduced;
    turnTime.current = 0;
    turnFinished.current = false;
    if (!leaf) return;
    fade.current = handOver ? 1 : 0;
    leaf.visible = !!turn || handOver;
    leaf.position.y = 0.002;
    if (!turn) return;
    const maps = [textureFor(turn.front), textureFor(turn.back)];
    for (const m of leafMaterials) {
      const index = m.name === 'Page_Front_Content' ? 0 : 1;
      const map = maps[turn.direction === 'prev' ? 1 - index : index];
      // Only the first picture (and making the leaf fadeable) changes the shader; later turns just swap maps.
      if (!m.map || !m.transparent) m.needsUpdate = true;
      m.map = map;
      m.transparent = true;
      m.opacity = 1;
      // The live pages are plain page content, untouched by the room's lights. Show the picture the same way, with
      // a little light on top so the curl still reads; lit alone, white photo borders and paper merged into one grey.
      m.emissiveMap = map;
      m.emissive.set('#ffffff');
      m.emissiveIntensity = 0.88;
      m.toneMapped = false;
      m.color.set('#2b2b2b');
    }
  }, [turn, leaf, leafMaterials, textureFor, reduced]);
  const opened = phase === 'opening' || phase === 'editing';
  useEffect(() => {
    const old = roomScene.getObjectByName('ks_book');
    if (!old) return;
    const wasVisible = old.visible;
    old.visible = false;
    return () => {
      old.visible = wasVisible;
    };
  }, [roomScene]);
  useFrame((_, delta) => {
    const t = motionFactor(delta, MOTION.furniture, reduced);
    if (hinge) {
      hinge.rotation.z = THREE.MathUtils.lerp(hinge.rotation.z, opened ? Math.PI : 0, t);
      hinge.position.y = THREE.MathUtils.lerp(hinge.position.y, opened ? 0.004 : 0.029, t);
    }
    if (leftPages && hinge) {
      // The left stack rides the inside of the cover instead of expanding
      // horizontally through it. At rest its top matches the editor surface.
      const angle = hinge.rotation.z;
      const pose = leftStackPose(angle, hinge.position.y, frame.pose);
      leftPages.rotation.z = pose.rotation;
      leftPages.position.set(pose.x, pose.y, 0);
      leftPages.scale.x = 1;
      leftPages.visible = angle > 0.025;
    }
    if (group.current)
      group.current.position.x = THREE.MathUtils.lerp(group.current.position.x, opened ? -0.15 : -0.31, t);
    if (chair) {
      const active = phase !== 'room' && phase !== 'leaving';
      const resting = frame.resting.copy(chair.position);
      resting.y += Number(chair.object.userData.floorLift ?? 0);
      chair.object.position.lerp(active ? frame.seat.set(-0.15, resting.y, -0.78) : resting, t);
      chair.object.quaternion.slerp(active ? frame.facing.identity() : chair.rotation, t);
    }
    if (!turn && leaf && fade.current > 0) {
      fade.current = Math.max(0, fade.current - delta / LEAF_FADE_S);
      for (const m of leafMaterials) m.opacity = fade.current;
      if (!fade.current) leaf.visible = false;
    }
    if (turn && leaf && !turnFinished.current) {
      turnTime.current += Math.min(delta, MAX_FRAME_SECONDS);
      const progress = smootherstep(Math.min(1, turnTime.current / 0.95));
      const weights = pageTurnWeights(turn.direction === 'next' ? progress : 1 - progress, frame.weights);
      for (const o of leafMeshes)
        for (let i = 0; i < weights.length; i++) {
          const index = o.morphTargetDictionary?.[TURN_TARGETS[i]];
          if (index !== undefined) o.morphTargetInfluences![index] = weights[i];
        }
      if (turnTime.current >= 0.95) {
        turnFinished.current = true;
        turn.done();
      }
    }
  });
  const Bridge = useContextBridge(AppContext, NavContext, WorkbenchContext);
  const host = document.getElementById('ks-workbench-controls');
  return (
    <group ref={group} position={[-0.31, 0.756, -1.72]} visible={!!binder || !!activeBook}>
      <primitive object={model} />
      {/* The lettering follows the authored hinge, including its cover opening. */}
      {hinge && (
        <CoverLettering hinge={hinge} texture={coverMap} normal={coverNormal?.normalMap ?? undefined} />
      )}
      {phase === 'editing' && visible && (
        <PageTurnContext.Provider value={turnApi}>
          <Suspense
            fallback={
              <Html center>
                <p role="status">Opening binder…</p>
              </Html>
            }
          >
            {binder ? (
              <CardBinders
                key={binder.id}
                initialId={binder.id}
                frame={EditorSurface}
                onClose={() => send('close')}
              />
            ) : (
              <BookView
                frame={EditorSurface}
                portalTarget={host}
                onClose={goDesk}
                onCover={() => send('close')}
              />
            )}
          </Suspense>
        </PageTurnContext.Provider>
      )}
      <Html>
        <Bridge>
          {host &&
            (phase === 'cover' ||
              phase === 'arriving' ||
              phase === 'opening' ||
              phase === 'closing' ||
              phase === 'leaving') &&
            createPortal(
              <section
                className="ks-workbench-cover-panel"
                aria-label="Scrapbook cover"
                aria-busy={phase !== 'cover'}
              >
                {phase === 'cover' ? (
                  <>
                    <p className="ks-caption">A moment at your desk</p>
                    {binder ? (
                      <>
                        <label>
                          Binder title
                          <input
                            className="ks-input"
                            aria-label="Binder title"
                            maxLength={80}
                            value={binder.title}
                            onChange={e => changeBinder({title: e.target.value})}
                          />
                        </label>
                        <label>
                          Cover color
                          <select
                            aria-label="Binder cover color"
                            value={binder.color}
                            onChange={e => changeBinder({color: e.target.value})}
                          >
                            {BINDER_COLORS.map((c, i) => (
                              <option key={c} value={c}>
                                {['Moss', 'Ocean', 'Plum', 'Cognac', 'Charcoal'][i]}
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    ) : visible && activeBook && !isVisitor ? (
                      <BookIdentityEditor
                        title={activeBook.title}
                        subtitle={activeBook.subtitle}
                        coverStyle={activeBook.coverStyle}
                        onTitle={title => renameBook(activeBook.id, title, activeBook.subtitle)}
                        onSubtitle={subtitle => renameBook(activeBook.id, activeBook.title, subtitle)}
                        onCover={cover => setBookCover(activeBook.id, cover)}
                      />
                    ) : (
                      <p>{visible && activeBook ? activeBook.title : 'This scrapbook is private.'}</p>
                    )}
                    <div className="ks-workbench-cover-actions">
                      <button
                        className="ks-tool ks-tool--accent"
                        disabled={!visible}
                        onClick={() => send('open')}
                      >
                        {binder ? 'Open binder' : 'Open scrapbook'}
                      </button>
                      <button className="ks-tool" onClick={() => send('leave')}>
                        Return to room
                      </button>
                    </div>
                  </>
                ) : (
                  <p role="status">
                    {phase === 'arriving'
                      ? 'Taking a seat…'
                      : phase === 'opening'
                        ? 'Opening your scrapbook…'
                        : phase === 'closing'
                          ? 'Closing your scrapbook…'
                          : 'Returning to the room…'}
                  </p>
                )}
              </section>,
              host,
            )}
        </Bridge>
      </Html>
    </group>
  );
}

function CoverLettering({
  hinge,
  texture,
  normal,
}: {
  hinge: THREE.Object3D;
  texture: THREE.Texture;
  normal?: THREE.Texture;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) {
      ref.current.position.copy(hinge.position);
      ref.current.quaternion.copy(hinge.quaternion);
    }
  });
  return (
    <group ref={ref}>
      <mesh position={[0.16, 0.0043, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.3, 0.415]} />
        <meshStandardMaterial
          map={texture}
          normalMap={normal}
          normalScale={new THREE.Vector2(0.3, 0.3)}
          roughness={0.94}
        />
      </mesh>
    </group>
  );
}
