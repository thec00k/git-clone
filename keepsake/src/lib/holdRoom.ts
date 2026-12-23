/** Sent while a photo or sticker is being moved, so the 3D room behind the page stops redrawing until it is let go. */
export const HOLD_ROOM_EVENT = 'ks-hold-room';

export function holdRoomPicture(held: boolean) {
  window.dispatchEvent(new CustomEvent(HOLD_ROOM_EVENT, {detail: held}));
}
