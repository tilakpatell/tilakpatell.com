# The Battlefront worlds go to the engine, and the galaxy streams. The design

**Date:** 2026-12-08 · **Area:** the galaxy ([its hand-off](../HANDOFF-galaxy.md)) · **Follows:** [Battlefront is bf2-web’s engine](../../decisions/2026-10-29-battlefront-is-bf2-webs-engine.md); replaces [the way down asks](../../decisions/2026-11-30-the-way-down-asks.md)

## What was asked

The owner, 2026-12-08, in order:

- “Why is the star wars world/galaxy install so high vs the other worlds? Also is it worth to even have the installed/abel to install section?”
- “Yeah so isnt it better to just stream all of these? Also we want to make it so when playing the star wars galaxy we have the free roam on generated planets. then planets that have battlefront 2017 worlds use that map and/or game engine but for right now just the game engin”
- On what “generated” means: “A by generated planet thats what i mean the ones made by hand unless there is a matching battlefront map taht we will eventually add”
- On the worlds built on a map, offered a hand-made rebuild, no landing until the engine plays them, or the map kept until then: “Just maek ti go to the engine site and only play hoth for now”
- On this design, presented in chat: “Yes”

## What is there today

Measured on the live site, 2026-12-08 (`https://tilakpatell.com/packs/index.json` and `/packs/galaxy.json`, which `scripts/packs.mjs` writes at each build):

- **The galaxy’s install is 11,273 MB in 79,699 files.** The next largest is the planet flight’s, 187 MB; the other eighteen worlds’ together are 1,024 MB.
- **7,373 MB of it is the 2017 game’s levels** (`/models/galaxy/bf2017/levels/`, 76,509 files: Endor 1,141 MB, Hoth 1,039, Tatooine 825, Bespin 725, the rest 230 to 423 each), 2,423 MB its cast (1,263 MB of that the ultra copies) and 1,123 MB the surface’s vehicles (651 MB ultra). Textures stand at up to five sizes, 128 to 2048 px, about 5.9 GB across them, of which a device draws one. The pack’s globs (`src/components/galaxy/pack.js`) take every level at every size; a visit streams one level at one tier.
- **Eleven worlds are built on a level.** Their site names one (`level:` in `src/components/galaxy/surface/sites/`): Hoth (`ice.js`), Tatooine (`desert.js`), Endor with the Death Star II’s district and Kashyyyk (`forest.js`, `deathstar2.js`), Bespin (`bespin.js`), Naboo, Kamino and Geonosis (`core.js`), Kessel (`drop.js`) and Scarif (`edge.js`). The level is their ground (`layers: [{ type: 'image', pack: … }]`), their buildings and their districts (`hoth/base`, `tatooine/jabba-inside`, `kamino/venator` and others), and the endless free roam is off on them (`src/components/galaxy/surface/roam.js`’s `roamOn`).
- **Hoth is the engine’s.** `src/data/bf2web/play.json` lists `Hoth_01`; `src/lib/bf2web/levels.js` makes that `ENGINE_WORLDS`, and `src/components/galaxy/gameLevels.js` sends Hoth to `/battlefront/hoth`. Landing there asks between Battlefront II and the open world (`src/components/galaxy/LandChoice.jsx`, `landChoice.js`).
- **Every other world is hand-made**, with the endless free roam round it.

## The design

### 1. Three kinds of world

`src/components/galaxy/gameLevels.js` says which kind a world is, from the two records it already reads (`ENGINE_WORLDS`, and the site’s `level`), as `landKind(id)`:

- **`engine`**: a world the engine plays, Hoth today. Every way down goes to the engine’s page, `/battlefront/<id>?from=/galaxy/<id>`: the panel’s Land, the flight’s E, a crash into it, the briefing page’s link and a typed `/galaxy/<id>/surface`, which is replaced by that address (`surfaceTo(id)`, below). There is no choice and no open world: `LandChoice.jsx`, `landChoice.js`, `landChoice.css`, their test and the panel’s district buttons on such a world go.
- **`closed`**: a world built on a level that the engine does not play: Tatooine, Endor, Bespin, Naboo, Kamino, Geonosis, Kashyyyk, Kessel and Scarif. Nothing lands on it. The panel has no Land on it but a line, “Coming with Battlefront II”; a crash into it plays and the scene puts the ship back off it, as for any world with no surface; a typed `/galaxy/<id>/surface` goes to `/galaxy/<id>`. Its orbit, its system, its wars, its set pieces and its Starfighter Assault are as they were.
- **`world`**: every other world, as it is today: hand-made, landed on, roamed.

`canLand(id)` (`src/components/galaxy/surface/sites/index.js`) is false for a `closed` world, so every reader that asks it (the galaxy page, the briefing page) needs no change of its own for that. `surfaceTo(id)` (`gameLevels.js`, pure) says where a typed `/galaxy/<id>/surface` goes instead of the surface: the engine’s address for an `engine` world, `/galaxy/<id>` for a `closed` one, null for a `world`; `src/pages/GalaxySurface.jsx` follows it with a replacing `<Navigate>`, before anything of the surface is fetched.

### 2. A new engine planet needs no change here

When a `bf2-web` build lists another planet’s level, the adopt step writes it into `play.json`, `ENGINE_WORLDS` has it, and that world is `engine` from that build on: a `closed` world opens, and a hand-made one with a matching level (Yavin 4’s, should the engine play it) goes to the engine in its place, as asked. A unit test holds this with a `play.json` of two levels.

