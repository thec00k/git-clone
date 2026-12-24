import fs from 'node:fs';
import assert from 'node:assert/strict';
import {Matrix4, Vector3, Box3, Quaternion} from 'three';
import {woodlandRoom} from '../src/components/room3d/themes.ts';
const budget = {
  ...woodlandRoom.budget,
  maxBytes: process.argv.includes('--high') ? 12 * 1024 * 1024 : woodlandRoom.budget.maxBytes,
};
// The old Woodland export is retired; the cabin model is checked by check-woodland-study-assets.mjs.
const theme = 'beachfront';
const fileArg = process.argv.indexOf('--file');
const file =
  fileArg >= 0
    ? process.argv[fileArg + 1]
    : new URL('../public/room/' + theme + '/' + theme + '.glb', import.meta.url);
const bytes = fs.readFileSync(file);
assert.equal(bytes.readUInt32LE(0), 0x46546c67, 'GLB magic');
assert.equal(bytes.readUInt32LE(4), 2, 'GLTF version 2');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'GLB length');
const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
const required = [
  'Desk',
  'Desk_Drawer',
  'ks_book',
  'ks_window',
  'ks_lamp',
  'ks_chair',
  'ks_archive',
  'ks_archive_drawer',
  'ks_shelf',
  'ks_crt',
  'ks_map',
  'ks_guestbook',
  'ks_door',
  'ks_clock',
  'ks_clock_digits',
  'ks_ceiling_fan_blades',
];
for (const name of required)
  assert.equal(json.nodes.filter(node => node.name === name).length, 1, `One ${name} anchor required`);
const parents = new Map();
json.nodes.forEach((node, i) => node.children?.forEach(child => parents.set(child, i)));
function world(index) {
  const node = json.nodes[index];
  const local = node.matrix
    ? new Matrix4().fromArray(node.matrix)
    : new Matrix4().compose(
        new Vector3(...(node.translation ?? [0, 0, 0])),
        new Quaternion(...(node.rotation ?? [0, 0, 0, 1])),
        new Vector3(...(node.scale ?? [1, 1, 1])),
      );
  return parents.has(index) ? world(parents.get(index)).multiply(local) : local;
}
export function bounds(name) {
  const index = json.nodes.findIndex(node => node.name === name);
  assert.ok(index >= 0, `${name} exists`);
  const box = new Box3();
  function visit(i) {
    const node = json.nodes[i];
    for (const primitive of json.meshes?.[node.mesh]?.primitives ?? []) {
      const accessor = json.accessors[primitive.attributes.POSITION];
      box.union(new Box3(new Vector3(...accessor.min), new Vector3(...accessor.max)).applyMatrix4(world(i)));
    }
    node.children?.forEach(visit);
  }
  visit(index);
  return box;
}
assert.ok(
  json.nodes.some(node => node.name === 'Beanbag'),
  'Remodeled beanbag exported',
);
assert.ok(
  json.nodes.some(node => node.name === 'Beanbag_StitchedSeams'),
  'Beanbag stitched seams exported',
);
assert.ok(!json.nodes.some(node => node.name === 'Beanbag_Original_Backup'), 'Old beanbag excluded');
const desk = bounds('Desk_Top');
const book = bounds('ks_book');
const map = bounds('ks_map');
const shelf = bounds('ks_shelf');
const cactus = bounds('Beachfront_Prop_Seashell');
const sill = bounds('Win_Sill');
assert.ok(
  cactus.min.x >= sill.min.x &&
    cactus.max.x <= sill.max.x &&
    cactus.min.z >= sill.min.z &&
    cactus.max.z <= sill.max.z,
  'Default decoration fully fits the sill',
);
assert.ok(Math.abs(cactus.min.y - sill.max.y) < 0.006, 'Default decoration sits on the sill');
assert.ok(
  !json.nodes.some(node => node.name === 'Rug_Oval' || /Cozy_.*Vine|Cozy_Woodland_Vine_Leaf/.test(node.name)),
  'Duplicate rug and vines removed',
);
assert.ok(
  json.nodes.some(node => node.name === 'Cozy_Chair_Cushion'),
  'Chair cushion exported',
);
const readingSeat = bounds('Beanbag');
assert.ok(readingSeat.min.z > 0.5, 'Beanbag is out of the desk area, by the door');
assert.ok(map.min.y > 1.1, 'Corkboard clears the dado rail');
assert.ok(shelf.max.x < 2.4, 'Bookshelf stands in front of the wall trim');
const switchAt = new Vector3().setFromMatrixPosition(
  world(json.nodes.findIndex(node => node.name === 'ks_ceiling_switch')),
);
const door = bounds('ks_door');
assert.ok(switchAt.z > 2, 'Light switch is on the door wall');
assert.ok(
  Math.max(door.min.x - switchAt.x, switchAt.x - door.max.x) > 0.04 &&
    Math.max(door.min.x - switchAt.x, switchAt.x - door.max.x) < 0.3,
  'Light switch is right beside the door, clear of its frame',
);
assert.ok(desk.max.y > 0.65 && desk.max.y < 0.85, 'Desktop exported Y-up at correct height');
assert.ok(Math.abs(book.min.y - desk.max.y) < 0.04, 'Book rests on the desk');
assert.ok(book.min.x >= desk.min.x && book.max.x <= desk.max.x, 'Book fits desk horizontally');
assert.ok(book.min.z >= desk.min.z && book.max.z <= desk.max.z, 'Book fits desk in depth');
const triangles = json.meshes.reduce(
  (sum, mesh) =>
    sum +
    mesh.primitives.reduce((s, p) => s + json.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0),
  0,
);
const primitives = json.meshes.reduce((sum, mesh) => sum + mesh.primitives.length, 0);
assert.ok(bytes.length <= budget.maxBytes, 'Room within its graphics-quality download budget');
assert.ok(triangles <= budget.maxTriangles, 'Room under 180k triangles');
assert.ok(json.materials.length <= budget.maxMaterials, 'Room under 80 materials');
assert.ok(primitives <= budget.maxPrimitives, 'Room under 350 primitives');
assert.ok(
  !json.nodes.some(node => node.name === 'Outside_View' || node.name === 'Win_Glass'),
  'Window clear for live scenery',
);
assert.ok(
  json.images.every(image => image.bufferView !== undefined),
  'All textures embedded for offline loading',
);
console.log(
  JSON.stringify(
    {
      bytes: bytes.length,
      triangles,
      materials: json.materials.length,
      primitives,
      anchors: required.length,
      deskTopY: desk.max.y,
      bookBottomY: book.min.y,
    },
    null,
    2,
  ),
);

