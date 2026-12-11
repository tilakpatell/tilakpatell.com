# Each family’s goods, the ships that carry them, and the hands that load them

2026-12-11, for lane 4e of [the docks hand-off](../superpowers/HANDOFF-docks.md) ([the plan](../superpowers/plans/2026-12-10-docks-lane-4.md)). It adds to the two notes of 2026-12-09 ([Rick and Morty’s money, games and places](2026-12-09-rick-and-morty-money-games-and-places.md), [Star Wars’ sabacc, money and stations](2026-12-09-star-wars-sabacc-money-and-stations.md)) and to [the docks note](2026-12-09-space-docks-and-far-space.md), section 1’s and 2’s “Goods and money”. Three questions: what each of the plan’s seven new goods is on screen; what the four ships you fly are, and who flies them, as far as it bears on what they carry; and who loads a ship at a dock in each franchise. Every claim has its source; a choice the site makes where the source is silent says so.

## 1. The goods

| id | the good | first seen | what it is | the site’s choice |
| --- | --- | --- | --- | --- |
| `isotope322` | Isotope 322 | *Rick and Morty* S3E2, “Rickmancing the Stone” (2017) | A green rock the Death Stalkers carry on a post-apocalyptic Earth; Rick goes with them to steal it, helps them use it to power a more advanced civilisation, and takes it when he leaves (Wikipedia, “Rickmancing the Stone”). Episode guides call it far more potent than other isotopes. | Specialty of the Curve and the Rift, 160 credits, a gem in its green |
| `fleebjuice` | Fleeb juice | S2E8, “Interdimensional Cable 2: Tempting Fate” (2015), the “How They Do It: Plumbus” segment | The fleeb is rubbed against the dinglebop as a plumbus is made, because the fleeb has all the fleeb juice (A.V. Club; the fandom wiki’s “Fleeb”: a living tool, its juice essential to plumbus making). | Made in the Curve, wanted at the Rift, whose plumbus makers use it: 45 credits. No colour on screen: ours |
| `timecrystals` | Time crystals | S2E1, “A Rickle in Time” (2015) | Rick uses a time crystal to mend fractured timelines; a fourth-dimensional being comes for them because Rick got it illegally (Wikipedia, “A Rickle in Time”). Possessing one is illegal for a third-dimensional being; the Time Cops enforce it, back in S9’s premiere (Comic Basics, 2026). | Contraband, so a patrol takes it and a military post never sells it (`market/stations.js`); made in the Curve and at the Rift, wanted in a pirate haven; 240 credits, a crystal in gold (ours) |
| `coaxium` | Coaxium | *Solo* (2018) | A rare hypermatter that hyperdrives need; unrefined, it is mined on Kessel, is volatile, and explodes if jostled or let get too hot (StarWars.com databank, “Coaxium”). It turns red as it destabilises; refined, it is kept in vials and cases, and the Kessel Run in *Solo* is a raid on the Pykes’ supply (Wookieepedia, “Coaxium”; databank, “Millennium Falcon”). Kessel is a noxious mining world of spice and coaxium (databank, “Kessel”). | Specialty of the Maelstrom’s mouth (Kessel’s side of the site) and the galaxy, 210 credits, a vial in refined blue |
| `beskar` | Beskar ingots | *The Mandalorian* (2019) | Mandalorian iron, armour that turns blaster bolts (databank, “Beskar”). The Empire took it in the Great Purge and cast it into ingots stamped with the Imperial cog, used as currency; the Client pays Din Djarin in them, a camtono of bars on delivery (StarWars.com, “The Acolyte’s cortosis … beskar”, 2024; databank, “camtono”). | Made in the galaxy only, 260 credits, the dearest of the seven; an ingot in dull silver; counted as ingots (one: Beskar ingot) |
| `bluemilk` | Blue milk | *A New Hope* (1977) | Bantha milk, Luke’s drink at the Lars homestead on Tatooine (Wookieepedia, “Blue milk”: also on Lothal and other Outer Rim worlds). The *Last Jedi*’s green milk is out by the standing rule (`docs/health/RULES.md`). | A staple: 22 credits, made in the galaxy, wanted at the Maelstrom’s mouth; a jug in bantha blue |
| `deathsticks` | Death sticks | *Attack of the Clones* (2002) | An addictive drug Elan Sleazebaggano sells in the Outlander Club on Coruscant, until Obi-Wan tells him to go home and rethink his life (databank, “Death sticks”, “Elan Sleazebaggano”). Illegal, though the databank files them under weapons (Wookieepedia, “Death stick”). | Contraband: made at the Maelstrom’s mouth and in the galaxy, wanted in a pirate haven; 120 credits, a stick with its smoke |

