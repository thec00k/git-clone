# Woodland quality pass

Direction: Illustrated Nostalgia, following the approved production PDF. Retain authored camera poses, furniture placement, window size, interaction pivots and the 20-degree chair heading.

`quality-pass.py` runs after `materials.py` in the full `build.py` pipeline. Run each pass once on an unpolished scene. It eases desk/leg edges, adds a rolled lamp rim and chair welt, softens texture normals, and batches static logs/chimney in half-metre height bands. The window wall is additionally split left/right to retain useful close-view culling.

For this incremental revision, `export-quality.py` was run in background Blender with the existing unpolished `woodland-study.blend` as input. It publishes the study GLB and saves `woodland-quality.blend`. The original study source and live `woodland-session.blend` were preserved. Do not rerun the incremental pass on the already polished quality file: reopen the unpolished source or use the full build from its original room source.

The live scrapbook remains a separate articulated asset. Its study-only cloth roughness and normal strength are set in WorkbenchBook. User-selected colors, lettering, photographs, pivots and page animation remain dynamic.

Runtime sharing is limited to materials on explicitly marked static batches. Animated and individually tinted objects keep separate materials. Tiny added trim receives shadows but does not cast separate shadows.

## October 17 rebuild with the CRT-style restyle

`woodland-study.glb` and `woodland-study.blend` were rebuilt with the full `build.py` pipeline from the restyled `art/woodland/woodland.blend` (see `art/woodland/remodel-crt.py`, `art/woodland/restyle-furniture.py`). Before rebuilding, the pipeline was checked to reproduce the previously shipped GLB exactly from the pre-restyle source (256 nodes, 229 meshes, 55,516 triangles, 17 materials).

- `materials.py` maps the restyled parts to the study families: brass ferrules and lamp foot; cream ceramic desk drawer front, archive drawer and clock case; walnut joinery lamp base, clock base, archive plinth, shelf kick/base, map frame, door sill and guestbook legs; terracotta map pins. The study chair and window are still rebuilt by `build.py`, so the furniture restyle of those two does not apply here.
- `build.py` now authors the `hearth` / `portraitHearth` shots, which had been added to `src/generated/woodlandStudy.json` by hand. The exported anchors match the manifest again, and `check-woodland-study-assets.mjs` passes, including camera alignment.
- Result: 267 nodes, 236 meshes, 69,288 triangles, 17 materials, 6.83 MB (was 6.46 MB). Before/after captures are in `art/woodland/review/study-rebuild/`.

## Wood finishes (October 17, owner feedback)

The owner preferred wood to cream for a "modern nostalgia" cabin: a hand-built place in the woods with a few modern pieces, such as the CRT. The CRT keeps its rounded shape, and three pieces now each get their own wood. All use the project's own procedural tiles from `generate-textures.py`; no third-party textures.

- **CRT cabinet and hood:** medium walnut veneer (`oak` tile tinted `#b08868`), with projected grain. The screen keeps its runtime UVs. The bezel stays warm iron, and the knobs and antenna stay brass.
- **Desk drawer front:** the desk's own oiled oak.
- **Archive drawer:** warm honey planks (`timber` tile tinted `#f2c99f`).
- **Clock case:** the same walnut veneer as the CRT, at the owner's request. The base stays walnut joinery and the digits stay live.

Regenerating the textures reproduced every existing map byte-for-byte; only `oak-b08868-color.png` and `timber-f2c99f-color.png` are new. The study GLB is now 7.47 MB with 19 materials and 22 images. Captures are in `art/woodland/review/study-wood/`.

## Solid log walls and a log-beam ceiling (October 17, owner references)

The owner asked for walls that read as stacked solid logs, with no gaps between the logs and the wall or beside the door frame, and for a log roof with support beams that stays clear of the ceiling fan and light. `cabin-shell.py` (run by `build.py` before `materials.py`) now builds the walls and ceiling; the old course loop, corner posts and baseboards were removed from `build.py`.