### 3. Links to a closed world’s ground

Nothing on the site points at a `closed` world’s ground:

- the war card’s ground battle (`gameLevels.js`’s `groundBattle`) is null on it;
- a system’s mission links whose `to` is its surface (`src/components/galaxy/systems.js`: the main missions of Geonosis and Scarif, and the `game.also` rows: Tatooine’s canyon run, Endor’s chase and assault, the assaults on Bespin and Kashyyyk) are not drawn, by the readers asking one helper, `groundOpen(to)`, which is false for the surface of any world that is not a `world`; the rows stay, for when the engine or the owner brings them back;
- the to-do list’s two rows on Tatooine’s ground (`src/data/todo.js`): “Walk the sands of Tatooine” stands on Yavin 4 instead, so the list keeps a world to stand on, and “Don’t let Greedo shoot first” goes; the look check’s route for the surfaces’ folder (`src/components/worlds/looks.js`) moves from Endor to Yavin 4;
- the nightly Worlds run’s default list (`.github/workflows/worlds.yml`) keeps the eight worlds still landed on. The pull request’s three (Dagobah, Coruscant, Mustafar in `.github/workflows/ci.yml`) are unchanged.

### 4. Kept, not deleted

The eleven sites, their quests and places, the level renderer (`src/components/galaxy/surface/level/`, `src/lib/level/`) and the levels in the bucket stay as they are, unreached, so a map can come back as the owner says it will. Removing them is a change of its own, after this one.

### 5. The galaxy streams

The galaxy leaves the install list: its row goes from `src/components/worlds/packs.js` with its `pack.js`, and `packs.test.js` names it as the one heavy world that is streamed and not installed. The galaxy’s card on its way in is then the one a world without a pack has (`WorldGate.jsx`). An install already on a device would otherwise sit in the browser unseen (the `/worlds` list shows a desktop only the packs the build offers), so `src/runtime/install.js`’s `list` deletes a cache whose world the build’s index no longer has, when it has the index in hand; with no index (offline, or a phone’s `localOnly`) it deletes nothing. Every other world’s install is unchanged: whether to keep the install at all is a question of its own.

## What it costs

- A browser that cannot run the engine (no WebGPU with BC textures: Safari, and so most iPads; `src/lib/bf2web/engineSupport.js`) gets the engine page’s reason on Hoth where it had the open world.
- Hoth’s open world goes, with its jobs, its finds and the site’s missions there (which were already withheld on it).
- Nine worlds can’t be landed on until the engine plays them. What a visitor did there (quests, jobs, finds) stays saved in the browser and is there again when they open.

## Tests and checks

- `src/components/galaxy/gameLevels.test.js`: `landKind` of Hoth, Tatooine and Yavin 4 is `engine`, `closed` and `world`; with a `play.json` listing `Hoth_01` and `Endor_01` (`worldsOf`), Endor is `engine`; `wayDown('hoth')` is the engine’s address with its way back; `surfaceTo` of Hoth, Tatooine and Yavin 4 is that address, `/galaxy/tatooine` and null; `groundBattle` of a closed world is null; `groundOpen` of a closed world’s surface is false.
- `src/components/galaxy/surface/sites/sites.test.js`: `canLand` is false for the nine `closed` worlds and true for Hoth and every other site.
- `src/runtime/install.test.js`: `list` with an index deletes a cache whose world the index lacks and keeps the rest; without one it deletes nothing.
- In the browser, a check of its own, `scripts/galaxy-land-check.mjs` (software GL, as the galaxy’s checks run): `/galaxy/tatooine/surface` lands on `/galaxy/tatooine` and `/galaxy/hoth/surface` on `/battlefront/hoth`; Land on Hoth’s panel goes to `/battlefront/hoth`; the panel on Endor has no Land and says why. Not checked on a real GPU in the engine: the engine’s page is the orchestrator’s.
- `src/components/worlds/packs.test.js`, the build’s `dist/packs/index.json` without `/galaxy`, and the session’s gates: `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`, `node scripts/docs-check.mjs`.
- Touch on a supported tablet: the panel’s Land on Hoth and its line on Endor, with `TABLET=1` as `scripts/jobs-check.mjs` measures a tablet.

## Docs

- A decision, `docs/decisions/2026-12-08-the-battlefront-worlds-go-to-the-engine.md`, replacing [the way down asks](../../decisions/2026-11-30-the-way-down-asks.md), with its row.
- The galaxy’s hand-off (its opening line, what is left), `docs/architecture/galaxy.md`’s entries for the surface and the mode menu, and `docs/architecture/runtime.md`’s line on installs.

## Not in scope

- Deleting the level renderer, the eleven sites or the levels in the bucket (section 4).
- The install for the other worlds, and the `/worlds` page’s installs section.
- Starfighter Assault (space, on the game’s space levels `sb_*`, entered in orbit), the planet flight at `/fly`, the Death Star’s inside at `/deathstar/inside`.
- The engine, its builds and its page: `bf2-web`’s and the orchestrator’s, asked on 2026-12-08 which planets come next and whether the way in changes.
- The developer scripts that visit a closed world by default (`scripts/hoth-check.mjs`, `assault-check.mjs`, `bf2017-fx-shots.mjs`, `scripts/desktop/bf2017-stream.mjs` and others): they reach orbit or the engine now, and are left for the change that removes the levels.
