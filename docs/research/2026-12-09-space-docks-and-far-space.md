# Space docks, the stations round them, and far space

2026-12-09, for [the design](../superpowers/specs/2026-12-09-docks-stations-and-far-space-design.md). Four questions: what Rick and Morty’s space and Star Wars’ space hold that a trading dock could be built on; how shipped space games make docking, walkable interiors and trading work; how a browser game stays sharp and smooth tens of millions of units from its origin; and what the site already has of each. Gathered from the web (sources at the foot) and the repository on the day. Where a fact is from play knowledge rather than a source, it says so.

## 1. Rick and Morty’s space

Scope: seasons 1 to 9, *The Anime* (2024), the games. The show’s art director gives each world one look: its props share its texture and palette, its buildings mix two or three styles with Earthly plants grafted onto alien forms, and its sci-fi spaces are curving organic shapes, domes, bridges and glowing lights after 1970s sci-fi. Portal green (lime on dark) is the signature; the Citadel sits in an orange-brown nebula; the Federation is dull green and grey with dark red. Signs are puns on Earth brands (“Bed, Bath & Gears”, Gazorpazorpazon, Morty Mart).

**Hubs a dock could be** (episode; **new** means the site has none of it yet):

| place | look, who, what is done there | in the site |
| --- | --- | --- |
| Citadel of Ricks (S1E10, S3E7) | Glass domes in a nebula, metal and trees, the Dimensional Drive; Ricks above, Mortys below | the Citadel and Mortytown are walkable (`src/components/rickmorty/citadel/`) |
| The rebuilt Citadel’s scrap field (S6E1, S8E3) | Ruins stripped by alien scavengers, clone Ricks rebuilding | new: a salvage dock |
| Blips and Chitz (S2E2) | An arcade in space, a window to the stars in its ceiling, aliens of every kind | a cabinet and a dial place |
| Furp Rock Plaza (S2E2) | An unregistered asteroid hub of the dimensions, reached by ship; the Jerryboree | the Jerryboree; the plaza as a hub is new |
| Pawn Shop Planet (S1E7, S8E9) | A tiny planet that is one parking lot, one pawn shop, two lamp posts; haggling | new: the best small dock |
| Blackjack 9 (S8E5) | A casino planet of neon and card-suit signs | new |
| The Plociff sleeper ship (S8E5) | A cryo ark of poor Makeys and sleeping Takeys, a vault of hypercoal | new |
| Federation prison and outposts (S2E10, S3E1) | Grey and dark red saucers in rings; Gromflomite guards | the prison and a Gromflomite base |
| Gear World (S2E2) | A mechanical planet; Cogspot, “Bed, Bath & Gears”, MysticGears booths | the place; its shops are new |
| Bird World (S2E5) | Wooden houses in trees; worm ranches, robotic message eggs, the Bird Flappers club | the place; the club is new |
| Gazorpazorp (S1E7) | Red primitive males above, the women’s underground utopia below; a café and a club | the place; its shops are new |
| Story Train (S4E6) | A golden engine, red and black cars on a track of lightning | a carriage |

**Species at a dock** (25 picked for being iconic and distinct; most are already models in `public/games/meshy/` and `public/models/c137/rm/`): Gromflomites (customs, guards; broke after the crash), Krombopulos Michael (an assassin with business cards), Gazorpians, Bird People, Squanchies, Gear People (clear plastic torsos of churning gears), Meeseeks (blue; red knock-offs), Plutonians, Zigerions (con artists), Fart (a gas cloud), Cronenbergs, Mr. Poopybutthole, Scary Terry, Zeep, Tammy, Phoenixperson, Million Ants, Supernova, Hamurai, Ice-T, Noob-Noob, Unity’s hosts. **New figures**: Glootie (a purple Monogatron), Shleemypants (a floating red mouth, a Time Cop), Glorzo (face-huggers in clusters), Traflorkians (small green odd-jobbers all over the universe: ideal dock hands), Nippalians, Makeys and Takeys.

