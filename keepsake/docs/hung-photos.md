# Photos hung in the room

Added: 2026-12-23. Owner request: hang your own photos in the room, on a clothesline and on the windowsill, so the room feels personal.

## What it is

- **Clothesline**: a length of twine with five wooden clothespins. A photo hung on it becomes a small instant print that stirs slightly (still when the system asks for less motion). In Woodland, Beachfront and Sky Castle the line starts on the window wall, right of the window above the filing cabinet, and crosses the corner to the right wall. Neon City's hexagon shelves fill that corner, so its line crosses the left corner instead. Woodland's line hangs below the bear mount.
- **Windowsill**: three places where a smaller print stands leaning against the window. Sky Castle's sill is two short shelves, so its places are spread across both.
- Both show in all four rooms and keep the same photos when the room is switched.

## Using it

Click the line or the sill, or choose Room > Collections > **Hang photos** (opens the line; this is also the keyboard route). The camera moves in, standing further back on a narrow phone so every place stays on screen. Each place shows **+** (hang) or **×** (take down), and a small tray above the photos lists the archive photos not yet on show plus **New photo** (from the device; it is stored in the archive first, like every upload). **Done** or Escape returns to the room; opening the scrapbook from the close-up ends it too. The line and sill do not answer clicks while the desk is in use. Visitors (View as) see the line and pins but no photos, the same rule as the cabinet photo frame, because archive photos have no sharing setting of their own.

## Data

`state.hungPhotos = {line: (id | null)[], sill: (id | null)[]}` holds archive photo ids only (`src/lib/hungPhotos.ts`). The archive is never changed; a photo deleted from the archive simply leaves its peg empty. Room backups validate and keep the field, and account sync carries it with the rest of the private room state. `hangPhoto(state, photoId)` hangs a photo on the first free peg (line, then sill) and returns `null` when all eight are taken: the film strip in the archive drawer uses it for "Hang in the room" (`views/Archive.tsx`).

## Code

- `src/components/room3d/HungPhotos.tsx`: the line, pins, prints, close-up and tray. Per-room positions are the `PLACES` table at the top. No lights are added; prints are drawn from a 512-pixel copy of the photo.
- `src/lib/hungPhotos.ts`: slots, hang, take down.
- Mounted by one line in `RoomModel.tsx`; the menu entry in `RoomControls.tsx` sends a `ks-hang-photos` window event; the close-up borrows the camera with the same `ks-frame-view` event the cabinet frame uses. Styles are the `.ks-hang-*` rules at the end of `src/ui-theme.css`.

## Checks

- `node scripts/check-hung-photos.mjs` (in `npm run check:acceptance`): peg order, taking down, a full room, a photo gone from the archive, backup round trip and refusal of broken data.
- `node scripts/check-hung-photos-browser.mjs` against a running dev server (about ten minutes with software rendering; leave the source alone while it runs): in each of the four rooms, open the line from the Room menu, hang two archive photos, take one down, stand a device photo on the sill, reload, and confirm visitors see no photos.

## Open

- Picking a photo for a chosen peg happens in a flat tray of thumbnails. The archive drawer's film strip hangs a photo on the first free peg instead.
- Looked at in a phone-sized browser window (390 by 844), not on a real phone or an ordinary graphics card. Each print is one small texture and two meshes.
- While a close-up is open, other Room menu places (Bookshelf, Memory wall) do not move the camera until Done is pressed; the cabinet frame behaves the same way.
- Whether friends should see hung photos is the owner's call; today they do not.
