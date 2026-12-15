# Every engine onto one system

2026-12-15. The owner: “The exhaust and flames of the ships, made ultra photorealistic, like GTA 6 and Cyberpunk, not cartoony.” What each kind of engine does is one table ([the engines](../../../architecture/engines.md), `src/lib/flight/engineKinds.js`), and every ship is listed and measured ([the table of every ship](../../evidence/engines/2026-12-15-every-ship.md)). Nothing draws from the table yet. Left, in the order the owner asked for:

1. **The shared nozzle glow and lights, the Star Destroyer and every capital ship first.** The glow as an emissive shader on the nozzle’s own inner faces (the model’s engine layer where its file has one: the Star Destroyer’s `Engine core` and `Engine liner`; else the faces picked off the geometry at the stern), HDR, falling from throat to rim, with a heat tint; one shaped light a nozzle. It replaces `engines.js`’s flat disc, `lib/three/imperial.js`’s shells, the name match `/glow|light|engine/i` (`glbFleet.js`, `galaxy/models.js`, which lights a hatch on the light cruiser) and `shipModelsCore.js`’s “any emissive map is an engine”.
2. **Fighters and the ships you fly.**
3. **Plumes, heat shimmer and ground effects** for the kinds that have them (`rocket`, `plasma`; shimmer and the ground for all in air).
4. **Rick’s cruiser in its style**, on real light: its two glow sprites and one point light go.
5. **The sun’s grey ring** ([its own line](the-suns-grey-ring.md)).

The tests each step is held to are in the brief the measurements were made for: every ship on the one system (no sprite, cone, glow card or round point light left); a light a nozzle, inside its bounds, following thrust; no plume or trail on a kind that has none; each bell falling from centre to rim with nothing clipped past its lip and its bloom under one bell’s width; the hull beside each nozzle lit by it against the same hull 50 m off; under 2% of hull pixels clipped in the sun; the frame within budget in a fleet battle at boost. `node scripts/engine-shots.mjs <out> new` measures all but the last.
