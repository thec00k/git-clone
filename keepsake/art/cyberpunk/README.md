# Neon City

`build.py` starts from the retired `public/room/woodland/woodland.glb`, so it can no longer run; `cyberpunk.blend` is now the source. Run `validate.py` and `scripts/check-neon-assets.mjs` after every export, and `node scripts/publish-cyberpunk.mjs` to refresh the asset manifest SHA-256 and the generated room asset URL.

Furniture remodel (October 25, 2026): `blade-remodel.py` ran once on `cyberpunk.blend` (`blender -b art/cyberpunk/cyberpunk.blend --factory-startup -P art/cyberpunk/blade-remodel.py`). It builds the furniture with the Woodland shapes (`art/woodland-study/furniture-remodel.py`, `KS_ROOM = 'cyberpunk'`) and gives the room a cyberpunk, Blade Runner mood. Details and before/after renders: `review/blade-remodel/README.md`.

`infinity.py` replaces the former clouds with a shallow ceiling frame, smoked face and nested neon rectangles for Blender preview. `NeonAtmosphere.tsx` draws view-dependent virtual reflections in the browser without real-time reflection rendering. Room / Atmosphere / Infinity mirror supports Multicolor, Match CRT and Off. The legacy cloudPalette preference key remains for backup compatibility. The corner behind the beanbag is clear.

`chest.py` creates the metallic capsule in `time-capsule-metal.blend` and exports the separate furniture GLB. Metallic and Attic wood remain selectable.

The shared room interaction anchors are retained. Hologram cat, car and flower are available in the drawer. Lava and jellyfish motion respect reduced motion; the world map follows CRT color. The central ceiling beam remains removed, and validation checks the lamp rests entirely on the desk.

Browser acceptance: `scripts/check-neon-scene-browser.mjs`, with screenshots in `art/demo-work`. Tests use isolated browser storage.

`window.py` replaces the curtains and square crossbars with a rounded neon border and a 22 cm recessed metal reveal. The original sill and window interaction anchors remain.

## Room dressing (December 23, owner feedback: "I still feel like I'm in an empty box")

The room was dark and nearly empty: bare concrete panels, a bare deck and a few neon lines. `dressing.py` adds a few large pieces that carry their own value contrast (pale or coloured surfaces, bevelled edges, very little glow), in pink, cyan and amber against blue-violet, then a small number of hero pieces. It is one more pass on `cyberpunk.blend` and is safe to re-run (it removes its own objects first). Everything is built in the script, nothing is clickable and no light was added.

```
python3 art/cyberpunk/generate-textures.py        (only when the pictures change)
blender -b --factory-startup -P art/cyberpunk/dressing.py
python3 art/pipeline/shrink-textures.py public/room/cyberpunk/cyberpunk.glb
node scripts/publish-cyberpunk.mjs
```

- **Floor:** a 2.64 x 2.16 m wool rug (indigo, with wide arcs and bars in pink, amber, cyan and bone) under the chair, the desk's front legs and the middle of the room. It replaces the plain dark rug and keeps its name, `Semantic_Rug_oatmeal_linen`, so a rug chosen in the drawer still swaps it out and the chair still stands on it. `Semantic_Rug_terracotta` is gone from this room.
- **Overhead:** a galvanised duct hangs on drop rods along the right wall above the bookshelf, turns the corner and runs over the door, with two louvred grilles. It hangs 18 cm off the walls, so the corner neon and the ceiling ring pass behind and above it, and it stops short of the left wall. Two conduits run along the top of the left wall to a junction box that feeds the map.
- **Window wall:** a tall enamel sign with four made-up glyphs between the window and the honeycomb lights (the only new thing that glows, with the status panel below); a snake plant in a dip-glazed pot in the corner by the pink neon. The plant stays under 1.45 m because the photo clothesline crosses that corner at 2.25 m; the sill and the wall left of the window are untouched.
- **Left wall:** three taped posters above the beanbag (a banded sun over towers, a glyph in a ring, a striped flyer); under the map, two stacked flight cases and a small amber one, with a status panel and two magazines.
- **Right wall:** on top of the bookshelf, three card archive boxes and three rolled drawings.
- **By the door:** a hook rail with an amber rain jacket, and a courier bag on the floor.
- **Making way:** the jacket, rail and bag are one root, `Neon_Dressing_Coat`, hidden by `NeonAtmosphere.tsx` while a shop poster hangs on that wall (`RoomPoster.tsx`). Everything else is under `Neon_Dressing` and always shows: it is clear of the holiday tree and pumpkins, the window garland, the neon heart and cherry signs, the Snake poster, the sill decorations, the photo clothesline and the walking area.
- **Lettering:** every word is a made-up glyph drawn by `generate-textures.py` (strokes on a 3 x 4 lattice; the ones that resembled real letters were left out).
- **Materials:** four new ones. `Neon Dressing Gloss` and `Neon Dressing Matte` take their colour from each part's `Tone` attribute, so two materials cover every painted, glazed, card and cloth part. `Neon Dressing Rug` and `Neon Dressing Prints` use `textures/rug-color.jpg`, `prints-color.jpg` and `prints-glow.jpg` (posters, sign face, panel, labels and magazine covers on one sheet; `prints-sheet.json` says where each sits). Parts are joined into one mesh per root and material: six meshes.
- **Triangle budget:** the old 3D skyline behind the window (seen until the dot-grid window has painted, and with `?window=painted`) is closed tubes and slabs. `dressing.py` deletes the faces of those closed shapes that point away from every place the camera can stand; they were never drawn, so the skyline looks the same. That frees 32,805 triangles.
- **Result:** 156,441 triangles (was 174,020), 321 primitives (was 317), 74 materials (was 70), 31 images (was 28), 2.85 MiB (was 2.77 MiB). The dressing itself is 15,766 triangles. Before and after pictures: `art/cyberpunk/review/dressing/`.
