# Weather on Astra’s worlds: the model

**The question.** Astra (`src/astra/`) gives every generated world a climate: temperature, humidity, a precipitation potential, cloud and wind at a place, plus fronts and tropical cyclones on wet worlds (`climate.js`, `circulation.js`, `cyclone.js`). The owner asked for weather mechanics on the planets: fronts and cells moving with the wind, what falls and as what, fog and mist, thunderstorms and lightning, dust and sand storms on dry worlds, blizzards on icy ones, ash and volcanic lightning on lava worlds. What should a model that every multiplayer client agrees on look like, and which real meteorology holds it?

**What was built.** A pure core in `src/lib/space/`: `weatherPhysics.js` (the formulas), `weatherCells.js` (the moving cells) and `forecast.js` (`forecastAt`, `strikesBetween`, `windAt`), each tested beside itself. It reads Astra’s climate at the place and does not replace it: the fronts and cyclones are Astra’s own `weatherAt`, the vents are Astra’s own `nearestVolcano`. Gas giants are a later step (their decks, below).

## Same sky for everyone

Nothing is stored and nothing is sent. Every number is a function of the world’s address (its FNV-1a hash seeds everything), the place (a unit direction in the body frame), the altitude and the clock (seconds from J2000, Astra’s `dayNumber` × 86 400). Two clients that ask about the same place at the same second get the same answer, bit for bit (`forecast.test.js`).

Cells (thunderstorms, regional dust storms and blizzards) live on a jittered 3-D lattice laid over the sphere. Time is cut into epochs; each epoch deals the lattice again with a new offset and new births, and two lattices half an epoch apart overlap so births never all start at once. A cell is born inside its epoch and drifts with the steering wind from the epoch’s start, so it is found by searching round the point the wind has carried back. Within an epoch (an hour and a half for thunderstorms, days for regional storms) the wind’s shear across one cell is too small to tear the lattice, and no state builds up over years of clock.

## The pieces and their sources

