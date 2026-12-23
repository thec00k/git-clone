import {useEffect, useMemo, useRef, useState} from 'react';
import {useFrame} from '@react-three/fiber';
import * as THREE from 'three';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import type {Phase} from '../room/RoomFurniture';
import {DOT_GRID, DOT_LAYERS, layerSizes, MAX_ACTORS, PANEL, VISTAS, type Season} from './dotWindow/gfx';
import type {Weather} from './dotWindow/kit';
import type {DotRoom, PaintReply, PaintRequest} from './dotWindow/worker';

/** Numbers per animal in a paint reply's `boxes`: left, top, right, bottom, row of its feet. */
const BOX = 5;

/**
 * The view outside a room's window as a grid of glowing dots (docs/woodland-dot-window.md; `?window=painted`
 * shows the earlier scenery instead). `dotWindow/` paints a pixel picture in layers; this card behind the
 * window shows each pixel as one round dot. The painting runs in a worker (dotWindow/worker.ts), which also
 * fetches each room's scene code only when that room is entered; this component just shows the latest
 * picture it sent back.
 *
 * Two ways of looking at the picture:
 * - Beachfront, Sky Castle and Neon City (`panel`): the dot grid is fixed to the window opening and the
 *   layers behind it shift a little with the viewing angle, the same ray-through-the-opening parallax as the
 *   Beachfront pixel window (PR #42).
 * - Woodland (`vista`): each dot is looked up by the direction of the view ray, as if the dots were far
 *   away. The scenery then keeps its size on screen while the window frame grows around it as you walk up,
 *   and it stays put while the frame slides across it as you walk sideways, which is what distant country
 *   does. Nearer layers slide a whole number of dots against the far one: the trees a little, the meadow
 *   more toward the viewer, each animal with the ground at its feet, the two close pines most.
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
    still: 30, // the buck grazing, the fox listening, the rabbit sitting
  },
  beachfront: {
    aperture: {minX: -1.1, maxX: 0.8, minY: 1.137, maxY: 3.0, z: -2.125},
    rows: 196,
    top: 55,
    cardZ: -3,
    solid: false,
    still: 12.5, // sandpipers probing the sand, the crab on its way, the sloop off the lighthouse
  },
  // sky-castle build.py: round opening, centre (-0.15, 2.015), radius 0.9
  'sky-castle': {
    aperture: {minX: -1.05, maxX: 0.75, minY: 1.115, maxY: 2.915, z: -2.125},
    rows: 200,
    top: 53,
    cardZ: -3,
    solid: true,
    still: 910.5, // the sky spirit swimming up to the citadel, the heron on the ledge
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

/** Where Woodland's view is centred sideways: the window's own middle. */
const VISTA_X = -0.15;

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

