# The way down asks: Battlefront II or the open world, side by side

**Date:** 2026-11-30 · **Status:** accepted · **Where:** `src/components/galaxy/{gameLevels,landChoice}.js`, `LandChoice.jsx`, `landChoice.css`, `src/pages/Galaxy.jsx`, `src/lib/bf2web/engineSupport.js` · **Follows:** [Battlefront is bf2-web’s engine](2026-10-29-battlefront-is-bf2-webs-engine.md) (its “Hoth opens the engine first” is replaced; the rest stands)

## Context

Since 2026-10-29 flying into Hoth or landing on it opened `bf2-web`’s engine at once, and the galaxy’s own Hoth was a ghost button on the panel, “Free roam on Hoth”. The owner, 2026-11-30: on every world with Battlefront, give a choice on the way in, side by side, Battlefront II or the open world; the open world was scrapped and is to come back. And, the same day: a visitor who picks the open world must not wait on anything of Battlefront’s.

## Decision

- **A world the engine plays has two ways down, and the galaxy asks which.** Landing on it (the panel’s Land, the flight’s E) or flying into it opens `LandChoice.jsx` over the galaxy: two tiles of one size, **Battlefront II** (the engine’s menu, `/battlefront/<world>`) and **Open world** (the galaxy’s own surface in free roam, `/galaxy/<world>/surface?mode=free`), ← → between them, Enter to go, Esc to stay in orbit. The rules are `landChoice.js`’s, pure and tested; the addresses `gameLevels.js`’s `waysDown`.
- **Every such world, from the build.** The worlds are still `ENGINE_WORLDS` (`play.json`’s levels): when `bf2-web` lists another planet, it is asked about as Hoth is, with no change here.
- **Neither side is fetched until it is meant.** Near such a world the page fetches nothing ahead (it used to fetch Battlefront’s page). A tile the keys move to, or a pointer rests on for 140 ms, fetches that side’s code and nothing of the other’s; a pick does the same. The open world then lands as any world’s surface does (made and sent to the graphics chip behind the loading screen, then the dive), and the engine’s page, its build, its shaders and its service worker are never asked for. Battlefront goes by its route, with nothing of the surface made.
- **No adapter is requested to draw the menu.** Whether the browser can run the engine at all is asked of the browser alone (`engineSupport`’s `beforeAdapter`: WebGPU present, WebAssembly, memory, cores, not a phone). Where it can’t, the Battlefront tile says why and the keys start on the open world; the full check, with the adapter’s limits, stays the Battlefront page’s.
- **A district is the open world’s** (“Free roam at Echo Base”), and lands there without asking.

## Consequences

- The panel has one Land button on Hoth, as on any world, and a line saying what Land asks between; “Play Battlefront on Hoth” and “Free roam on Hoth” are gone from it.
- A crash into such a world no longer goes straight through: the crash plays, the menu opens, and staying in orbit leaves the ship where the scene puts it back, off the planet.
- The briefing page’s own links (“Fight it now”, “Free roam on Hoth”) and the surface’s mode menu (“Play Battlefront” in the lead tile) are as they were: each already names its way.
- Still withheld on a world the engine plays: the site’s own missions there (`surface/missions/index.js`’s `missionOf`, `freeRoamOnly`). The open world is the galaxy’s Hoth in free roam, with its jobs and the things to find; its battle is the engine’s.

## Revisit when

- The owner wants the site’s own Hoth missions (the first transport, Heroes vs Villains, Blast) back in the open world: `freeRoamOnly` and the tests that hold it go together.
- The choice should be remembered: a “don’t ask” as the mode menu has (`MODE_ASK_KEY`), with the panel’s line as the way to change it.
