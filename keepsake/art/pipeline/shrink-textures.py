"""Store the pictures inside GLB models as WebP so rooms download faster.

    python art/pipeline/shrink-textures.py public/room/woodland-study/woodland-study.glb [more.glb ...]

Needs Pillow. Run it after exporting a model from Blender, then run the matching assets: or publish script.
Do it in that order: the Woodland publish script also packs the shapes, and a packed model is skipped here.
Surface pictures (normal, roughness, anything that is not colour) stay pixel for pixel identical;
colour pictures use high-quality WebP. Geometry, names and materials are not touched.
"""
import io
import json
import struct
import sys

from PIL import Image

COLOUR_SLOTS = {'baseColorTexture', 'emissiveTexture'}
COLOUR_QUALITY = 92


def texture_slots(node, slots, key=''):
    """Which material slots use each texture index."""
    if isinstance(node, dict):
        if key.endswith('Texture') and 'index' in node:
            slots.setdefault(node['index'], set()).add(key)
        for name, child in node.items():
            texture_slots(child, slots, name)
    elif isinstance(node, list):
        for child in node:
            texture_slots(child, slots, key)


def renumber_views(node, new_index):
    if isinstance(node, dict):
        if 'bufferView' in node:
            node['bufferView'] = new_index[node['bufferView']]
        for child in node.values():
            renumber_views(child, new_index)
    elif isinstance(node, list):
        for child in node:
            renumber_views(child, new_index)


def webp(raw, colour):
    image = Image.open(io.BytesIO(raw))
    # Only 8-bit pictures survive the change; an earlier run already did WebP ones.
    if image.mode not in ('RGB', 'RGBA', 'L', 'P') or image.format == 'WEBP':
        return None
    has_alpha = image.mode == 'RGBA' or 'transparency' in image.info
    image = image.convert('RGBA' if has_alpha else 'RGB')
    out = io.BytesIO()
    if colour:
        image.save(out, 'WEBP', quality=COLOUR_QUALITY, method=6, exact=True)
    else:
        image.save(out, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    return out.getvalue() if out.tell() < len(raw) else None


def shrink(path):
    data = open(path, 'rb').read()
    json_length = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20 : 20 + json_length])
    if 'EXT_meshopt_compression' in gltf.get('extensionsUsed', []):
        print(f'{path}: already packed, skipped')
        return
    binary = data[28 + json_length :]
    views = gltf['bufferViews']
    chunks = []
    for view in views:
        start = view.get('byteOffset', 0)
        chunks.append(binary[start : start + view['byteLength']])

    # Identical pictures are stored and decoded once.
    images = gltf.get('images', [])
    textures = [texture for texture in gltf.get('textures', []) if 'source' in texture]
    first_copy = {}
    for texture in textures:
        raw = chunks[images[texture['source']]['bufferView']]
        texture['source'] = first_copy.setdefault(raw, texture['source'])

    slots = {}
    texture_slots(gltf.get('materials', []), slots)
    uses = {}
    for index, texture in enumerate(gltf.get('textures', [])):
        if 'source' in texture:
            uses.setdefault(texture['source'], set()).update(slots.get(index, set()))

    changed = False
    for source, used_by in uses.items():
        image = images[source]
        small = webp(chunks[image['bufferView']], bool(used_by) and used_by <= COLOUR_SLOTS)
        if not small:
            continue
        changed = True
        chunks[image['bufferView']] = small
        views[image['bufferView']]['byteLength'] = len(small)
        image['mimeType'] = 'image/webp'
        for texture in textures:
            if texture.get('source') == source:
                texture.setdefault('extensions', {})['EXT_texture_webp'] = {'source': texture.pop('source')}
    if not changed:
        return

    # Drop the spare copies and renumber what pointed past them.
    spare_views = {image['bufferView'] for i, image in enumerate(images) if i not in uses}
    kept_images = sorted(uses)
    kept_views = [i for i in range(len(views)) if i not in spare_views]
    gltf['images'] = [images[i] for i in kept_images]
    gltf['bufferViews'] = [views[i] for i in kept_views]
    for texture in textures:
        holder = texture if 'source' in texture else texture['extensions']['EXT_texture_webp']
        holder['source'] = kept_images.index(holder['source'])
    renumber_views(gltf, {old: new for new, old in enumerate(kept_views)})

    for field in ('extensionsUsed', 'extensionsRequired'):
        gltf[field] = sorted({*gltf.get(field, []), 'EXT_texture_webp'})
    packed = bytearray()
    for i in kept_views:
        packed.extend(b'\0' * (-len(packed) % 4))
        views[i]['byteOffset'] = len(packed)
        packed.extend(chunks[i])
    packed.extend(b'\0' * (-len(packed) % 4))
    gltf['buffers'][0]['byteLength'] = len(packed)
    text = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode()
    text += b' ' * (-len(text) % 4)
    total = 28 + len(text) + len(packed)
    with open(path, 'wb') as out:
        out.write(struct.pack('<III', 0x46546C67, 2, total))
        out.write(struct.pack('<I4s', len(text), b'JSON') + text)
        out.write(struct.pack('<I4s', len(packed), b'BIN\0') + packed)
    print(f'{path}: {len(data) / 1048576:.2f} -> {total / 1048576:.2f} MiB')


for model in sys.argv[1:]:
    shrink(model)