const vistaShader = /* glsl */ `
uniform sampler2D uFar;
uniform sampler2D uTrees;
uniform sampler2D uNear;
uniform sampler2D uFront;
uniform sampler2D uActors;
uniform vec2 uCanvas;    // layer size in dots
uniform float uHorizon;  // canvas row of the treeline
uniform vec2 uView;      // dots per unit tan(angle); how far the treeline sits above eye level
uniform vec2 uLimDown;   // rows below the treeline: linear up to .x, never past .y
uniform vec2 uSlide;     // whole dots: trees, close pines
uniform vec4 uGround;    // metres to the side, dots per metre at the treeline and at the bottom row, cap
uniform float uGroundRows;
uniform vec4 uBox[${MAX_ACTORS}];      // each animal: left, top, right, bottom (canvas dots)
uniform float uBoxSlide[${MAX_ACTORS}]; // whole dots
uniform float uActorsTop;
uniform float uActorsRows;
uniform float uOnce;     // 1: the trees and front layers are not repeated past the canvas edges
varying vec3 vWorld;

// Past its left and right edges the picture repeats mirrored, so a glancing view finds more country, not an
// edge. Above the top row only the sky carries on.
vec4 texel(sampler2D tex, float x, float y) {
  float m = mod(x, 2.0 * uCanvas.x);
  x = m < uCanvas.x ? m : 2.0 * uCanvas.x - 1.0 - m;
  return texture2D(tex, (vec2(x, clamp(y, 0.0, uCanvas.y - 1.0)) + 0.5) / uCanvas);
}
vec4 layer(sampler2D tex, float x, float y) {
  return y < 0.0 ? vec4(0.0) : texel(tex, x, y);
}
vec4 single(sampler2D tex, float x, float y) {
  return uOnce > 0.5 && (x < 0.0 || x >= uCanvas.x) ? vec4(0.0) : layer(tex, x, y);
}

void main() {
  vec3 ray = vWorld - cameraPosition;
  vec2 t = ray.xy / max(-ray.z, 0.001);
  float up = uView.x * (t.y - uView.y);
  // Below the treeline the rows ease toward a limit, so a high camera cannot look past the bottom row.
  float room = uLimDown.y - uLimDown.x;
  float down = -up < uLimDown.x ? -up : uLimDown.x + room * tanh((-up - uLimDown.x) / room);
  vec2 g = vec2(uCanvas.x * 0.5 + uView.x * t.x, uHorizon + down);
  vec2 cell = floor(g);
  vec3 c = texel(uFar, cell.x, cell.y).rgb;
  vec4 tr = single(uTrees, cell.x + uSlide.x, cell.y);
  c = mix(c, tr.rgb, tr.a);
  // The meadow slides more the nearer it is: a shear by row, like the floor of a side-scrolling game.
  float rate = mix(uGround.y, uGround.z, clamp((cell.y - uHorizon) / uGroundRows, 0.0, 1.0));
  vec4 n = layer(uNear, cell.x + floor(uGround.w * tanh(uGround.x * rate / uGround.w) + 0.5), cell.y);
  c = mix(c, n.rgb, n.a);
  // Animals, nearest first. Each is one rigid box; its number in the alpha channel keeps a neighbour whose
  // box overlaps from being picked up at the wrong slide.
  for (int i = ${MAX_ACTORS - 1}; i >= 0; i--) {
    vec4 box = uBox[i];
    float x = cell.x + uBoxSlide[i];
    if (x < box.x || x >= box.z || cell.y < box.y || cell.y >= box.w) continue;
    vec4 a = texture2D(uActors, vec2(x + 0.5, cell.y - uActorsTop + 0.5) / vec2(uCanvas.x, uActorsRows));
    if (abs(a.a * 255.0 - (255.0 - float(i) * 24.0)) < 4.0) {
      c = a.rgb;
      break;
    }
  }
  vec4 f = single(uFront, cell.x + uSlide.y, cell.y);
  c = mix(c, f.rgb, f.a);

  // Round dot on a dark ground, as in the other rooms.
  float px = max(fwidth(g.x), fwidth(g.y));
  float d = length(fract(g) - 0.5);
  float dotMask = 1.0 - smoothstep(0.43 - px, 0.43 + px, d);
  vec3 dots = mix(c * 0.38, c * 1.12, dotMask);
  vec3 col = mix(dots, c * 0.79, smoothstep(0.3, 0.6, px));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const slide = (metres: number, {rate, cap}: {rate: number; cap: number}) =>
  Math.round(cap * Math.tanh((metres * rate) / cap));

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
  const vista = VISTAS[room];
  const {w: DOT_W, h: DOT_H, horizon} = vista ?? PANEL;
  const sizes = useMemo(() => layerSizes(room), [room]);
  const buffers = useMemo(() => sizes.map(([w, h]) => new Uint8ClampedArray(w * h * 4)), [sizes]);
  // A second set of buffers travels to the worker and back; `spare` is null while the worker has it.
  const spare = useRef<Uint8ClampedArray<ArrayBuffer>[] | null>(null);
  const [ready, setReady] = useState(false);
  const worker = useRef<Worker | null>(null);
  const painted = useRef('');
  /** Where Woodland's animals are in the picture now showing (dotWindow/index.ts `BOX`). */
  const boxes = useRef<Float32Array>(new Float32Array(MAX_ACTORS * BOX));
  const textures = useMemo(
    () =>
      buffers.map((b, i) => {
        const t = new THREE.DataTexture(b, ...sizes[i]);
        t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = THREE.NearestFilter;
        t.minFilter = THREE.NearestFilter;
        return t;
      }),
    [buffers, sizes],
  );
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader: vista ? vistaShader : fragmentShader,
        toneMapped: false,
        depthWrite: solid, // when not solid, weather particles beyond the card stay visible
        uniforms: {
          uActors: {value: textures[4] ?? null},
          uHorizon: {value: horizon},
          uView: {value: new THREE.Vector2(vista?.k, vista?.lift)},
          uLimDown: {value: new THREE.Vector2(...(vista?.down ?? []))},
          uSlide: {value: new THREE.Vector2()},
          uGround: {value: new THREE.Vector4(0, vista?.ground.far, vista?.ground.near, vista?.ground.cap)},
          uGroundRows: {value: vista?.ground.rows},
          uBox: {value: Array.from({length: MAX_ACTORS}, () => new THREE.Vector4())},
          uBoxSlide: {value: new Float32Array(MAX_ACTORS)},
          uActorsTop: {value: vista?.actorsTop},
          uActorsRows: {value: DOT_H - (vista?.actorsTop ?? 0)},
          uOnce: {value: vista?.once ? 1 : 0},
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
    [textures, APERTURE, rows, top, solid, vista, horizon, DOT_W, DOT_H],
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
    spare.current = sizes.map(([lw, lh]) => new Uint8ClampedArray(lw * lh * 4));
    painted.current = '';
    w.onmessage = (event: MessageEvent<PaintReply>) => {
      const {buffers: back, skip, boxes: at} = event.data;
      // Each paint must be for the room these buffers were made for (a room change makes a new worker).
      back.forEach((b, i) => {
        if (skip?.includes(i)) return;
        buffers[i].set(b);
        textures[i].needsUpdate = true;
      });
      if (at) boxes.current = at;
      spare.current = back;
      setReady(true);
    };
    return () => w.terminate();
  }, [buffers, textures, sizes]);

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
    if (vista) {
      // Reduced motion holds the scene's clock still, but the view still follows the camera: that is the
      // room's own geometry, like every wall and chair in it.
      const u = material.uniforms;
      const aside = camera.position.x - VISTA_X;
      (u.uSlide.value as THREE.Vector2).set(slide(aside, vista.trees), slide(aside, vista.front));
      (u.uGround.value as THREE.Vector4).setX(aside);
      const {far, near, rows: groundRows, cap} = vista.ground;
      for (let i = 0; i < MAX_ACTORS; i++) {
        const b = boxes.current.subarray(i * BOX, i * BOX + BOX);
        (u.uBox.value as THREE.Vector4[])[i].set(b[0], b[1], b[2], b[3]);
        const rate = far + (near - far) * THREE.MathUtils.clamp((b[4] - horizon) / groundRows, 0, 1);
        (u.uBoxSlide.value as Float32Array).fill(slide(aside, {rate, cap}), i, i + 1);
      }
      return;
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
  // Woodland's is cut into smaller pieces because one huge quad, most of it off screen, interpolated the view
  // ray wrongly across half the window from close up (seen with software rendering).
  if (!ready) return null;
  return (
    <mesh name="dot-window" position={[center.x, 3, cardZ]} renderOrder={-10} material={material}>
      <planeGeometry args={vista ? [10, 10, 6, 6] : [10, 10]} />
    </mesh>
  );
}
