# Architecture notes

Where things live and how the bigger pieces fit: a map of the code, not a copy of it. Each entry says which module owns what, what is tested, which storage keys and dev hooks exist, and where the design is written down. The map is in eleven parts under [`architecture/`](architecture/), each a file read whole in one go; this page is their index. The [README](../README.md) has the overview, [`docs/README.md`](README.md) maps the rest of the docs, and the rules of the architecture are in [`health/RULES.md`](health/RULES.md).

## The parts

| the part | what it maps | its open work |
| --- | --- | --- |
| [The shell and the front door](architecture/shell.md) | the frame every page sits in and the classic portfolio: `src/pages/`, `src/stages/`, `src/styles/`, `src/theme/`, `src/data/`, `src/fun/`, the feed, the guide, the tour, the settings, the terminal; then the launch, the cockpit, hyperspace and the jumps | [the universe’s hand-off](superpowers/HANDOFF-universe.md) |
| [The universe map](architecture/universe.md) | `src/components/universe/` (the map’s scene, its planets and stations, the sides, the wars, the landings, what lights it), `src/lib/crew/` | [the universe’s hand-off](superpowers/HANDOFF-universe.md) |
| [The universe’s panes](architecture/universe-panes.md) | what is on the glass over the map: the hangar (`src/components/hangar/`), the wardrobe (`src/components/rickmorty/wardrobe/`), the wallet and the market (`economy.js`, `market/`), the menus (`menu/`), the shipyard (`shipyard/`), the loading chart and the HUD’s skins | [the universe’s hand-off](superpowers/HANDOFF-universe.md) |
| [The ship in flight](architecture/universe-flight.md) | the ship as it is flown on the map and in the galaxy: its chase camera and seat (`src/lib/flight/`), engines, drift and dust, hit shapes and ship contact (`src/lib/combat/contact.js`), the ship powers, the portal gun and jump doors, the jump to hyperspace and the arrival, the way into a planet (`entry.js`, `reentry.js`), the nav map and its chart (`NavMap.jsx`, `chart/`) | [the universe’s hand-off](superpowers/HANDOFF-universe.md) |
| [The space round the ship](architecture/universe-space.md) | the space the ship flies through on the universe map, made from seeds: the Expanse (`src/components/expanse/gen/`, the bodies built near the ship), the places round it (`places/`), the sky (`sky/`), the scanner (`explore/`), the cargo (`cargo/`), the planet powers and their physics (`cataclysm/`), the black holes and the rift | [the universe’s hand-off](superpowers/HANDOFF-universe.md), [the planet powers’](superpowers/HANDOFF-planet-powers.md), [the black holes’](superpowers/HANDOFF-black-holes.md) |
| [The galaxy and Battlefront](architecture/galaxy.md) | `src/components/galaxy/` and its surfaces, aboard the Death Stars, the cast table (`src/lib/cast/`), a level pack (`src/lib/level/`), a surface’s budgets; then Battlefront, kept as it was written | [the galaxy’s](superpowers/HANDOFF-galaxy.md), [Battlefront’s](superpowers/HANDOFF-battlefront.md) |
| [The worlds](architecture/worlds.md) | a fandom’s world each (`src/components/<world>/`): Middle-earth, Avengers HQ, Hogwarts, Scranton, the Caribbean, the 64 world, Earth, the music room, the games, Invincible’s page; Cybertron and Albuquerque at more length | [the worlds’](superpowers/HANDOFF-worlds.md), [Invincible’s page](superpowers/HANDOFF-invincible-world.md), [the Road](superpowers/HANDOFF-the-road.md) |
| [Cybertron](architecture/cybertron.md) | the mission game, its cast and Roll Out | [the worlds’](superpowers/HANDOFF-worlds.md) |
| [Minecraft’s world](architecture/minecraft.md) | the Minecraft tribute and the separate Eaglercraft player | [the worlds’](superpowers/HANDOFF-worlds.md) |
| [Rick and Morty](architecture/rickmorty.md) | `src/components/rickmorty/` and `src/components/curve/`: the Central Finite Curve as a universe of its own, Dimension C-137 and the multiverse through its portal, the Citadel and Mortytown, the sector’s planets on the galaxy’s engine, the adventure through them all | [the worlds’](superpowers/HANDOFF-worlds.md) |
| [The entry cutscenes](architecture/cutscenes.md) | the film a visit to a world opens with and your own ship drawn over it, played in a Web Worker: the thread (`src/components/cutscene/thread/`) and its pieces (`src/runtime/cutscene/`: the messages, the film, the stage, the loop) | [the universe’s hand-off](superpowers/HANDOFF-universe.md) |
| [The world runtime, graphics and devices](architecture/runtime.md) | `src/runtime/`, the planet flight, multiplayer, the renderers on WebGL and WebGPU, the device tiers and quality levels | [the runtime’s](superpowers/HANDOFF-runtime.md), [the engine floor](superpowers/HANDOFF-engine-floor.md) |
| [What every part shares](architecture/shared.md) | the libraries under `src/lib/` more than one area reads (the AI, the animation layer, things in hand, voice, the stream, WebAssembly, the faces), the models and whose they are, the durable world, the hosting, the tests | none of its own |

## Finding a part

- **By its path.** Every entry opens with its path, backticked, so a search finds it: `grep -rn 'src/components/universe/landings/' docs/architecture/`. A file with no entry of its own is found by its folder’s, one folder up at a time.
- **By its group.** In a part, the list under “Where things live” is grouped by area (its `###` headings), and each group is in the order of its paths, Battlefront’s excepted. The `##` sections after the list are the bigger pieces, at length.
- **What is open, and what landed.** Each part names its hand-off: what is open in the area, its checks, the owner’s rules (`superpowers/HANDOFF-<area>.md`). What has landed is in the area’s record, `superpowers/landed/<area>.md`, searched rather than read whole.

## Writing an entry

[`DOCUMENTING.md`](DOCUMENTING.md#an-architecture-entry) gives the shape. An entry goes in the part and the group its path belongs to, at the place its path sorts to. Every part stays within one read ([the size](DOCUMENTING.md#a-page-fits-one-read)); a part that grows past it is split along its groups, and the new file gets its row above.
