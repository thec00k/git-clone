# Dot-grid window: Woodland and the other rooms

Status, December 22, 2026: this is now the view outside every room's window, by the owner's decision. `?window=painted` brings back each room's earlier scenery (`WoodlandStudyExterior.tsx`, `BeachfrontScenery.tsx`, `SkyCastleScenery.tsx`) so the two can be compared. Nothing is saved; the flag only changes what is drawn outside the window. Until that day it was an opt-in preview behind `?window=dots`.

The first version (December 10) was a rough sketch. On December 17 the owner asked for finished, video-game-quality pixel art, and the scene and animals were redrawn from scratch at nearly three times the detail. This note describes that second version.

## Woodland looks out on a wide view (December 23)

The owner found the window read like a projector screen: flat, and it made the room feel smaller. The cause was that the picture was fixed to the window opening. Walking toward it enlarged it like a poster, and walking sideways slid it about a tenth as far as real scenery would. Woodland was rebuilt first to work the other way round; the other three rooms followed the same day (next section).

- **Dots at a distance.** Each dot is looked up by the direction of the view ray through the window, not by where the ray crosses the opening. The scenery therefore keeps its size on screen as you walk: from the back of the room the window shows a narrow slice (about 130 dots across: meadow, the low trees and the mountain's flank), and as you walk up the frame grows around the view and shows more, until at the desk you see the whole mountain, the sky and the sun or moon. Walking sideways, the frame slides across scenery that stays put, as it does in a real window.
- **A wider picture.** Woodland paints 520 x 375 dots (was 248 x 307), recomposed around one peak a little left of centre (kept low enough, 76 dots, that its top and some sky show from the room's opening view), with a far, hazy forest on the hills, a nearer forest that is low in the middle and tall at the sides, the stream, and two big pines standing close to the cabin. Past its left and right edges the picture repeats mirrored, so a glancing view from the corner of the room still finds country; above the top row the sky carries on.
- **Layers that slide by whole dots.** The far layer never moves. Against it, per metre you stand to the side of the window: the near forest slides 7 dots, the meadow 5 dots at the treeline up to 52 at the bottom row (a shear by row), each animal as one rigid piece by the amount the ground slides at its feet, and the two close pines 34 dots. Each slide eases to a cap (12, 56 and 56 dots).
- **Numbers** (`VISTAS.woodland` in `dotWindow/gfx.ts`; a room gets the wide view by having an entry in that table): 260 dots per unit of tan(view angle), which is about 4.5 screen pixels a dot on a 1080p screen; the treeline sits 0.12 above eye level so the meadow shows over the sill.
- **Animals** stand on their own layer (canvas width, rows 170 to the bottom). The painter sends a box and the row of the feet for each one; the shader slides each box rigidly. Their shadows stay on the meadow. Their stops are a little right of the peak, where the room's opening view looks.
- **Reduced motion** holds the scene's clock still, as before. The view still follows the camera, because that is the room's geometry, like the walls.
- **Cost.** Painting, same machine, steady state: 1.6 to 3.4 ms a tick before, 2.7 to 4.8 ms now. Sent to the graphics card each tick: 1.22 MB before, about 2.5 to 3.0 MB now (three full layers of 0.78 MB, the animals' layer of 0.43 MB only while an animal is about, and the far layer three times a second, not twelve: birds, the owl and the shooting star moved to the trees layer so the far layer only holds sky, clouds and mountains). The first picture after a change of season or time of day takes 140 to 290 ms (was 80 to 140 ms), in the worker. Not yet measured on a real graphics card or phone.
- **Card.** Woodland's card behind the window is cut into 6 x 6 pieces. As one quad, with software rendering, half the window showed a skewed picture from close up.
- **Not done, on purpose.** No glazing bars, glass or real objects outside the window; nearer things do not grow as you approach (only the far-away behaviour is modelled); animals do not appear in the mirrored repeat (from the far front corner of the room a shadow can show there without its animal).

Stills from six spots in the room, each season, and a filmed walk are in the project's shared folder under `keepsake/woodland-depth/`.

## The other three rooms look out on a wide view too (December 23)

The owner asked for the same depth in every room. Each scene was recomposed for the wide view (not stretched), and the old way of showing the picture, fixed to the window opening, was removed from `DotGridWindow.tsx` and `gfx.ts`: every room has an entry in `VISTAS`. All three use 260 dots per unit of tan, like Woodland. The walking eye height is 1.32 and the room's opening view stands at about x 0.65, z 1.6, so each scene puts its subject where that first view looks.

- **Beachfront looks out to sea.** `beach.ts` and the new `beachScenery.ts` paint 640 x 260 dots; the horizon is 0.2 above eye level so the beach and rowboat show over the sill. The far layer (sky, clouds, hazy headlands, a dead level sea horizon) never moves. Per metre you stand aside, the lighthouse on its rock (now with a keeper's cottage), its beam and the gulls slide 3 dots; sea and sand shear from 2 dots at the horizon to 52 at the bottom row; a near dune, marram grass and a three-post sand fence with rope slide 34. The sloop, rowboat, sandpipers, crab, turtle or seal and the sun glitter ride the animals' layer as rigid pieces. The sloop beats up and down and comes about so it never meets its mirror image; clouds form and thin away from the canvas edges. Cost: 1.8 to 2.5 ms a tick (was 1.0 to 1.5), about 2.1 MB uploaded a tick (was 1.22).
- **Sky Castle looks over a cloud sea.** `sky.ts` paints 520 x 360 dots; the far edge of the cloud sea sits 0.045 above eye level. The sky, sun, cloud towers and faint islets never slide; the pearl citadel, alone on its layer and rising out of mist, slides 6 dots per metre; the middle air 10 and the cloud sea 10 to 58 by row; the waterfall island 22 and a smaller island 16 (rigid pieces on the animals' layer); the heron's ledge, a hanging rock with its vines and the sky spirit 34. `once` in this room's vista keeps the citadel and front layers from repeating past the canvas edges, so the citadel never shows twice (sky and sea still repeat mirrored). The spirit and phoenix fade in and out near the canvas edges. The wall is 0.35 deep here, so the round opening seen from the room is its back moulding. Cost: 1.3 to 3.6 ms a tick, 2.2 to 2.8 MB sent.
- **Neon City looks down a canyon of towers.** `city.ts` paints 520 x 340 dots. The opening view shows the canyon with the moon (or setting sun) at its end, the cat on the parapet and one big sign; walking up reveals the whole skyline, the megatower tops, and the wall and windows across the street. Per metre to the side: the two banks of towers 6 dots (cap 12), the roof across the street 22 (cap 40, one rigid sheet with the cat and pigeons painted on it, so the animals' layer is unused), a close building corner with a fire escape, a cable and a tall pink sign 40 (cap 64). The palette is pink, cyan and amber on blue-violet. Cost: 0.3 to 0.8 ms a tick, about 1.7 MB sent.

**Checked** (December 23, software rendering): four seasons by day, dusk and night plus rain and snow as flat pictures for every room (the far layer is opaque everywhere, no stray rows at the canvas edges); in each room the opening view, close to the glass and the far left and right of the walking area by day, and the opening view at dusk and night. No holes, picture or card edges, or old built-in scenery showed.

**Known limits**, all small or older than this work:

- From hard against the window wall at the far sides, the mirrored repeat can show a second landmark (Beachfront's lighthouse, Neon City's sign or tree), never both at once except in Neon City's far corners. The sun and moon look egg-shaped from the front corners, because the picture is flat.
- Woodland's painter does not read the weather, so its sky stays clear in rain. The room's own falling rain and snow are faint from the opening view, and in Neon City and Sky Castle the solid card hides them beyond it.
- Sky Castle's reduced-motion still has the spirit's tail behind the window rim from the opening view.
- Nothing here has been watched on a real graphics card or a phone, or as moving clips.

The sections below describe the scenes and the December 17 to 22 work. Where they say the picture is fixed to the window opening or give smaller canvas sizes, that was true until December 23.

Reference: an Instagram clip the owner shared (dwcminh.ascii, "seaside"): a small pixel picture shown as a grid of tiny round dots, so it reads like a warm halftone print, with scripted motion (gulls on set paths, sparkles, a breeze). Nothing from that clip is copied; the scene, animals and code here are original.

## What it shows

- A forest clearing: a dithered sky with sun or moon, billowing clouds, two snow-capped mountain ranges with shaded faces and valley mist, a pine forest with birches and broadleaf trees, a meadow with grass, flower drifts, rocks, a fallen log and a winding stream, and (since December 23) two big pines close to the cabin, with tall grass along the bottom.
- **Wildlife that turns up at random**. Each animal has a scripted path, and for every pass a dice roll decides whether it comes at all, how long it waits, which side it enters from and how near it passes. The room also starts at a random point in the scene's clock, so every visit is different, and sometimes the clearing is empty:
  - a buck walks in, grazes, lifts his head to listen and walks on (96 s);
  - a doe with a fawn trailing behind crosses farther back and grazes twice (120 s);
  - a fox trots through close to the window and stops twice to listen (70 s);
  - a rabbit hops across the meadow, sits up and hops off (56 s);
  - flocks of birds cross the sky by day and dusk (84 s); an owl glides past at night (56 s).
- The animals are jointed figures, not flip-book sprites: legs bend at the knee and each step matches the ground covered, so feet do not slide. They are shaded with the scene's light and cast a ground shadow.
- **Seasons** follow the room's season: spring green with blossom and drifting petals and butterflies, summer with pollen by day and fireflies at dusk and night, autumn gold and red with falling leaves and mushrooms, winter snow with bare trees, snowy pines, a frozen stream and falling snow.
- **Time of day** follows the room: day, dusk (low sun, warm light, long shadows, violet shade) and night (moonlight, twinkling stars, a shooting star now and then).
- Wind moves through the trees and grass in gusts, mist drifts over the meadow, and the stream ripples and glints.
- Rain and snow from the Weather setting still fall outside as before.
- Reduced motion holds one still frame (the buck grazing, the fox listening, the rabbit sitting). In the three rooms with a fixed picture it also turns off the parallax.

## How it works

- `src/components/room3d/dotWindow/` paints the picture in code into four RGBA layers (far, trees, near, front), 248 x 307 pixels each: the window opening is 200 x 275 dots plus overscan. (Woodland's canvas is now 520 x 375 with a fifth layer for the animals; see the December 23 section. `gfx.ts` holds both canvas sizes and the worker sets the one a room needs before it paints.)
  - `gfx.ts`: colours, 4-tone ramps, time-of-day grading, ordered dithering and noise.
  - `scenery.ts`: the still scenery for one season and time of day. It is painted once (about 0.1 s) and kept.
  - `creatures.ts`: the deer, fox and rabbit as jointed shapes with their gaits.
  - `index.ts`: the routes and everything that moves. Every position is a function of the clock, so a given time always paints the same frame; the random visits are seeded from the clock too (`visit` in `index.ts`).
- `src/components/room3d/DotGridWindow.tsx` repaints 12 times a second (a stepped, hand-animated feel; about 2 ms per paint in headless Chromium) and draws one card behind the window with a shader. The shader finds where each view ray crossed the window opening (the same method as the Beachfront pixel window, PR #42), so the dot grid stays locked to the window frame while the four layers shift with the viewing angle (weights 1, 0.7, 0.38, 0.06, clamped so no edge can show). Each dot is round on a dark ground; when dots get smaller than about two screen pixels (far views) the pattern fades to its average colour so it does not shimmer.
- Window opening, from `art/woodland-study/build.py`: x -1.08 to 0.78, sill y 1.137, transom apex y 3.69, inner face z -2.125.

December 22: at the owner's request the animal visits were randomized and the stream was made about half as wide again.

## The other rooms (December 22)

At the owner's request the same dot-grid view now exists for the other three rooms. Each has its own scene file in `dotWindow/`, shares the canvas, the drawing kit (`gfx.ts`, `kit.ts`), the animal renderer (`creatures.ts`) and the random visits (`actors.ts`), and follows the room's season, time of day and weather. `VISTAS` in `gfx.ts` holds each room's canvas size, view and layer slides; `DotGridWindow.tsx` holds a small table with each room's reduced-motion moment.

- **Beachfront** (`beach.ts`, 200 x 196 dots): sea with rolling swell and glitter under the sun or moon, a wave that runs up the sand and slides back, a headland with a working lighthouse whose lamp turns and sweeps a beam at dusk and night, a sloop along the coast in fair weather (lit after dark), an abandoned rowboat half sunk in the sand, rocks, driftwood and dune grass. Animals: sandpipers running the waterline and probing the sand, a crab, a pod of dolphins leaping now and then, gulls (one on a post), a seal on the rocks in autumn and winter, geese heading south in autumn, a sea turtle on summer evenings. Seasons change the sea colour, the dune grass and its flowers; winter is grey and rough. Rain or snow turns the sky overcast and roughens the sea, and the room's own rain or snow still falls.
- **Sky Castle** (`sky.ts`, round window, 200 x 200 dots): floating islands with trees, a waterfall falling into a sea of cloud, a grand, otherworldly far castle (a citadel of pale pearl needles of uneven height rising out of mist, a thin halo behind the tallest, slit windows and one tall gate that light at dusk; kept to a few large shapes after two busier versions read as a boring crown and then as clutter to the owner), vines hanging into the top of the window (wisteria in spring). Animals: a sky spirit, a long see-through fish of light with lights running down its spine, that swims through the air between the islands, a phoenix that crosses the upper sky trailing plumes and embers, a moon heron that flies down to stand on the near ledge, moon moths that glow after dark, doves, a line of cranes, butterflies, and rarely a whale of the upper air far off. The spirit, phoenix and heron each come at random times, sides and heights, and the phoenix mostly stays away while the spirit is out so the two are rarely seen together. (A stag on the near ledge was tried first and dropped: the owner found it silly up there.) Winter brings snow, bare trees and a faint aurora at night. This room has no rain or snow of its own outside, so the scene paints it, with lightning now and then in rain.
- **Neon City** (`city.ts`, 200 x 151 dots): megatowers whose tops leave the window and fade into smog, sky-bridges, searchlights and air traffic, then a nearer skyline, then two banks of towers with a canyon between them so the view runs into the distance, with lit windows, neon corner strips, warning lights and flickering signs (made-up glyphs, no real words), street glow rising from below, an elevated train, and the rooftop across the street with a water tank and a tree that follows the seasons. Animals: a cat that patrols the parapet and sits a while, pigeons that leave when the cat is about, sparrows on the wires, crows by day and bats at night. Lights are pale by day and full after dark; rain leaves neon on the wet ledge, snow caps the roofs.

In Sky Castle and Neon City the card is solid, so it hides the distant castle and skyline that are built into those room models. Paint time is 1.5 to 2.8 ms per frame for the three new scenes.

## Not done yet

- Only checked in headless Chromium with software rendering. Not yet watched on a real GPU or a phone.
- The three new scenes are a first pass: checked as still frames and one screenshot each in the room, not yet as clips.
- Holidays add nothing to the view; the room's holiday props still show indoors.
- Phase changes switch instantly (no crossfade).
- The earlier scenery code is still in the app for `?window=painted`. It can be removed once the owner is sure it is no longer wanted.

## Speed (December 22, when it became the default)

Measured against the app before the dot windows were added:

- **Download**: the room's main code file grew by about 2 kB compressed. Each room then fetches only its own scene (about 6 to 10 kB compressed, plus a 4 kB shared animal renderer). No pictures or models are added; the scenes are drawn in code.
- **Painting cost**: on a desktop-class CPU a tick takes 0.5 to 3.2 ms and the first picture after a change of season, time of day or weather takes 50 to 175 ms. With the CPU slowed four times, to stand in for a mid-range phone, a tick took 3 to 14 ms (worst 26 ms) and a first picture 200 to 450 ms. Twelve ticks a second at that cost on the main thread would have made the room stutter.
- **Fix**: the painting now runs in a web worker (`dotWindow/worker.ts`). The page hands it four layer buffers and a moment to paint, and gets them back filled; it never asks for a new picture until the last one is back, so a slow device shows fewer scene ticks instead of dropping room frames. The main thread only copies 1.2 MB into four textures per tick.
- **Not measured**: real frame rates. The cloud browser renders in software at about one frame a second with either view, so a real GPU and a phone still need a look.

## Verification (December 17)

`npx tsc -b`, `npm run build` and `npm run check:acceptance` pass; Prettier and oxlint clean on the new files. Paint time measured at 1.8 to 2.1 ms per frame. Headless Chromium (SwiftShader): every season by day, dusk and night as plain pictures; the window view and the establishing view in the room; in-room clips filmed frame by frame. Shots and clips are in the project's shared folder under `keepsake/woodland-dot-window/`.
