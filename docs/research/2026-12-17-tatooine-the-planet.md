# Tatooine, the planet: what the sources say, and what we chose

17 December 2026, the planet lane (`tat-planet`) of the Tatooine master world (`C:\Users\tilak\tatooine-master\PLAN.md`).

**The question.** What is Tatooine as a whole planet: its size, its suns and moons, its past, its regions and where they lie, its towns and named places, its weather, water, life and building? The whole planet is to be made at its real size and true to its research, so every number below says where it comes from.

Every fact is marked:

- **film**: seen on screen in a film or a live-action series;
- **canon**: a canon book, the official Databank or a canon game (2014 on);
- **legends**: a Legends book or game (before 2014), used only where canon is silent;
- **real**: the real place where it was filmed, or the real thing it was filmed with;
- **ours**: our own choice, made to agree with the rest where the sources say nothing.

Wookieepedia (`starwars.fandom.com`) refused automated reads on this day (HTTP 402). So the facts below come from search results that quote it, the official Databank, the Archivum mirror and other pages, each linked. Numbers not read in a source this day are said to be so.

The data the other lanes read is in the shared folder: `planet/sizes.json` (every building, machine, creature and prop, in metres) and `planet/places.json` (every named place, its latitude and longitude). Both come from the recipe, `scripts/houdini/world/recipes/tatooine/planet.json`, through `scripts/houdini/world/planet/places.py`.

## The body

