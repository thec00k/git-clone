# Woodland dot-grid window (prototype)

Status, December 10, 2026: opt-in preview behind `?window=dots` (for example `/?window=dots` or `/?view=window&window=dots`). Without the flag the Woodland window keeps its painted layers (`WoodlandStudyExterior.tsx`), so the two can be compared side by side. Nothing is saved; the flag only changes what is drawn outside the window.

Reference: an Instagram clip the owner shared (dwcminh.ascii, "seaside"): a small pixel picture shown as a grid of tiny round dots, so it reads like a warm halftone print, with scripted motion (gulls on set paths, sparkles, a breeze). Nothing from that clip is copied; the scene, sprites and code here are original.

## What it shows

- A forest clearing: sky, sun or moon, drifting clouds, a far mountain range, two rows of pines with broadleaf trees in front, a meadow and a stream.
- **Wildlife on scripted paths**: a deer walks in, grazes twice and walks on (58 s loop); a fox trots in from the other side, stops, and trots off (42 s loop, its eye glints at night); small flocks of birds cross the sky by day and dusk (48 s loop). The loops have different lengths, so the combinations keep changing.
- **Seasons** follow the room's season: spring green with blossom trees and drifting petals, summer green with fireflies at dusk and night, autumn gold and orange with falling leaves, winter snow with bare trees, snowy pines, a frozen stream and falling snow.
- **Time of day** follows the room: day, dusk (low orange sun, warm tint) and night (stars that twinkle, a shooting star now and then, everything dimmed and blue).
- A slow breeze sways the tree crowns and the grass along the sill; the stream glints.
- Rain and snow from the Weather setting still fall outside as before.
- Reduced motion holds one still frame (the deer grazing) and turns off the parallax.

## How it works

- `src/components/room3d/woodlandDotScene.ts` paints the picture in code into three small RGBA layers (far, trees, near), 152 x 189 pixels each: the window opening is 120 x 165 dots plus overscan. Every animal and particle position is a function of the clock, so a given time always paints the same frame. Sprites are short text grids in the file, easy to redraw.
- `src/components/room3d/DotGridWindow.tsx` repaints 12 times a second (a stepped, hand-animated feel; about 1.6 ms per paint in headless Chromium) and draws one card behind the window with a shader. The shader finds where each view ray crossed the window opening (the same method as the Beachfront pixel window, PR #42), so the dot grid stays locked to the window frame while the three layers shift with the viewing angle (weights 1, 0.6, 0.25, clamped so no edge can show). Each dot is round on a dark ground; when dots get smaller than about two screen pixels (far views) the pattern fades to its average colour so it does not shimmer.
- Window opening, from `art/woodland-study/build.py`: x -1.08 to 0.78, sill y 1.137, transom apex y 3.69, inner face z -2.125.

## Not done yet

- Only checked in headless Chromium with software rendering (screenshots below). Not yet watched on a real GPU or a phone.
- Holidays add nothing to the view; the room's holiday props still show indoors.
- Phase changes switch instantly (no crossfade).
- The painted layers remain the default; making this the default (or a setting) is the owner's call.

## Verification (December 10)

`npm run build` passes; Prettier clean. Headless Chromium (SwiftShader), 960 x 600: window view by day, dusk and night across autumn, winter and summer, the establishing view, the desk view, and reduced motion. A 30 s clip of the scene itself (autumn day, the deer and fox crossing) was rendered from the same painter. Shots and clip are in the project's shared folder under `keepsake/woodland-dot-window/`.
