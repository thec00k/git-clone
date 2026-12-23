import * as THREE from 'three';

/**
 * Lays a photo flat on the cabinet frame's picture sheet: upright, edge to edge, top-left at (0, 0).
 * Room exports can leave wood-grain coordinates on the sheet, which show a photo sideways and smeared.
 */
export function layPhotoOnSheet(sheet: THREE.BufferGeometry) {
  const geometry = sheet.clone();
  const position = geometry.getAttribute('position');
  const {min, max} = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute);
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (position.getX(i) - min.x) / (max.x - min.x);
    uv[i * 2 + 1] = (max.y - position.getY(i)) / (max.y - min.y);
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // The sheet leans back, so its real height is measured along the slope.
  return {geometry, aspect: (max.x - min.x) / Math.hypot(max.y - min.y, max.z - min.z)};
}

/** Fills the sheet and trims the overhang evenly, so a wide photo is not squeezed into a tall frame. */
export function cropToSheet(texture: THREE.Texture, photoAspect: number, sheetAspect: number) {
  texture.repeat.set(Math.min(1, sheetAspect / photoAspect), Math.min(1, photoAspect / sheetAspect));
  texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
}