const bowl = bounds('Fan_Bowl');
for (const name of ['Fan_Chain_0', 'Fan_Chain_1', 'Fan_ChainWeight']) {
  const chain = bounds(name);
  assert.ok(
    chain.max.x < bowl.min.x || chain.min.x > bowl.max.x,
    'Pull chain clears the light bowl: ' + name,
  );
}
console.log('Ceiling pull chains and weight clear the light bowl.');
if (theme === 'beachfront') {
  for (const side of ['boat', 'coral'])
    assert.ok(bounds(`Beachfront_WallArt_${side}_Print`).min.y > 1.5, 'Separate coastal wall print exported');
  assert.ok(!json.nodes.some(n => n.name.startsWith('Beachfront_Coral_Study')), 'Old coral sticks removed');
  assert.ok(
    !json.nodes.some(node => /^(Accent_Leaf|Accent_Pot|Cabinet_Flowers|Fern_Stems)/.test(node.name)),
    'Coastal props replace the original plants',
  );
  const bowl = bounds('Beachfront_Prop_Fishbowl');
  for (const side of ['Left', 'Right']) {
    const sash = bounds(`Beachfront_Casement_${side}_Sash`);
    assert.ok(sash.max.z < -2.12, 'Open sash stays outside the room and light strand');
    assert.ok(sash.min.y > sill.max.y, 'Open sash clears sill');
    assert.ok(sash.min.x > -1.1 && sash.max.x < 0.8, 'Open sash clears side curtains');
  }
  const cabinet = bounds('Archive_Top');
  assert.ok(
    bowl.min.x >= cabinet.min.x &&
      bowl.max.x <= cabinet.max.x &&
      bowl.min.z >= cabinet.min.z &&
      bowl.max.z <= cabinet.max.z,
    'Fishbowl fits the cabinet',
  );
  assert.ok(
    Math.abs(bounds('Beachfront_Prop_Bowl_Coaster').min.y - cabinet.max.y) < 0.003,
    'Fishbowl coaster rests on cabinet',
  );
  for (let i = 0; i < 3; i++)
    assert.ok(bounds(`Beachfront_ShoreRock_${i}`).max.z < -3, 'Shared shoreline rocks stay outside room');
  assert.ok(
    !json.nodes.some(node => node.name.startsWith('Beachfront_Preview_')),
    'Blender scenery preview stays out of the live room asset',
  );
  const curtains = [bounds('Beachfront_Curtain_-1'), bounds('Beachfront_Curtain_1')];
  const lightNames = json.nodes
    .filter(node => /^Beachfront_Window_(Bulb|Lights_Cord)/.test(node.name))
    .map(node => node.name);
  assert.ok(lightNames.length >= 18, 'Window strand and bulbs exported');
  for (const name of lightNames) {
    const light = bounds(name);
    for (const curtain of curtains) {
      assert.ok(
        light.min.x > curtain.max.x + 0.08 || light.max.x < curtain.min.x - 0.08,
        `${name} clears gathered curtain fabric`,
      );
    }
    assert.ok(light.max.y < 3.13, `${name} stays below the ceiling`);
  }
  console.log('Beachfront window lights clear both curtains and the ceiling.');
}
export {json};