**Ships**: Rick’s cruiser (on the map), Citadel cruisers, the Morty-Carrier (white, three wings), Gear police cruisers, the Beta-Seven ships (black diamonds with green rings), the Plociff ark, Space Beth’s fighter, the Story Train.

**Goods and money**: the Blemflarck (the Federation’s credit, whose value Rick set from 1 to 0 in S3E1), Flurbos (S2E2), Schmeckles (S1E5; the adventure already waits on this choice), Smidgens (S1E7). Already traded on the map as the Curve’s specialties: portal fluid, plumbuses, Kalaxian crystals, Mega Seeds. New: time crystals (illegal), Isotope-322, Concentrated Dark Matter, fractal dust, bootleg portal fluid (it kills), fleeb juice, hypercoal, Gear Cream, Federation pills. The economy plots worth a nod: the credit collapse, the Citadel’s class system, a dead station turned salvage economy.

## 2. Star Wars’ space

Scope: Episodes I to VI and every show before VI, then only *The Mandalorian* and *Ahsoka* (the owner’s rule). The saga’s docks are a “used universe” (sets built from aeroplane scrap: patched plates, cables, grime, warm tungsten light, crates and fuel hoses) against the Empire’s clean symmetry (black gloss grid floors, ribbed grey walls, cold light, a glowing field to space; hexagons are on the TIE hatches, not the floors). Mon Calamari ports are organic curves in blue and teal; Cloud City is white curves in a peach sunset.

**Ports a dock could be** (first seen):

| place | look, who, what | in the site |
| --- | --- | --- |
| The Roost (*Mandalorian* S1E6) | Ran Malk’s salvage station, a ring hangar of stripped ships modelled on chop shops | new: **the template for a station you fly into** |
| Peli Motto’s Hangar 3-5 (*Mandalorian* S1E5) | A crater bay of workbench clutter, a hoist, pit droids at a card table; repairs by the day | new |
| Ring of Kafrene (*Rogue One*) | A failed mine bolted between asteroids: grimy alleys, neon, steam, patrols, informants | flown to, not entered |
| Daiyu (*Kenobi* Part II) | A rain-soaked vertical neon city of spice and sabacc | a map dot: **the template for a vice port** |
| Mos Eisley, Docking Bay 94 (ANH) | Sunken adobe bays open to the sky | built (`galaxy/surface/catalog/desert.js`) |
| Cloud City (ESB) | White saucer, round windows, Ugnaughts, Tibanna | built (`galaxy/surface/sites/bespin.js`) |
| Trask (*Mandalorian* S2E3) | A wet estuary port of Mon Cal and Quarren fishers, a Gozanti in harbour | flown to |
| Cid’s Parlor, Ord Mantell (*Bad Batch*) | A smoky bar and den run by a Trandoshan | flown to |
| Ferrix (*Andor*) | A brick and iron salvage town | new |
| Level 1313 (*The Clone Wars*) | Dark neon canyons of bounty hunters and gangs | a line |
| Fort Ypso Lodge, Vandor (*Solo*) | A snowbound saloon of sabacc and droid fights | new |
| Old Jho’s (*Rebels*) | An Ithorian’s pit stop on Lothal | new |

**Species**: 14 of 25 are already in the cast (`src/lib/cast/bodies.js`, `public/models/galaxy/crew/`): Rodian, Twi’lek, Mon Calamari, Sullustan, Gamorrean, Jawa, Ugnaught, Trandoshan, Weequay, Aqualish, Bith, Hutt, Wookiee, Neimoidian. **New**: Quarren, Duros, Ithorian, Kel Dor, Toydarian (the junk dealer), Devaronian, Nikto, Dug, Pyke, Gran. **Droids**: astromechs, protocol, GNK, treadwell and probe are built; new are the mouse droid, the pit droid, the ASP labour droid (the loader seen on screen), KX, IG, 2-1B, B2EMO. **Ships**: nearly every dock ship is in `galaxy/models.js`; new are the Z-95 and the Fondor Haulcraft.

