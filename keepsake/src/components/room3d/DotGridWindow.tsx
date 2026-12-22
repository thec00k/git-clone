import {useEffect, useMemo, useRef, useState} from 'react';
import {useFrame} from '@react-three/fiber';
import * as THREE from 'three';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import type {Phase} from '../room/RoomFurniture';
import {DOT_GRID, DOT_LAYERS, H as DOT_H, W as DOT_W, type Season} from './dotWindow/gfx';
import type {Weather} from './dotWindow/kit';
import type {DotRoom, PaintReply, PaintRequest} from './dotWindow/worker';

/**
 * The view outside a room's window as a grid of glowing dots (docs/woodland-dot-window.md; `?window=painted`
 * shows the earlier scenery instead). `dotWindow/` paints a pixel picture in four layers; this card behind the
 * window shows each pixel as one round dot. The dot grid is fixed to the window opening, while the layers
 * behind it shift with the viewing angle, the same ray-through-the-opening parallax as the Beachfront pixel
 * window (PR #42). The painting runs in a worker (dotWindow/worker.ts), which also fetches each room's scene
 * code only when that room is entered; this component just shows the latest picture it sent back.
 */
export type {DotRoom};
/**
 * Per room: the window opening (from each room's build.py), how many rows of dots it shows and which canvas
 * row they start at (every scene shares one canvas; shorter windows show its middle band), where the card
 * sits, and a moment for reduced motion to hold. `solid` cards hide the room model's own baked vista.
 */
const ROOMS: Record<
  DotRoom,
  {
    aperture: {minX: number; maxX: number; minY: number; maxY: number; z: number};
    rows: number;
    top: number;
    cardZ: number;
    solid: boolean;
    still: number;
  }
> = {
  // woodland-study build.py: jambs, sill, transom apex
  woodland: {
    aperture: {minX: -1.08, maxX: 0.78, minY: 1.137, maxY: 3.69, z: -2.125},
    rows: DOT_GRID.rows,
    top: DOT_GRID.marginY,
    cardZ: -3,
    solid: false,
    still: 19.5, // the buck grazing, the fox listening, the rabbit sitting
  },
  beachfront: {
    aperture: {minX: -1.1, maxX: 0.8, minY: 1.137, maxY: 3.0, z: -2.125},
    rows: 196,
    top: 55,
    cardZ: -3,
    solid: false,
    still: 12, // sandpipers probing the sand, the crab on its way
  },
  // sky-castle build.py: round opening, centre (-0.15, 2.015), radius 0.9
  'sky-castle': {
    aperture: {minX: -1.05, maxX: 0.75, minY: 1.115, maxY: 2.915, z: -2.125},
    rows: 200,
    top: 53,
    cardZ: -3,
    solid: true,
    still: 88, // the sky spirit crossing in front of the castle
  },
  // cyberpunk window.py: rounded opening, centre (-0.15, 1.85), half size 0.94 x 0.71
  cyberpunk: {
    aperture: {minX: -1.09, maxX: 0.79, minY: 1.14, maxY: 2.56, z: -2.075},
    rows: 151,
    top: 78,
    cardZ: -3,
    solid: true,
    still: 35, // the cat sitting on the parapet
  },
};
const LOOK_REF = [0, -0.25],
  LOOK_MAX = [0.6, 0.35];
/** Scene ticks per second: a stepped, hand-animated feel and little CPU work. */
const TICK = 12;

const vertexShader = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D uFar;
uniform sampler2D uTrees;
uniform sampler2D uNear;
uniform sampler2D uFront;
uniform vec4 uParallax;
uniform vec2 uShift;
uniform vec2 uGrid;     // dots across and up the opening
uniform vec2 uMargin;   // overscan the parallax may use, in dots
uniform vec2 uOrigin;   // canvas column and row of the opening's top-left dot
uniform vec2 uCanvas;   // layer size in dots
uniform vec4 uAperture; // minX, minY, width, height
uniform float uWindowZ;
varying vec3 vWorld;

vec4 layer(sampler2D tex, vec2 cell, float weight) {
  // Canvas rows run top to bottom; each dot samples one pixel at its centre.
  vec2 p = vec2(cell.x + uOrigin.x - weight * uShift.x * uMargin.x,
                (uGrid.y - 1.0 - cell.y) + uOrigin.y + weight * uShift.y * uMargin.y);
  return texture2D(tex, (floor(p) + 0.5) / uCanvas);
}