| piece | the model | source |
| --- | --- | --- |
| steering wind | three bands, u ∝ −cos 3φ: easterly trades to 30°, westerlies to 60° (strongest at 45°), polar easterlies; reversed by a retrograde spin | the three-cell circulation, Wallace and Hobbs, *Atmospheric Science* (2006), ch. 7 |
| thunderstorm life | towering cumulus (no rain, to 0.3 of its life), mature (rain, downdraft, lightning, to 0.65), dissipating (anvil rain); cores 2.5–7.5 km, lives 30–75 min | Byers and Braham (1949), *The Thunderstorm*, the Thunderstorm Project |
| when convection fires | warmth over 6–24 °C, humidity, lift from a front or the afternoon sun (a stand-in for CAPE) | — (Astra’s fields) |
| gust front | the mature downdraft spreads outward at ~9 m/s from the cell; on dry worlds its ring lifts a dust wall (a haboob) | Wakimoto (1982), *Mon. Wea. Rev.* 110, 1060 |
| what falls | wet-bulb at the ground: snow below −0.6 °C, wet snow and sleet to about +2 °C, rain above; a warm nose over shallow cold gives freezing rain, over deep cold sleet | Stull (2011), *J. Appl. Meteor. Climatol.* 50, 2267 (wet-bulb); Ding et al. (2014), *J. Hydrol.* 513, 154 (thresholds) |
| other condensates | each freezes at its own point: methane at 90.7 K (Titan’s rain), nitrogen at 63 K, ammonia at 195 K, sulfuric acid at 283 K | standard triple points |
| hail | the largest stone an updraft holds goes as v²·ρa/g, fitted to the NWS’s table (golf ball at 25 m/s, softball at 44 m/s); falls when the freezing level is under 4.8 km | NWS, *Hail size and updraft speed* |
| visibility | Koschmieder: V = 3.912/σ (2 % contrast) | WMO-No. 8, part I ch. 9 |
| in rain | σ = 0.25·R^0.63 km⁻¹: 4.4 km at 7.6 mm/h, 1.3 km at 50 mm/h | the form of Atlas (1953), *J. Meteor.* 10, 486 |
| in snow | σ = 4.7·S^0.8 km⁻¹: 400 m at 2.5 mm/h (the NWS’s heavy), 830 m at 1 mm/h | calibrated to the NWS’s intensity classes; Rasmussen et al. (1999), *J. Appl. Meteor.* 38, 1542 |
| fog and mist | V = 0.024·LWC^−0.65 km; fog under 1 km, mist 1–5 km; radiation fog on calm nights, advection fog at sea; ice fog under −30 °C | Kunkel (1984), *J. Clim. Appl. Meteor.* 23, 34; WMO definitions |
| dust | lifts past Bagnold’s threshold u*t = A·√(g·d·Δρ/ρa) carried to 10 m by the log law: 6.8 m/s on Earth, ~32 m/s on Mars; load grows as (U/Ut)³ − 1; C = 56·V^−1.25 mg/m³ | Bagnold (1941); Shao and Lu (2000), *JGR* 105, 22437; Chepil and Woodruff (1957), *Am. J. Sci.* 255, 104 |
| blowing snow, blizzard | lifts past U10 = 9.43 + 0.18T + 0.0033T² m/s, scaled by √(g/ρ) to other air; a blizzard is 15.6 m/s or more with visibility under 400 m | Li and Pomeroy (1997), *J. Appl. Meteor.* 36, 205; the NWS’s definition |
| lightning rate | F = 3.44·10⁻⁵·H^4.9 flashes/min over land, 6.4·10⁻⁴·H^1.73 over sea, H the cloud top in km | Price and Rind (1992), *JGR* 97, 9919 |
| strokes | Poisson in half-second slots from each storm’s hash; a quarter to a third reach the ground over land; peak current log-normal, median 30 kA | Berger, Anderson and Kröninger (1975), *Electra* 41, 23 |
| gusts | G = 1 + 0.5·I·ln(3600/t): a 3 s gust over land (I = 0.2) is 1.7 times the hourly mean | Harper, Kepert and Ginger (2010), WMO/TD-1555 |
| ash | a Gaussian plume downwind of Astra’s nearest vent, σy growing linearly with distance; eruptions live 3–30 h in 36 h epochs | Briggs’s dispersion; volcanic lightning tens to hundreds of flashes a minute, Behnke et al. (2013), *JVGR* 259, 214 (Redoubt 2009) |
| a veiled world | overcast, cloud base 48 km, under 1 m/s at the ground, ~100 m/s at the cloud tops | Pioneer Venus and Venera probes |
| height | 6.5 K/km scaled by g; air and storms as tall as the scale height RT/(Mg) allows | the standard atmosphere |

## What it measured

On 2026-12-15, `node scripts/weather-survey.mjs` (400 places a world, a sample every 7 hours of clock): a sample takes 0.02–0.12 ms in Node. A maritime world (`u1:mw:0:2`) reports rain or snow in about a third of samples (Astra’s own precipitation potential sits at its top in a tenth of places, and the poles snow), a thunderstorm within 20 km in 8 %, overcast without rain in a fifth, clear in about half, blizzards at its poles; an iron-oxide dust world blowing dust in 20 % and a dust storm in 3 %; a molten world ash fall in 2 % and volcanic lightning near its vents; a methane world snow at 76 K and rain above 91 K. These are the model’s, not a forecast of anything real: Astra’s worlds are generated.

## What the site takes from it

- One weather a world, read by every consumer: the drawing (step 2), the ship and the walker (step 3: `windAt`, `strikesBetween`, the storms’ list), the sea (its waves take `forecastAt(...).wind`), the clouds (`cover`, `cloudBase`, `cloudTop`, the storms), the lava lane (the plume and its lightning), the planet flight’s readiness (`forecastAt` is cheap enough to call while a world is prepared).
- Gas giants answer `regime: 'giant'` with no surface weather: their banded winds, vortices and decks by pressure are the next step, from Juno, Cassini and Voyager.