**Goods and money**: credits (Republic and Imperial, the latter at a discount past Endor); wupiupi, truguts and peggats (16 wupiupi a trugut, 4 truguts a peggat, about 40 credits). Already a specialty of the Maelstrom’s mouth and the Star Wars galaxy: spice, kyber, bacta, Tibanna. New: coaxium, beskar, blue milk, death sticks (contraband), meiloorun fruit, power converters, carbonite, rhydonium.

**Out**, by the standing rule (`docs/health/RULES.md`: after Episode VI only *The Mandalorian* and *Ahsoka*): Batuu, the Abednedo, everything of Episodes VII to IX, *The Book of Boba Fett* and *Skeleton Crew* (Port Borgo would have been a perfect pirate port). **The owner’s call**: Anzellans (first in IX, back in *The Mandalorian* season 3), the 2026 film *The Mandalorian and Grogu*, and Fondor’s look (from *Battlefront II*, after Episode VI). **Already breaking the rule in the repository**: `jakku: 'frontier'` in `src/components/universe/market/trade.js` (line 201) and Jakku, Exegol, Ahch-To and Hosnian Prime in `src/components/galaxy/wilds.js` (lines 129 to 213); the ban test in `galaxy/charted/index.test.js` reaches neither file.

## 3. How shipped games dock, walk and trade

| game | the interior | where variety comes from | trading is | what hides the load |
| --- | --- | --- | --- | --- |
| Elite Dangerous: Odyssey | about seven hand-built concourse templates for thousands of ports | the economy’s dressing, down to the adverts | a full-screen commodity market; vendors are storefronts | the pad lowers the ship into the hangar, then a personnel lift; the long walk is disliked |
| No Man’s Sky | one template for years, built from modules since 2024’s Orbital | race, economy, lighting | a terminal list in green and red against the system’s average; selling lowers the price | nothing: one scene flown into |
| Star Citizen | hand-built landing zones, instanced hangars | per city | kiosks; physical crates since 3.24 | lifts, trams, a ship lift with progress on a terminal |
| X4 Foundations | stations from modules; a dock and a few rooms walkable | faction art | a map-based trade screen | the docking animation |
| Mass Effect | hand-built hubs (the Citadel, Omega) | districts with their own light and signs | shopkeepers, kiosks | the first game’s lifts, with banter |
| Freelancer | rooms from fixed cameras, hotspots | a room set a base type | dealers; fixed prices (a solved route is a grind) | a cut |

What carries over: nobody generates interiors freely; a few skeletons times dressing is what players accept. A transition with something to watch (a lift, a ship lowered) is accepted; a long empty walk or a bare cut is not. Even where you walk, trading is a terminal or a list, the stall or the vendor its storefront. A few named vendors who idle beat a thin crowd. Trading is fun while the player finds the route, and a grind when it pays without risk or the prices never move: short loops (two to five minutes), prices remembered at each dock, saturation that recovers, contracts from people, crates you can see, tips at the bar.

**Kits** (all CC0; no author publishes triangle counts, so measure on import): Quaternius’s Modular Sci-Fi MegaKit (277 grid pieces, walls to doors), Sci-Fi Essentials and the Ultimate Space Kit (already in `public/kit/space/`); Kenney’s Space Station Kit (some props already in `public/games/kenney/station-*`), Modular Space Kit and Space Kit; KayKit’s Space Base Bits.

**Interiors on a browser budget**: one grid; each room’s still parts merged under one atlas material; repeated props instanced; one lightmap baked per skeleton, re-tinted by the dressing; at most one or two lights that move. Crowds in three tiers: a handful of skinned vendors, instanced walkers on baked animation, far ones as impostors (the site has the first two: `lib/three/crowd.js`, `rickmorty/citadel/crowd.js`).

## 4. Far from the origin

