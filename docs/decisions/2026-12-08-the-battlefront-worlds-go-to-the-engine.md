# The Battlefront worlds go to the engine, the rest stay hand-made, and the galaxy streams

**Date:** 2026-12-08 · **Status:** accepted · **Where:** `src/components/galaxy/gameLevels.js` (`landKind`, `surfaceTo`, `groundOpen`), `src/components/galaxy/surface/sites/index.js` (`canLand`), `src/pages/Galaxy.jsx`, `src/pages/GalaxySurface.jsx`, `src/components/worlds/packs.js`, `src/runtime/install.js` · **Follows:** [Battlefront is bf2-web’s engine](2026-10-29-battlefront-is-bf2-webs-engine.md); replaces [the way down asks](2026-11-30-the-way-down-asks.md) · **Design:** [the design](../superpowers/specs/2026-12-08-map-worlds-go-to-the-engine-design.md)

## Context

The owner asked, 2026-12-08, why the galaxy’s install was so much bigger than every other world’s, and whether the install was worth having. It was 11,273 MB in 79,699 files (the live `/packs/index.json`); the next largest was 187 MB. 7,373 MB of it was the 2017 game’s levels, which the site drew itself under ten worlds, at every texture size and every detail level.

Then the owner set the direction: “free roam on generated planets”, meaning the hand-made worlds, and “planets that have battlefront 2017 worlds use that map and/or game engine but for right now just the game engin”. Offered three ways for the ten worlds built on a level (rebuild each by hand, no landing until the engine plays it, or keep each map until then), the owner said: “Just maek ti go to the engine site and only play hoth for now”.

Until now Hoth asked between Battlefront II and the open world on the way down ([the way down asks](2026-11-30-the-way-down-asks.md)); the other nine worlds were the site’s own drawing of the game’s levels.

## Decision

- **Three kinds of world, one helper.** `gameLevels.js`’s `landKind` says: `engine` for a world `play.json` lists (Hoth), `closed` for a world built on a level the engine doesn’t play yet (Tatooine, Endor, Kashyyyk, Naboo, Kamino, Geonosis, Scarif, Bespin, Kessel), `world` for the 34 hand-made ones.
- **An engine world is the engine’s, with no choice.** Every way down is `/battlefront/<id>`; its open world goes.
- **A closed world has no landing.** `canLand` is false on it; its orbit, wars, set pieces and Starfighter Assault stay; a typed link to its ground goes to its orbit, and no link on the site points there (`groundOpen`).
- **Kept, not deleted.** The ten sites, the level renderer and the levels in the bucket stay, unreached, for when a map comes back.
- **The galaxy streams.** It leaves the install list; an install of it already on a device is cleared.

## Consequences

- When a `bf2-web` build lists another planet, that world is the engine’s with no change here; a hand-made world with a matching level (Yavin 4’s) goes to the engine too.
- A browser that can’t run the engine (no WebGPU with BC textures: Safari, so most iPads) gets the engine page’s reason on Hoth, where it had the open world.
- Hoth’s open world goes, with its jobs and finds there. Nine worlds can’t be landed on for now; what a visitor did on them stays saved and is there when they open.
- The galaxy’s visit streams one world at a time, as it always did; nothing offers to fetch 11 GB.

## Revisit when

- The engine plays another planet: nothing to do here but check it.
- A map comes back to the site, drawn by the site or by the engine’s free roam: `landKind` gains it, or the level renderer is deleted for good.
- Safari or the iPad gain BC textures in WebGPU, or the engine a path without them.