Out, as before: Canto Bight’s aurodium, Kijimi, Batuu, Ahch-To’s green milk (the 2026-12-09 notes’ banned lists). The rest of the docks note’s new goods (Concentrated Dark Matter, fractal dust, bootleg portal fluid, hypercoal, Gear Cream, Federation pills; meiloorun fruit, power converters, carbonite, rhydonium) wait for a lane that wants them.

The prices are the site’s, on its one credit (`market/goods.js`’s `base`): canon gives coaxium as about sixty million credits for a hundred kilograms refined (Wookieepedia), and nothing for the rest. Only their order is taken from the sources: beskar and coaxium dearer than spice, a time crystal dearer than anything Rick and Morty’s market sold before, milk a staple.

## 2. The ships you fly, and what they carry

The money each ship shows is already decided ([the decision](../decisions/2026-12-10-a-ships-money-is-a-word-over-the-one-credit.md)); what each is, for what a dock does with it:

- **The space cruiser** (Rick and Morty). Rick’s saucer-car with a glass canopy, two to four seats, rebuilt from garbage; its AI keeps Summer safe; a microverse battery and a dark-matter engine (the 2026-12-09 Rick and Morty note, section on ships, from the fandom wiki’s “Space Cruiser”). It has no hold to speak of on screen: the site’s hold is its own.
- **The Millennium Falcon** (Han and Chewie). A Corellian YT-1300 light freighter, the ship that made the Kessel Run in under twelve parsecs (databank, “Millennium Falcon”); Han won it from Lando at sabacc; it hides people in smuggling compartments under its deck (*A New Hope*; Wikipedia, “Millennium Falcon”). The site already keeps contraband out of a scan in those compartments (`signatures/`), so the new contraband rides there too.
- **The X-wing** (Luke and Artoo). A one-seat fighter: nothing in it is a hold; the site’s hold is its own, as for the cruiser.
- **The RV** (Walt and Jesse). A 1986 Fleetwood Bounder, a thirty-foot Class A motorhome, which Jesse named “The Krystal Ship” (Getaway Couple; EcoFlow; hobbyDB). The show’s cargo is not for a site’s market; the RV trades in the universe’s goods and Earthside’s (Pollos chicken among them), in dollars.

## 3. Who loads a ship at a dock

- **Star Wars**: the ASP-series labour droid of Industrial Automaton, a general-purpose droid doing manual work across the galaxy (databank, “ASP General-Purpose Droid”; Wookieepedia, “ASP-7 labor droid”, first seen in *A New Hope*’s 1997 edition, cargo handling in *Build the Millennium Falcon*); binary loadlifters are Legends. The docks note already names it the loader seen on screen.
- **Rick and Morty**: no loader is seen at a port. The docks note picks the Traflorkians as dock hands; this note found no source for them beyond that pick, so a Rick and Morty station’s loader is the universe’s own until one is found.
- **The universe’s own**: ours.

What the site does with it in lane 4e: a loader is a sled made from the station family’s own kit (its floor tile and its rail, the MegaKit’s trim sheets, `places/haulDraw.js`), with no one riding it. A Meshy model of an ASP droid pushing it for Star Wars’ stations, and of whatever a Rick and Morty port is found to use, is left for the cast lanes (6, 7 and 8): Meshy could not be reached from the session that built 4e (its address refused by the session’s network), and nothing here waits on it.

## Sources

- Wikipedia: “Rickmancing the Stone”; “A Rickle in Time”; “Millennium Falcon”.
- The Rick and Morty fandom wiki: “Fleeb”; A.V. Club, “Rick And Morty shows how a plumbus is made” (2015).
- Comic Basics, “Rick and Morty Season 9’s Time Police comeback” (2026).
- StarWars.com databank: “Coaxium”, “Kessel”, “Pyke Syndicate”, “Beskar”, “camtono case”, “Death sticks”, “Elan Sleazebaggano”, “The Outlander Club”, “Millennium Falcon”, “ASP General-Purpose Droid”; StarWars.com news, “How does The Acolyte’s cortosis hold up against The Mandalorian’s beskar?” (2024).
- Wookieepedia: “Coaxium” (via the archive), “Blue milk”, “Death stick”, “Elan Sel’Sabagno”, “ASP-7 labor droid”, “ASP-series labor droid”.
- The RV: Getaway Couple, “Everything You Ever Wanted to Know About the Breaking Bad RV”; EcoFlow, “All you want to know about the Breaking Bad RV”; hobbyDB, “The Crystal Ship”.