A GPU works in 32-bit floats: a position 10^6 out moves in steps of 1/16 of a unit, 10^7 out in steps of 1, 3 × 10^7 in 2 and 10^8 in 8. Anything a shader works out from an absolute position goes blocky, jitters or swims. The CPU is fine (JavaScript’s numbers are doubles). How others hold it: Kerbal Space Program moves the origin with the ship (and its velocity frame, Krakensbane); Star Citizen keeps 64-bit positions and draws round the camera; Unreal 5 keeps doubles and splits them into float pairs in shaders; Godot’s double build does the same in the vertex shader; Cesium sends high and low halves and subtracts the eye’s in the shader.

Three’s node renderer (the site’s, 0.186.1) works `modelViewMatrix` as the camera’s matrix times the object’s **on the GPU, in 32 bits** (`node_modules/three/src/nodes/accessors/ModelNode.js`); the classic renderer did it on the CPU in doubles. `renderer.highPrecision` moves it back for plain meshes but not instanced or skinned ones (`renderers/common/Renderer.js`). A shader node that reads `positionWorld` or `cameraPosition` is absolute too. The universe map already draws round the camera every frame (`src/components/universe/relative.js`), so every matrix it hands the GPU is small as long as nothing keeps an absolute position past the shift: an instance matrix written in the map’s frame, a bone texture, a uniform set before the draw, a node that rebuilds a world position from absolute parts.

After a long jump the costs come at once: every sector misses its cache, systems generate, pipelines compile, uploads arrive in a burst and the dropped caches feed the garbage collector. The fixes others use: a job queue of 2 to 4 ms a frame, nearest first (`scheduler.yield()`, with a timeout where it is missing); workers that **transfer** buffers instead of cloning them (32 MB took 302 ms cloned and 6.6 ms transferred in Chrome’s own test); pooling and bounded caches; and the hyperspace tunnel used as the lift, generating and compiling (`compileAsync`) while it plays and letting go when the queue is empty.

## What the site should take from it

- **The docks**: three families (the universe’s own, Rick and Morty, Star Wars), each a few interior skeletons times dressing, entered by a docking sequence that hides the load, with trading as the market the site already has, opened from a stall, a vendor or a terminal. The market already has most of what makes trading fun (price memory, saturation that recovers, contracts, where a good is wanted); the docks give it a face.
- **The cast**: reuse the 14 Star Wars species and the 20-odd Rick and Morty figures already modelled; add the new ones above; and make the universe’s own aliens from a kit of body plans, since “all manner” is a generator’s job.
- **Far space**: the camera-relative draw is the right base; what remains is finding what still carries an absolute position to the GPU, and spreading a long jump’s work over the tunnel instead of the first frames after it.
- **The rule broken today**: the sequel-era names in `trade.js` and `wilds.js`.

## Sources

