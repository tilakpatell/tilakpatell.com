# The street kit is skinned or removed (kit/street)

`public/kit/street/*` (sign, street, streetlight, traffic light: 32 px palettes) is loaded by nothing in `src/`. Remove it, or skin it with `node scripts/model-skins.mjs` when a world takes it up; either way its rows come off `scripts/skin-audit.known.json`.
