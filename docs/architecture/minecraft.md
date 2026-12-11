# Architecture: Minecraft’s world

The game and the tribute, split from [the worlds](worlds.md); [the index](../architecture.md) names every part.

## Minecraft’s world


**The game itself, behind a password** (`src/components/eagler/`). `Eaglercraft.jsx` opens Eaglercraft’s offline clients sealed with the site’s password: `scripts/eagler-pack.mjs` patches each client (`clients.js`), gzips and seals it (`crypt.js`) into `public/eagler/`, and the game runs in the player at `public/eagler-player/index.html`, published to its own origin by `scripts/eagler-player-publish.mjs`, so its code and worlds are walled off from this site. The gate and tribute title accept controller navigation; `scripts/minecraft-pad-check.mjs` checks their path into the tribute. `scripts/eagler-check.mjs` unlocks and plays it headless.

**The tribute** (`src/components/minecraft/`; [the design](../superpowers/specs/2026-10-07-minecraft-world-design.md)) is a world module whose rules never touch three.js, so they run in vitest and in a worker alike. `rules/blocks.js`, `chunk.js`, `worldgen.js`, `mesher.js`, `physics.js`, `game.js` and `world.js` are the world and the sim; `build.js`, `fluids.js`, `light.js` and `save.js` the survival rules. `worker.js` makes and meshes each chunk (`mesher.js` keeps one padded grid and its three passes' buffers from section to section, and hands out copies: a section is meshed without a pause, never two at once); `scene/` draws a mesh per chunk column in one block material; `scripts/mc-atlas.mjs` builds the atlas from the game’s own textures (used with Mojang’s permission). `Minecraft.jsx` is the HUD; `scripts/mc-check.mjs` plays it headless.