Rick and Morty: [Citadel of Ricks](https://rickandmorty.fandom.com/wiki/Citadel_of_Ricks), [Mortytown](https://rickandmorty.fandom.com/wiki/Mortytown), [Blips and Chitz](https://rickandmorty.fandom.com/wiki/Blips_and_Chitz), [Furp Rock](https://rickandmorty.fandom.com/wiki/Furp_Rock), [Pawn Shop Planet](https://rickandmorty.fandom.com/wiki/Pawn_Shop_Planet), [Blackjack 9](https://rickandmorty.fandom.com/wiki/Blackjack_9), [Galactic Federation](https://rickandmorty.fandom.com/wiki/Galactic_Federation), [Federation prison](https://rickandmorty.fandom.com/wiki/Galactic_Federation_Prison), [Gromflom Prime](https://rickandmorty.fandom.com/wiki/Gromflom_Prime), [Blemflarck](https://rickandmorty.fandom.com/wiki/Blemflarck), [Flurbo](https://rickandmorty.fandom.com/wiki/Flurbo), [Schmeckle](https://rickandmorty.fandom.com/wiki/Schmeckle), [Gear World](https://rickandmorty.fandom.com/wiki/Gear_World), [Bird World](https://rickandmorty.fandom.com/wiki/Bird_World), [Gazorpazorp](https://rickandmorty.fandom.com/wiki/Gazorpazorp), [Story Train](https://rickandmorty.fandom.com/wiki/Story_Train), [Space Cruiser](https://rickandmorty.fandom.com/wiki/Space_Cruiser), [Gromflomites](https://rickandmorty.fandom.com/wiki/Gromflomites), [Bird People](https://rickandmorty.fandom.com/wiki/Bird_People).

Star Wars: [Ring of Kafrene](https://starwars.fandom.com/wiki/Ring_of_Kafrene), [Jedha](https://starwars.com/databank/jedha), [Quarren](https://www.starwars.com/databank/quarren), [Mon Calamari](https://starwars.com/databank/mon-calamari), [Ord Mantell](https://www.starwars.com/databank/ord-mantell), [Cid’s Parlor](https://www.starwars.com/databank/cid-s-parlor), [the Roost](https://starwars.fandom.com/wiki/Roost), [Peli Motto’s hangar](https://www.starwars.com/databank/peli-motto-s-hangar), [Ferrix](https://www.starwars.com/databank/ferrix), [Level 1313](https://starwars.com/databank/level-1313), [Daiyu](https://www.starwars.com/databank/daiyu), [Fort Ypso](https://www.starwars.com/databank/fort-ypso), [the Pykes](https://starwars.com/news/who-are-the-pykes), [Old Jho’s](https://www.starwars.com/databank/old-jhos-pit-stop), [Fondor](https://starwars.com/databank/fondor), [The Wheel](https://starwars.archivum.wiki/article/The_Wheel).

Games: [Elite stations](https://elite-dangerous.fandom.com/wiki/Station), [Odyssey and its stations](https://www.magicgameworld.com/elite-dangerous-odyssey-how-have-stations-changed-with-odyssey/), [PC Gamer on Odyssey’s people](https://pcgamer.com/putting-humans-in-elite-dangerous-might-have-been-a-mistake), [No Man’s Sky’s generated stations](https://www.engadget.com/eight-years-after-launch-no-mans-sky-gets-computer-generated-space-stations-that-are-different-each-time-140030734.html), [its trade terminal](https://nomanssky.fandom.com/wiki/Galactic_Trade_Terminal), [Star Citizen’s transport system](https://robertsspaceindustries.com/spectrum/community/SC/forum/4/thread/tech-preview-transport-system-1), [object container streaming](https://starcitizen.tools/Object_Container_Streaming), [Mass Effect’s lifts](https://www.gamesradar.com/mass-effect-legendary-edition-includes-the-option-to-skip-the-elevator-loading-screens), [Quaternius MegaKit](https://quaternius.com/packs/modularscifimegakit.html), [Kenney Space Station Kit](https://kenney.nl/assets/space-station-kit), [KayKit Space Base Bits](https://kaylousberg.itch.io/space-base-bits), [GPU Gems 3 on crowds](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch02.html), [one-draw crowds in three](https://discourse.threejs.org/t/one-draw-call-massive-crowd-performance-engineering-in-three-js/89928).

Precision and pacing: [Unreal 5’s large world coordinates](https://dev.epicgames.com/documentation/en-us/unreal-engine/large-world-coordinates-rendering-in-unreal-engine-5), [Godot’s emulated doubles](https://godotengine.org/article/emulating-double-precision-gpu-render-large-worlds), [Cesium’s graphics stack](https://cesium.com/blog/2015/05/26/graphics-tech-in-cesium-stack/), [Cesium on logarithmic depth](https://cesium.com/blog/2018/05/24/logarithmic-depth/), [three PR 33246, shadows far out](https://github.com/mrdoob/three.js/pull/33246), [three PR 29299](https://github.com/mrdoob/three.js/pull/29299), [three forum on precision](https://discourse.threejs.org/t/how-does-threejs-deal-with-precision-errors/26344), [transferable objects](https://developer.chrome.com/blog/transferable-objects-lightning-fast), [`scheduler.yield()`](https://developer.chrome.com/blog/use-scheduler-yield).