void main() {
  vec3 ray = vWorld - cameraPosition;
  vec2 hit = cameraPosition.xy + ray.xy * ((uWindowZ - cameraPosition.z) / ray.z);
  vec2 g = clamp((hit - uAperture.xy) / uAperture.zw, 0.0, 0.9999) * uGrid;
  vec2 cell = floor(g);
  vec3 c = layer(uFar, cell, uParallax.x).rgb;
  vec4 t = layer(uTrees, cell, uParallax.y);
  c = mix(c, t.rgb, t.a);
  vec4 n = layer(uNear, cell, uParallax.z);
  c = mix(c, n.rgb, n.a);
  vec4 f = layer(uFront, cell, uParallax.w);
  c = mix(c, f.rgb, f.a);

  // Round dot on a dark ground. Antialiased by screen size; when dots shrink below about two pixels the
  // pattern fades to its average colour, so distant views do not shimmer.
  float px = max(fwidth(g.x), fwidth(g.y));
  float d = length(fract(g) - 0.5);
  float dotMask = 1.0 - smoothstep(0.43 - px, 0.43 + px, d);
  vec3 dots = mix(c * 0.38, c * 1.12, dotMask);
  vec3 col = mix(dots, c * 0.79, smoothstep(0.3, 0.6, px));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function DotGridWindow({
  room,
  season,
  phase,
  weather,
}: {
  room: DotRoom;
  season: Season;
  phase: Phase;
  weather: Weather;
}) {
  const {aperture: APERTURE, rows, top, cardZ, solid, still} = ROOMS[room];
  const reduced = useReducedMotion();
  const buffers = useMemo(() => DOT_LAYERS.map(() => new Uint8ClampedArray(DOT_W * DOT_H * 4)), []);
  // A second set of buffers travels to the worker and back; `spare` is null while the worker has it.
  const spare = useRef<Uint8ClampedArray<ArrayBuffer>[] | null>(null);
  const [ready, setReady] = useState(false);
  const worker = useRef<Worker | null>(null);
  const painted = useRef('');
  const textures = useMemo(
    () =>
      buffers.map(b => {
        const t = new THREE.DataTexture(b, DOT_W, DOT_H);
        t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = THREE.NearestFilter;
        t.minFilter = THREE.NearestFilter;
        return t;
      }),
    [buffers],
  );
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        toneMapped: false,
        depthWrite: solid, // when not solid, weather particles beyond the card stay visible
        uniforms: {
          uFar: {value: textures[0]},
          uTrees: {value: textures[1]},
          uNear: {value: textures[2]},
          uFront: {value: textures[3]},
          uParallax: {value: new THREE.Vector4(...DOT_LAYERS.map(l => l.parallax))},
          uShift: {value: new THREE.Vector2()},
          uGrid: {value: new THREE.Vector2(DOT_GRID.cols, rows)},
          uOrigin: {value: new THREE.Vector2(DOT_GRID.marginX, top)},
          uMargin: {value: new THREE.Vector2(DOT_GRID.marginX, DOT_GRID.marginY)},
          uCanvas: {value: new THREE.Vector2(DOT_W, DOT_H)},
          uAperture: {
            value: new THREE.Vector4(
              APERTURE.minX,
              APERTURE.minY,
              APERTURE.maxX - APERTURE.minX,
              APERTURE.maxY - APERTURE.minY,
            ),
          },
          uWindowZ: {value: APERTURE.z},
        },
      }),
    [textures, APERTURE, rows, top, solid],
  );
  useEffect(
    () => () => {
      material.dispose();
      textures.forEach(t => t.dispose());
    },
    [material, textures],
  );
  useEffect(() => {
    const w = new Worker(new URL('./dotWindow/worker.ts', import.meta.url), {type: 'module'});
    worker.current = w;
    spare.current = DOT_LAYERS.map(() => new Uint8ClampedArray(DOT_W * DOT_H * 4));
    painted.current = '';
    w.onmessage = (event: MessageEvent<PaintReply>) => {
      event.data.buffers.forEach((b, i) => buffers[i].set(b));
      textures.forEach(tex => (tex.needsUpdate = true));
      spare.current = event.data.buffers;
      setReady(true);
    };
    return () => w.terminate();
  }, [buffers, textures]);

  // Each visit to the room starts somewhere else in the scene's clock, so the animals differ every time.
  const [startAt] = useState(() => 100 + Math.random() * 36000);
  const center = useMemo(
    () => new THREE.Vector2((APERTURE.minX + APERTURE.maxX) / 2, (APERTURE.minY + APERTURE.maxY) / 2),
    [APERTURE],
  );
  useFrame(({camera, clock}) => {
    const t = reduced ? still : Math.floor((startAt + clock.elapsedTime) * TICK) / TICK;
    const key = `${t}|${season}|${phase}|${weather}`;
    // Ask for the next picture only when the last one is back, so a slow device skips ticks instead of queueing.
    if (key !== painted.current && spare.current && worker.current) {
      painted.current = key;
      const request: PaintRequest = {room, t, season, phase, weather, buffers: spare.current};
      worker.current.postMessage(
        request,
        spare.current.map(b => b.buffer),
      );
      spare.current = null;
    }
    const shift = material.uniforms.uShift.value as THREE.Vector2;
    if (reduced) return void shift.set(0, 0);
    // Viewing angle to the window centre, from "straight on", clamped so no layer runs past its overscan.
    const distance = Math.max(0.3, camera.position.z - APERTURE.z);
    shift.set(
      THREE.MathUtils.clamp(((camera.position.x - center.x) / distance - LOOK_REF[0]) / LOOK_MAX[0], -1, 1),
      THREE.MathUtils.clamp(((camera.position.y - center.y) / distance - LOOK_REF[1]) / LOOK_MAX[1], -1, 1),
    );
  });

  // A card behind the window, large enough to catch every ray through the opening from anywhere in the room.
  if (!ready) return null;
  return (
    <mesh name="dot-window" position={[center.x, 3, cardZ]} renderOrder={-10} material={material}>
      <planeGeometry args={[10, 10]} />
    </mesh>
  );
}