- **Walls:** 17 courses on the old pitch, with the logs' room-side crowns where they were, so furniture, the map, the shelf and every camera corridor are unchanged. The radius grows from 0.112 to 0.13 m (with ±4 mm variation), so neighbouring courses overlap by 35 mm and meet in a shaded crease. Each log is modelled only in front of its wall plane, with a flat back, sharp edges and grain UVs that wrap around the log.
- **The cause of the "glued on" look:** the flat shell walls stood 30–40 mm in front of the creases between courses and showed as pale strips. The shell now sits on the logs' back planes (side walls 60 mm out, window and door walls 65 mm out).
- **Openings:** each window and door course is one full log with the opening cut out exactly (EXACT boolean, 10 mm inside the jambs, rail, head and sloped transom frame). Logs end behind the frames, so there is no gap beside the door or under the transom.
- **Corners:** side logs run into the end walls' shells and end logs run into the side shells, so each inner corner closes on log.
- **Ceiling:** 135 mm tongue-and-groove boards in honey timber over a walnut backing that shows in the grooves; four round log joists (0.22 m) spanning side wall to side wall at z = ±0.85 and ±1.6; and two heavy support beams (0.30 m) at x = ±1.55 spanning the window wall to the door wall, with the joists notched 30 mm into them.
- **Ceiling fan:** the inherited fan from `woodland.blend` (`ks_ceiling_fan`) is kept. Its blades hang at 3.20 m, below the beams, and the drop rod reaches the boards. The runtime spins `ks_ceiling_fan_blades` and puts the ceiling light at `ks_ceiling_fan_light`, which is now above the centre of the room instead of the old fallback point.
- `check-woodland-study-assets.mjs` adds a fan clearance check: no point on any `Cabin_*` log or beam (sampled every 5 cm along each triangle edge) may enter the blade sweep (blade radius + 10 cm, from 5 cm under the blades up to the canopy), and the canopy must meet the boards.
- Result: 293 nodes, 259 meshes, 56,696 triangles (was 69,288), 18 materials, 22 images, 7.01 MB (was 7.47 MB). The removed bevel modifiers on the old logs account for the triangle drop. Before/after renders are in `art/woodland/review/cabin-shell/`.
- Built headless with Blender 5.1.2 (the `bpy` wheel), the same major version that saved the files.

### Polish pass: log character, casing, fan glow (October 17, owner-approved suggestions)

- **Log character:** each log gets a tone from a small honey-to-weathered palette, a swell along its length (rings every ~0.7 m) and darker creases, stored in a `Tone` colour attribute that `materials.py` multiplies over a new `log-color.png` (the oak grain with seasoning checks and small knots, generated by `generate-textures.py`; every existing map regenerates pixel-identical). Logs share one new material, `Woodland_Cabin_Logs`, and the GLB carries `COLOR_0` only on the logs.
- **Casing:** 12 cm walnut casing around the window (sides, apron under the sill and both sloped transom edges) and the door (head and right side; the left side is 4.5 cm because the hearth mantel stands 5 cm from the jamb). Boards sit 10 mm into the log crowns.
- **Fan glow:** `useRoomAsset.ts` makes the cabin fan's glass bowl (`Fan_Bowl`, `CEILING_FAN_BOWL`) glow while the ceiling light is on. Only the cabin is affected; Beachfront and Neon City also have a `Fan_Bowl` and are unchanged.
- Result: 301 nodes, 267 meshes, 64,210 triangles, 19 materials, 23 images, 7.82 MB.

### Prop clearance (October 17, owner request)

- `check-woodland-study-assets.mjs` now tests every prop mesh against the shell, trim, beams and every other prop with triangle-level BVH intersection (`three-mesh-bvh`, now a dev dependency), once with both drawers shut and once pulled open by the runtime's travel. Only the window and door frames may enter the walls. It also checks that the map hangs within 5 mm of the log crowns, that floor furniture stands on the floor and desk things sit on the desk.
- It found three pre-existing faults, fixed in `build.py`: the desk lamp shade sat 8 cm inside the window sill (lamp moved 11 cm into the room), the map hung 2.7 cm off the log crowns (moved back onto them) and the guestbook table floated 2.3 cm with its book 8 mm above the top (both lowered). Before/after lamp renders are in `art/woodland/review/cabin-shell/`.

## Wall mounts and hide rug from Snowy Mountain (October 20, owner request)

Snowy Mountain is retired as a separate room. The owner asked to keep its deer and bear wall mounts and its fur rug, so `wall-mounts-and-rug.py` (run by `build.py` after `quality-pass.py`) rebuilds them from the Snowy script on branch `codex/snowy-mountain-room` (commit 7037e85).

