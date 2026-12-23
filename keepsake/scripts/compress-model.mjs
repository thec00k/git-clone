import assert from 'node:assert/strict';
import {MeshoptEncoder} from 'meshoptimizer/encoder';

// Bits kept per decimal number: positions stay within 0.2 mm across the whole cabin, and
// texture coordinates (which run past 30 on the repeating wood) within a small part of a pixel.
const BITS = {POSITION: 15, TEXCOORD_0: 16, TEXCOORD_1: 16};
const DETAIL_BITS = 12;
const FLOAT = 5126;
const SIZES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, [FLOAT]: 4};
const PARTS = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16};
const EXTENSION = 'EXT_meshopt_compression';

/**
 * Packs the shapes inside a GLB so the room downloads faster (glTF's EXT_meshopt_compression).
 * Names, objects, materials and pictures are not touched. A model that is already packed is returned as it is.
 */
export async function compressModel(bytes) {
  await MeshoptEncoder.ready;
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength));
  if (gltf.extensionsUsed?.includes(EXTENSION)) return bytes;
  const binary = bytes.subarray(28 + jsonLength);
  const read = (view, offset = 0, length = view.byteLength) => {
    const start = (view.byteOffset ?? 0) + offset;
    return binary.subarray(start, start + length);
  };

  const chunks = [];
  let packedLength = 0;
  let unpackedLength = 0;
  const views = [];
  const store = data => {
    const byteOffset = packedLength;
    const padding = Buffer.alloc(-data.length & 3);
    chunks.push(data, padding);
    packedLength += data.length + padding.length;
    return {byteOffset, byteLength: data.length};
  };

  for (const image of gltf.images ?? []) {
    const picture = store(read(gltf.bufferViews[image.bufferView]));
    image.bufferView = views.push({buffer: 0, ...picture}) - 1;
  }

  const indices = new Set();
  const names = new Map();
  for (const {primitives} of gltf.meshes)
    for (const primitive of primitives) {
      assert.equal(primitive.mode ?? 4, 4, 'Only triangle meshes can be packed');
      if (primitive.indices !== undefined) indices.add(primitive.indices);
      for (const [name, id] of Object.entries(primitive.attributes)) names.set(id, name);
    }
  // Lists of the same kind are packed together: the cabin has over a thousand short ones.
  const groups = new Map();
  gltf.accessors.forEach((accessor, id) => {
    const view = gltf.bufferViews[accessor.bufferView];
    const stride = SIZES[accessor.componentType] * PARTS[accessor.type];
    assert.ok(view && !accessor.sparse && (view.byteStride ?? stride) === stride, 'Unexpected data layout');
    assert.ok(indices.has(id) || stride % 4 === 0, 'Unexpected data layout');
    const kind = indices.has(id) ? 'TRIANGLES' : 'ATTRIBUTES';
    const bits =
      kind === 'TRIANGLES' || accessor.componentType !== FLOAT ? 0 : (BITS[names.get(id)] ?? DETAIL_BITS);
    const key = [kind, stride, bits].join();
    if (!groups.has(key)) groups.set(key, {kind, stride, bits, accessors: []});
    groups.get(key).accessors.push(accessor);
  });
  for (const {kind, stride, bits, accessors} of groups.values()) {
    const lists = accessors.map(accessor =>
      read(gltf.bufferViews[accessor.bufferView], accessor.byteOffset, stride * accessor.count),
    );
    let values = Uint8Array.from(Buffer.concat(lists));
    const count = values.length / stride;
    let byteOffset = 0;
    accessors.forEach((accessor, i) => {
      Object.assign(accessor, {bufferView: views.length, byteOffset});
      byteOffset += lists[i].length;
    });
    if (bits)
      values = MeshoptEncoder.encodeFilterExp(
        new Float32Array(values.buffer),
        count,
        stride,
        bits,
        'Separate',
      );
    const packed = store(MeshoptEncoder.encodeGltfBuffer(values, count, stride, kind));
    views.push({
      buffer: 1,
      byteOffset: unpackedLength,
      byteLength: values.length,
      extensions: {
        [EXTENSION]: {
          buffer: 0,
          ...packed,
          byteStride: stride,
          count,
          mode: kind,
          ...(bits && {filter: 'EXPONENTIAL'}),
        },
      },
    });
    unpackedLength += (values.length + 3) & ~3;
  }

  gltf.bufferViews = views;
  // The second buffer holds no data; it only says how large the unpacked shapes are.
  gltf.buffers = [
    {byteLength: packedLength},
    {byteLength: unpackedLength, extensions: {[EXTENSION]: {fallback: true}}},
  ];
  for (const field of ['extensionsUsed', 'extensionsRequired'])
    gltf[field] = [...(gltf[field] ?? []), EXTENSION];

  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, ' ')]);
  const header = Buffer.alloc(20);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + json.length + packedLength, 8);
  header.writeUInt32LE(json.length, 12);
  header.write('JSON', 16);
  const binaryHeader = Buffer.alloc(8);
  binaryHeader.writeUInt32LE(packedLength, 0);
  binaryHeader.write('BIN\0', 4);
  return Buffer.concat([header, json, binaryHeader, ...chunks]);
}
