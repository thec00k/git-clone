// The photo in the archive cabinet's frame must sit upright and unsqueezed. Checked on Woodland, whose sheet has
// wood-grain coordinates.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {cropToSheet, layPhotoOnSheet} from '../src/lib/framedPhoto.ts';

const bytes = await readFile(new URL('../public/room/woodland-study/woodland-study.glb', import.meta.url));
const {scene} = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .register(() => ({
    name: 'geometry-only-materials',
    loadMaterial: () => Promise.resolve(new THREE.MeshBasicMaterial()),
  }))
  .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
const {geometry, aspect} = layPhotoOnSheet(scene.getObjectByName('ks_archive_frame_mat').geometry);
const {position, normal, uv} = geometry.attributes;
let corners = 0;
for (let i = 0; i < position.count; i++) {
  if (normal.getZ(i) < 0.5) continue; // the side facing the room
  corners++;
  const right = position.getX(i) > 0,
    top = position.getY(i) > 0.08;
  assert.ok(Math.abs(uv.getX(i) - (right ? 1 : 0)) < 0.01, 'left and right edges of the photo');
  assert.ok(Math.abs(uv.getY(i) - (top ? 0 : 1)) < 0.02, 'top and bottom edges of the photo');
}
assert.equal(corners, 4);
for (const photo of [0.4, aspect, 4 / 3, 3]) {
  const texture = new THREE.Texture();
  cropToSheet(texture, photo, aspect);
  const {repeat, offset} = texture;
  assert.ok(Math.abs((photo * repeat.x) / repeat.y - aspect) < 1e-6, 'keeps the photo in proportion');
  assert.ok(Math.max(repeat.x, repeat.y) === 1, 'fills the frame');
  assert.ok(Math.abs(offset.x * 2 + repeat.x - 1) < 1e-6 && Math.abs(offset.y * 2 + repeat.y - 1) < 1e-6);
}
console.log('PASS framed photo: upright, edge to edge and in proportion on the Woodland cabinet.');
