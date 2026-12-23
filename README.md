# plan3d — a 2D floor plan turned into a 3D walkaround

A raster apartment plan goes in, a three.js scene comes out: walls extruded to 2.8 m, room floors, and every room a named object you can select. One page, one JSON, no hand modelling.

The plan used here is a published Egyptian brochure plan: Gardinn / Solana East by ORA, New Cairo, unit 01/04, 3BR+M, 128 m².

## What it is

- `index.html` and `viewer.js`: the page and the viewer. three.js is vendored, so the page needs no network.
- `plan.json`: the scene description, produced once from the plan image. Ten rooms, and the six that could be identified carry their real names in English and Arabic; the rest are still Room 1 to Room 4, and the JSON says which is which.
- Two camera presets: `?view=iso` and `?view=top`. `?sel=<room name>` highlights a room on load.

Live page: https://mohamed-oda245.github.io/plan3d/?view=iso

## What is not here

- The detector and the source plan image are not in this repo, so the JSON cannot be regenerated from this repo alone.
- No tests. The page is static and the JSON is committed as produced.
- Not a survey: room sizes come from the brochure plan, not from measuring the unit.
- The plan belongs to the developer. This is a demo of the conversion, not a listing for the apartment.