- **Mounts:** the deer (`Mount_Deer`, x -1.73) and bear (`Mount_Bear`, x 1.46) hang either side of the window, as in Snowy. They sit 6 mm further into the room so the plaques rest on the log crowns.
- **Hide rug:** `Hide_Rug` is 76% of Snowy's size and centred at (0.15, 0.55). That keeps it clear of the chair, the beanbag, the hearth and the holiday tree and pumpkin. It uses Snowy's marbled sheepskin image (`marbled-fur.jpg`, made with an image generator; ledger entry `hide-rug-fur-ai`).
- **When they show:** all three are in the GLB but hidden by default (`src/components/room3d/WoodlandKeepsakes.tsx`). The rug shows only while the room's season is winter, chosen or by the calendar. Each mount hangs only after the visitor picks it in the drawer's Extras tab (free; saved as `roomDecor.wallMounts`).
- `check-woodland-study-assets.mjs` treats all three as props for the clearance check, and it passes. The GLB grows from 7.8 MB to 9.2 MB (87,035 triangles).

### Furniture remodel (October 20, owner request)

`build.py` runs `furniture-remodel.py` after `cabin-shell.py`: every furniture piece is rebuilt in the CRT family inside its old footprint, and the CRT keeps its approved October 17 remodel. New parts name their material family in `ks_family` for `materials.py`. It was written in a Blender session on the owner's PC (branch `claude/woodland-overlaps-and-retire`). Details and before/after renders: [`art/woodland/review/furniture-remodel/`](../woodland/review/furniture-remodel/README.md).

## Room dressing (December 23, owner feedback: "I still feel like I'm in an empty box")

The room was one unbroken honey tone: bare log walls, a bare floor and wooden furniture, with no textiles and nothing hanging. `dressing.py` (run by `build.py` after `wall-mounts-and-rug.py`) adds a few large moves in a restrained palette (madder red, indigo, forest green, cream), then a small number of hero pieces. Everything is built in the script and nothing is clickable.

- **Floor:** the boards take a darker oiled finish (a multiply on the existing floor material, no new image), so walls, floor and furniture separate. A 2.7 x 2.1 m flat-woven rug lies under the chair and the middle of the room. In winter the hide rug lies over its hearth end.
- **Window:** forest-green wool curtains on an iron rod above the gable peak, tied back over the casing and resting on the sill. Nothing crosses the glass; each panel covers about 20 cm of it at the top corner and almost none at the tie.
- **Walls:** a walnut shelf with an unlit hurricane lantern, books and a crock of dried grass (left wall, window end); three framed prints of different sizes (left wall, hearth end) and a wide one on the window wall left of the window, below where the deer mount hangs (the wall right of the window is left for the photo clothesline); a canoe paddle high on the right wall toward the door, grip pointing at the window, with crossed snowshoes below it (the corner by the window stays clear for the photo clothesline); a hook rail by the door with a wool coat, plaid scarf and felt hat, and a canvas pack on the floor.
- **Hearth:** candlesticks, a mantel clock, a small leaning print and a jar on the mantel; split firewood in an iron rack and a stand of fire irons in the corner; a wicker basket with a plaid blanket.
- **Floor level and overhead:** a fern in a stoneware crock by the guestbook table; a weathered crate with books and an enamel mug by the beanbag; a stack of books on the rug; a crock, books and a wicker creel on top of the bookshelf; five bundles of dried herbs under the left beam and an unlit lantern over the beanbag.
- **Making way:** four roots, switched in `WoodlandKeepsakes.tsx`. `Dressing` always shows. `Dressing_Mantel` hides on every holiday (the holiday props stand on the mantel). `Dressing_Woodpile` hides at Christmas and Halloween (the tree and the big pumpkin take that corner). `Dressing_Coats` hides while a poster hangs beside the door (`RoomPoster.tsx` uses that wall).
- **Materials:** five new ones. `Woodland_Dressing_Wool` (the linen tile), `_Glaze` and `_Leaf` take their colour from each part's `Tone` attribute, as the logs do, so one material covers many things. `_Rug` and `_Prints` use two new pictures drawn by `generate-textures.py`: `rug-color.png` and `prints-color.png` (a plaid, four prints and a clock face on one sheet). Iron, brass, walnut, oak, paper and the log material are the room's own. Parts are joined into one mesh per root and material (27 meshes), and untextured parts carry no UVs.
- **Checks:** `check-woodland-study-assets.mjs` treats the dressing as part of the shell, so it is tested against every prop; the rug counts as floor covering (the chair stands on it).
- **Result:** 118,153 triangles (was 82,795), 32 materials (was 27), 404 meshes (was 377), 27 images (was 24), 6.21 MiB (was 4.71 MiB). Before and after pictures: `art/woodland-study/review/dressing/`.
