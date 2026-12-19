# The flight menu’s ship portraits

The Ship tab’s picture of each crew’s ship (`src/components/universe/menu/ShipTab.jsx`), up to 480 px wide, saved as transparent 4-channel RGBA WebP so every ship floats directly over the Cover Menu scrim without any opaque box or blend-mode hack.

- `falcon.webp`, `xwing.webp`: rendered on a transparent alpha canvas straight from the revamped flagship and hero models (`public/models/universe/arrivals/falcon.glb`, `public/models/galaxy/hero/xwing.glb`, credited in `src/data/modelCredits.json`), framed at three-quarters and trimmed tight to alpha.
- `destroyer.webp`: the revamped studio-miniature Star Destroyer hull (`public/models/imperial/star-destroyer.glb`, `DESTROYER_HULL` in `src/components/universe/shipModelsCore.js`, credited as `imperial/star-destroyer` in `public/games/credits.json`; re-render when that hull changes), rendered on a transparent alpha canvas from over its port bow and trimmed tight to alpha.
- `cruiser.webp`, `rv.webp`: transparent 4-channel RGBA WebP cutouts of the space cruiser and RV (`public/models/universe/rv-wings.glb`) for the Ship tab showcase.

Updated 2026-12-18 to genuine transparent RGBA portraits from the revamped hulls; keep each portrait compact (under 32 KB) and free of opaque black backgrounds.
