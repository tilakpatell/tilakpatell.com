# Mario 64 keeps its own drawn look, with full PBR maps

## Context

The owner’s “Art style” rule (2026-12-14) left Mario 64, Minecraft and Dot Matrix undecided. The model audit of 15 December found six of Mario 64’s models with no map at all (the coin, King Bob-omb, the 1-Up, the star, Toad, the tree), and the owner’s order that every model arrive with its full textures. The orchestrator, for the owner, ruled on Mario 64.

## Decision

Mario 64 keeps its own drawn look (its shapes and its bright, flat-reading colours, as each model came) and is drawn with full physically based maps: colour, normal, and occlusion, roughness and metalness, under the world’s real light. Its models’ colours are kept as the factors through a scan’s detail map (`scripts/model-skins.mjs`).

## Consequences

The six files carry maps (26 to 283 KB each, 512 px, the tree 256, the world’s models still under their 2.5 MB); the world’s own code that sets a colour or a value (`hd.js`’s coin and star, `paintByHeight` on the tree) still sets it, now through the maps. Minecraft and Dot Matrix stay undecided.

## Revisit when

The owner wants Mario 64 drawn another way, or a model of it is replaced.
