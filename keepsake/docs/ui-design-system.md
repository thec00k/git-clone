# Keepsake interface system

Figma: https://www.figma.com/design/5RwG3LC2YWU3QOcJ8DTUe9

The shared UI uses room-colored panels, paper selected actions, accent focus rings,
8px control corners, and 44px minimum button targets. Inter handles control labels;
room headings retain a quieter editorial character. Woodland uses medium Fraunces,
Beachfront regular Fraunces, Cyberpunk Inter, and the mountain/lighthouse themes
use different Georgia weights. These styles do not change authored scrapbook text.

Room menu (no tabs): the four rooms across the top, one click to move in, then
Places and Collections side by side. Settings: Room / Sound / More, in a see-through
panel docked at the left edge (the lower half of the screen on an upright phone), with
the room still live beside it so a change can be watched. Room holds the rooms, time,
season, weather and the light switches; More folds Privacy, Storage and Help. Existing
features and data remain.

Implementation: `src/ui-theme.css`, `components/UiSwitch.tsx`. Fonts have system
fallbacks when offline. Future room palettes already have CSS tokens and Figma swatches.

Figma ledger:
- Tokens: VariableCollectionId:5:2 (primitive aliases, three colors per room)
- Buttons page: 6:2; component set: 6:11; default/selected/disabled/focus states
- Room foundations and switch specimens page: 7:2; board: 7:3
- Text styles: Keepsake/Body, Keepsake/Label, Keepsake/Heading

Validation: production build and acceptance suite; `scripts/check-ui-theme.mjs`
exercises three rooms: one-click room changes, the side panel's place and sections,
keyboard switches, Escape, and mobile overflow. Browser screenshots are local under art/demo-work/ui-*.