| what | value | kind | source |
| --- | --- | --- | --- |
| diameter | 10,465 km (radius 5,232.5 km) | legends | [the Holonet (Legends)](https://swholonet.shoutwiki.com/wiki/Tatooine/Legends), [Syfy](https://www.syfy.com/syfy-wire/science-and-star-wars-tatooine-was-a-coplanar-circumbinary-planet) |
| gravity | "standard": 1 g | legends | [the Holonet (Legends)](https://swholonet.shoutwiki.com/wiki/Tatooine/Legends) |
| day | 23 standard hours | legends | [the Holocron](https://holocron.swcombine.com/wiki/Tatooine) |
| year | 304 local days (about 291 Earth days) | legends | [the Holonet (Legends)](https://swholonet.shoutwiki.com/wiki/Tatooine/Legends) |
| surface water | 1% | legends | [the Holonet (Legends)](https://swholonet.shoutwiki.com/wiki/Tatooine/Legends) |
| air | breathable, hot and arid | legends | the same |
| axial tilt | 12° | ours | `src/lib/land/flight/named/tatooine.js`; no source gives one |

Gravity and size together say something: 1 g on a body 0.82 times Earth's radius needs a mean density of 6.7 g/cm³, 1.22 times Earth's (ours). That is an iron-rich world, denser than any rocky planet of the Sun's. We keep both numbers and say so; a second planet need not.

The horizon on a sphere of 5,232 km: from eye height (1.7 m) it is 4.2 km away, and 32 km from a 100 m cliff (ours, √(2Rh)).

## The two suns and the three moons

- **Tatoo I and Tatoo II**, a binary that the planet circles: film (the binary sunset of A New Hope). Most sources call the pair a G star and a K star, yellow and orange ([a fan wiki](https://alternativesaga.fandom.com/wiki/Tatoo_II), [Wikipedia](https://en.wikipedia.org/wiki/Tatooine) says both are G): legends. The sky lane's `src/tatooine/sky/suns.js` holds them at 5,900 K and 4,600 K, 0.33° and 0.24° in radius, a few degrees apart (ours).
- A real planet like it: Kepler-16b circles two stars ([NASA](https://science.nasa.gov/exoplanet-catalog/kepler-16b/)), real.
- **Three moons**: Ghomrassen, Guermessa and Chenini. Chenini's orbit is highly elliptical ([the Holocron](https://holocron.swcombine.com/wiki/Tatooine)): legends. All three are named after Berber villages near Tataouine, Tunisia, which gave the planet its name (real).

## Its past: the seas that dried

- **Canon**: Tatooine once had oceans. In The Book of Boba Fett a Tusken says the tribes have hidden since the oceans dried; the reference book *Ultimate Star Wars* says the planet had forests and oceans until some unknown event changed its climate for good ([Inverse](https://inverse.com/entertainment/mandalorian-season-3-shocking-tatooine-origin-story), [Syfy](https://www.syfy.com/syfy-wire/tatooine-desert-planet-science-star-wars-boba-fett)). Canon gives no cause.
- **Canon**: the Great Chott salt flat was once the seabed of one of the planet's oceans ([Archivum](https://starwars.archivum.wiki/article/great_chott_salt_flat)).
- **Legends**: the Rakata of the Infinite Empire bombarded Tatooine about 25,200 years before the films, after the Kumumgah rose against them. The silica of the ground fused to glass, the oceans boiled away, and the glass weathered over the centuries into sand ([Archivum](https://starwars.archivum.wiki/article/bombardment_of_tatooine), [Inverse](https://inverse.com/entertainment/mandalorian-season-3-shocking-tatooine-origin-story)). Before that there were oceans, rainforest and flowering fields.
- **What we take** (ours): the canon, with a cause a geologist would accept. The seas dried slowly as the climate changed, as the Sahara's lakes did, and left what dried seas leave:
  - salt pans (chotts) in the lowest basins;
  - old shorelines as benches round them;
  - dune seas where the wind gathers the sand of the old sea floors and the rivers that fed them;
  - dry canyons cut when there was rain, in plateaus of bedded sandstone laid down in those seas.

  The bombardment is not drawn: no glass fields.

## The regions, and how they lie

| region | what it is | kind | source |
| --- | --- | --- | --- |
| the Dune Sea (Northern Dune Sea) | the great sand sea, "roiling waves of shifting sands"; Jabba's palace lies beyond it | canon | [Databank](https://www.starwars.com/databank/dune-sea) |
| the Western Dune Sea | sand round the high point where Ben Kenobi lived | canon | [Databank, Obi-Wan's house](https://www.starwars.com/databank/obi-wan-kenobis-house) |
| the Jundland Wastes | where rugged mesas meet the Dune Sea; Tusken clans; their camps on The Needles | canon | [Databank](https://www.starwars.com/databank/jundland-wastes), [Archivum](https://starwars.archivum.wiki/article/tusken_raider) |
| the Great Chott salt flat | the southernmost Jundland; a dried seabed; the Lars homestead | canon | [Archivum](https://starwars.archivum.wiki/article/great_chott_salt_flat) |
| the Great Mesra Plateau | Mos Eisley lies in a wide valley in it | canon | [Archivum](https://starwars.archivum.wiki/article/mos_eisley) |
| Ben's Mesa, Beggar's Canyon | a dry river bed through a mesa, between the Desert Plain and Ebe Crater Valley, joined at the Notch | legends | [Archivum](https://starwars.archivum.wiki/article/Beggar%27s_Canyon), [Databank](https://www.starwars.com/databank/beggar-s-canyon) |
| the Xelric Draw | a valley that meets the Northern Dune Sea at Mos Espa's Grand Arena | legends | [Wookieepedia, Mos Espa (Legends)](https://starwars.fandom.com/wiki/Mos_Espa/Legends) |

Directions the sources give: Mos Eisley lies **north of Anchorhead** and **south-east of the Jundland Wastes** (canon, [Archivum](https://starwars.archivum.wiki/article/mos_eisley)); Ben Kenobi's home is on the **south-west edge of the Dune Sea**, about **136 km from the Lars homestead** ([Wookieepedia (Legends)](https://starwars.fandom.com/wiki/Ben_Kenobi%27s_home/Legends)); Freetown (Mos Pelgo) is in the **northern hemisphere** (canon, [Databank](https://starwars.com/databank/freetown-mos-pelgo)). No source gives any other distance. A fan map puts Anchorhead south of Mos Eisley and the Jundland across the temperate zone ([Big Think](https://bigthink.com/strange-maps/45-tatooine-luke-skywalkers-home-planet/)).

## Towns and named places

Where each stands on the planet is in `planet/places.json`; the table says what the sources say and what is ours.

| place | the sources | ours |
| --- | --- | --- |
| Lars homestead | on the Great Chott (canon); filmed: the dome on the Chott el Djerid's north-west tip near Nefta, 33.84° N 7.78° E, the courtyard in Hotel Sidi Driss, Matmata, about 260 km away ([Atlas Obscura](https://www.atlasobscura.com/places/lars-homestead), [Wikipedia](https://en.wikipedia.org/wiki/Hotel_Sidi_Driss)) | the region's pit, on the chott's north-west margin |
| Mos Eisley | in the Great Mesra Plateau, north of Anchorhead, south-east of the Jundland (canon); exteriors in Ajim, Djerba ([list of locations](https://en.wikipedia.org/wiki/List_of_Star_Wars_filming_locations)) | the region's pad, 6.8 km north-west of the homestead |
| Anchorhead, Tosche Station | a farming town south of Mos Eisley; the station in it (canon, [Databank](https://www.starwars.com/databank/anchorhead), [Databank](https://www.starwars.com/databank/tosche-station)) | 20 km south of the region's centre |
| Beggar's Canyon | near the homestead ("back home", A New Hope); through Ben's Mesa (legends) | 22 km west-south-west of the homestead |
| Ben Kenobi's home | a high point in the Jundland with the Western Dune Sea round it (canon); 136 km from the homestead (legends); filmed at the Amghar mosque near Ajim, Djerba (real; Sidi Jemour was Anchorhead's road, Tosche Station and the edge of Mos Eisley) | 136 km, bearing 295° |
| The Needles | Tusken camps (canon) | 70 km north-west of Mos Eisley |
| Mos Espa | near the Dune Sea (canon); its arena where the Northern Dune Sea meets the Xelric Draw (legends); set at Ong Jemel near Tozeur (real) | 260 km east-north-east of Mos Eisley |
| Jabba's palace | beyond the Dune Sea (canon); near Mos Espa (legends) | on the Dune Sea's far fringe, 440 km |
| Great Pit of Carkoon | in the Dune Sea, a barge's trip from the palace (film); filmed at Buttercup Valley, Imperial Sand Dunes, California (real) | 40 km south-west of the palace |
| Freetown (Mos Pelgo) | northern hemisphere, krayt country (canon) | 330 km north of Mos Eisley, in the dune country |
| the krayt skeleton | in the dunes where the droids part (A New Hope); filmed at Gour Beni Mzab, west of Nefta, on 24 March 1976 (real) | 45 km north-west of the homestead |
| Bestine | a town of Star Wars Galaxies (legends) | 160 km south-south-west of Mos Eisley |

The other filming places, which are the best photographs of the same kind of land (real): the Jundland's bluff over Mos Eisley is the Maguer gorge in Jebel Sidi Bouhlel ("Star Wars Canyon") near Tozeur, used again for The Phantom Menace's Tusken snipers; Death Valley gave pickup shots for A New Hope and Return of the Jedi, among them Twenty Mule Team Canyon on the droids' way to Jabba's palace ([list of locations](https://en.wikipedia.org/wiki/List_of_Star_Wars_filming_locations)); Mos Espa's slave quarters are the ksour of Ksar Hadada and Ksar Ouled Soltane, south-east Tunisia.

## How it looks from orbit

- Film: The Phantom Menace shows the whole disc from orbit, the shot Wookieepedia heads both its Tatooine articles with ([the file](https://starwars.fandom.com/wiki/File:Tatooine_TPM.png)). Later canon art of the planet from orbit follows it closely, among them Topps' 2025 Hyperspace card ([the file](https://starwars.fandom.com/wiki/File:Tatooine-2025ToppsSWHyperspace.png)). A New Hope's opening shows only the limb, a pale peach horizon under a black sky ([the file](https://starwars.fandom.com/wiki/File:Tatooine.jpg)).
- What it shows: pale, pinkish sand basins; large dark mauve-brown highlands with crisp, intricate edges, about a fifth to a third of the disc; white wisps of cloud or salt in clusters, over both; a pale blue limb; no seas.
- Measured from a screenshot of The Phantom Menace's shot (kept on no shared drive), the lit disc's colours in five groups, display sRGB, darkest first: 83, 65, 67 (about 20%); 126, 104, 98 (25%); 156, 134, 122 (22%); 183, 164, 149 (19%); 209, 196, 183 (12%). The hue is about 15°: pinker than the Sahara from orbit, and less saturated.
- **What we take** (ours): this is the bar from orbit, not a photograph of Earth's deserts. The dark highlands are the old high ground, bare rock under desert varnish, above the old seas; the pale basins are the old sea floors and the sand. The renderer's palette is fitted to these colours (`orbit.albedo` in the recipe).

## Climate, storms, water

- Hot and arid, one climate over the whole world (legends, [The Weather Network](https://www.theweathernetwork.com/news/articles/for-science-the-monoclimate-planets-of-the-star-wars-galaxy/61248/)); 1% surface water (legends).
- Sandstorms: film (Attack of the Clones, The Book of Boba Fett); the sky lane's `src/tatooine/air/` and its research (`docs/research/2026-12-15-weather-model.md`) carry them.
- Water is drawn from the air by vaporators on moisture farms (film; canon height up to 3.5 m, [Wookieepedia](https://starwars.fandom.com/wiki/Moisture_vaporator)).
- **What we take** (ours): a dry planet's circulation. With a 23-hour day the Hadley cells reach about 30° from the equator, as on Earth; on a world this dry they widen (a dry atmosphere sheds heat to space fast and lifts less), so the subtropical deserts span from about 10° to 45°. The trade winds blow from the east-north-east in the north, the westerlies poleward of about 35°. Dune seas lie where those winds slow and converge downwind of the old basins, and their dune kind follows how many winds blow: barchans where sand is thin, linear dunes along two winds, star dunes where winds come from every side. The land lane's region already grows these by Werner's model (`docs/architecture/tatooine.md`). The low tilt (12°) keeps the seasons weak.

## Life and building

- Creatures, with their sizes in `planet/sizes.json`: banthas, dewbacks, rontos, eopies, womp rats, krayt dragons, the sarlacc (film and canon, [Databank](https://www.starwars.com/databank/bantha), [Databank](https://www.starwars.com/databank/dewback), [Databank](https://starwars.com/databank/ronto), [Databank](https://starwars.com/databank/sarlacc)).
- People: Jawas, Tusken Raiders, moisture farmers, the spaceport towns (film).
- Plants are few on screen; the living cast's hand-off (`docs/superpowers/HANDOFF-living-cast.md`) and the plants draft (pull request 3249) hold them. This note found no source for their sizes.
- Building, film and real: thick-walled domes and vaults of earth and plaster, painted pale. The films' buildings are real Berber architecture of southern Tunisia: pit houses dug round a courtyard (Matmata, 5 to 10 m across and 9 to 10 m deep, [Atlas Obscura](https://assets.atlasobscura.com/places/matmata-underground-houses)), and barrel-vaulted grain stores stacked three or four high (the ksour). Thick walls and deep courtyards hold off the day's heat; that is why they suit a planet of two suns.

## Where the sources disagree

1. Gravity: "standard" (legends) against the small radius (see the body).
2. The suns: a G and a K star, or two G stars.
3. Sandcrawler: 36.8 m (legends), 37 by 18 m (Wikipedia), 40 m (Databank).
4. Vaporator: up to 3.5 m (canon), 3 to 5 m (legends).
5. Bantha: 2.5 m (Databank), 2.4 to 3.0 m (Wikipedia), 3 to 4 m at the shoulder (legends).
6. Womp rat: "not much bigger than two metres" (A New Hope) against about 1 m later.
7. Greater krayt dragon: at least 100 m (legends), 140 m (a game book); the skeleton in A New Hope reads shorter.
8. The homestead's courtyard: 5 to 10 m across in Matmata, 28 m in the land's region today.
9. Jabba's palace: beyond the Dune Sea (Databank) or near Mos Espa (legends).
10. Distances: only one, Ben's 136 km (legends). The region puts Mos Eisley 6.8 km from the homestead, closer than the films' speeder trips suggest; we keep the region as it is.
11. The past: no cause (canon) or a bombardment that glassed the ground (legends).

## What the site should take from it

- One planet at 5,232.5 km radius, 1 g, a 23-hour day, two suns of 5,900 K and 4,600 K, three moons; the recipe `scripts/houdini/world/recipes/tatooine/planet.json` holds these and nothing in code does.
- A map made by causes: old sea basins (salt pans, then dune seas downwind), bedded plateaus cut by dry canyons, the winds of a dry 23-hour world setting the dune belts. `docs/worldmaking/planet.md` says how it is made.
- The 24 km region set at 33.6° N, 8.0° E, the Chott el Djerid's latitude (ours), with every named place where `planet/places.json` puts it.
- Every size from `planet/sizes.json`, judged beside a 1.8 m person.
