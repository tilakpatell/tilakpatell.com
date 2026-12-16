# What changes in a living open world, how games do it, and how it fits Astra

Date: 2026-12-16. The owner's ask, 16 Dec: research agents "to help understand how to make this better for the world and dynamic generation and learn from modern open world games"; his guideline for the ground is #3001, comment 7774453785 ("layering and dynamic", hyper-real, never flat). This note covers **what changes over time** in a modern open world: weather, wetness, snow, seasons, day and night, wind, water levels, wildlife, systemic rules, and how every player sees the same of it.

Read with (not repeated here): `research/weather-in-photoreal-games.md` on branch `claude/research-ships-in-other-games` (precipitation, snow on the ground, cloud and fog, wind, per game, with Astra's gaps); the ground-layers lane's `groundClock.js` and `groundstate.js` (#3174); the ground-material design, #3001 comment 7774924042.

Marks: **[P]** primary (studio, author or standards body), **[S]** second-hand (press, forum, a third party's write-up), **[I]** my inference. Where a primary source was not opened, it says so.

## The answer in one paragraph

A world feels alive when **one clock drives one state, and every surface reads that state** — not when it has many effects. The games that do this best (Forza Horizon 4's seasons, Sea of Thieves' storm, Assassin's Creed Shadows' Atmos, Breath of the Wild's chemistry) share three things. (1) **The state is small and global**: a season, a weather pattern, a wind field, a wetness level, a snow depth. Each is a function of time and place. (2) **Every system reads it**: Atmos drives "the clouds … precipitations, wind, wetness accumulation on the ground, thunder" [P Ubisoft], and Shadows' global illumination changes with snow cover [P]. (3) **Change has memory and takes time.** The ground stays wet after rain and dries; snow lies and melts; The Long Dark lengthened its weather transitions so a blizzard is telegraphed and readable [P Hinterland via press]. Multiplayer agreement then comes almost free. If the state is a **pure function of (world seed, place, shared UTC time)**, every client computes the same thing without sending it (Forza's seasons change "for everyone … at the exact same time" on real-world time [S]). Astra already has most of this. `forecastAt(world, dir, t, climate)` is pure and seeded, `groundClock.js` folds a ground budget from a fixed anchor, and the ocean has an equilibrium tide. **The one hole is the clock itself.** Hosted flight starts each visitor at their own morning (`morningOf`, `src/components/expanse/flight/hosted/frame.js:108`; `day = day0 + time/86400`, `hosted/astra.js:171`). So two players on the same world see different suns, and therefore different weather, wetness and snow. Fix the clock first. Everything below depends on it.

## 1. One shared clock (one world per seed; engine lead)

**Technique.** Every time-varying system is `f(seed, place, t)`, with `t` = UTC seconds from a fixed epoch, never "seconds since I arrived". Where a system has memory (wetness, snow, a river's level), fold it forward from a **fixed anchor** that every client picks the same way. `groundClock.js`'s `anchorOf(t)` does exactly this: blocks of 240 h. Nothing random is drawn at runtime. Randomness is a hash of (seed, cell, time bucket).

**Who.**
- Forza Horizon 4: seasons on a weekly real-world schedule, the same for every player [S Windows Central, PCWorld]. Offline, they follow the console clock [S forum].
- Sea of Thieves: weather, time of day and waves are kept identical across servers, so a player can move between them [S Twinfinite]. Its single roaming storm can be forecast two hours ahead with an in-game tracker [P Rare forum]. That only works if its path is a function of time.

**Cost.** Free at runtime. The only cost is folding memory on arrival, which `groundClock` spreads over frames (24 h a call).

**What reads as real.** Two players at the same place see the same cloud over the same ridge and the same puddle. A player who returns an hour later finds the world has moved on: drier, the storm gone east.

**In Astra.**
- (a) Hosted flight's `day0` becomes a function of shared UTC: `dayNumber = (Date.now() + serverOffset)/86400000 − J2000`. `forecast.js` already counts t in seconds from J2000.
- (b) **A server-offset handshake.** The multiplayer socket returns its time once. The client keeps `offset` as the median of a few round trips (the NTP idea). Client clocks drift by minutes, and a storm front moving at 10 m/s shifts by kilometres a minute [I].
- (c) A **"visit at dawn" option** becomes a time shift *for one visitor only*, behind a label. It must never be the default in multiplayer.
- (d) Every `Math.random` in a weather, wetness or snow path becomes a hash. `one world per seed`'s `worldPrint` should cover weather fields at fixed (place, t) as well as heights.
- (e) Floating-point determinism: `forecastAt` runs in JS doubles, the same on every browser for `+ − × ÷ sqrt`, but `Math.sin`, `exp`, `pow` and `atan2` may differ by 1 ulp between engines [I; the seed lane already found a 1-ulp flip in streams]. Weather decisions (rain or not, snow or rain) must have hysteresis or be quantised, so that a 1-ulp difference cannot flip a threshold.

## 2. Weather as a system: fronts, storms, fog (climate and biomes; air and sky)

**Technique, by tier.**
- **Pattern-driven weather.** A Markov chain of weather states per region, with authored transition patterns and long blends (The Long Dark after its 2015 rework: "longer and smoother transitions", blizzards telegraphed, patterns that differ by region [S PC Gamer, Gamewatcher quoting Hinterland]).
- **Physically driven weather.** Assassin's Creed Shadows' Atmos is a "physically based real-time simulation of wind, rain, temperature, humidity", with seasons carrying their own weather probabilities [P Ubisoft Anvil article, 2026]. It drives the clouds, precipitation, wind, ground wetness and thunder [P Ubisoft tech Q&A].
- **Authored storm sources.** Just Cause 4 (Apex) places wind sources shaped like storms and tornadoes over an authored base wind. All aerodynamics and wind cost about 1 ms on 4 threads [P Game Developer, by the developer].
- **Data-driven weather.** Microsoft Flight Simulator streams live model data (meteoblue) [P partner blog]. That is not possible for an invented planet.

**Cost.** A pattern chain is negligible. A 2D fluid wind field is a GPU pass (Atmos runs one for vegetation) [P]. Astra's `forecastAt` is about 0.15 ms per call (groundClock's figure), so calling it per frame at the camera is fine.

**What reads as real.**
- Weather arrives from a direction and you can see it coming: a shelf cloud, a grey wall, the wind turning and rising first.
- Fronts are lines, not circles.
- Fog lies in valleys at dawn and burns off by mid-morning.
- After rain the air is clear and the far ridges are sharp (the aerosol is washed out) [I, standard meteorology].

**In Astra.** It is further along than most games: `fronts.js`, `storms.js`, `meteorology.js`, `cyclone.js`, `circulation.js`, and the `weatherPhysics.js` phase, visibility and threshold functions. The gaps that matter for "alive":
- **Telegraphing.** A front's cloud should appear on the horizon an hour before its rain arrives. Because `forecastAt` is a function of t, the sky lane can ask it for `t + 1 h` at a point 30 km upwind, and draw the approaching deck there.
- **Visible fronts.** A front's line drawn in the cloud map.
- **Radiation fog.** A fog term that rises on clear, calm, humid nights and burns off after sunrise. Cheap: a function of the forecast's humidity, wind and the hours since sunset. The air lane owns the march.
- **Post-rain clarity.** Aerosol scale cut for some hours after rain, read from the ground clock's `wet`.

## 3. Wetness, puddles, drying (ground layers)

**Technique.**
- **Wet material.** Porous surfaces darken and lose roughness when wet. Non-porous surfaces gain a water film first. Then **puddles** form in height-map lows, then **ripples** where drops land, then **drips and streaks** on vertical faces. This is Lagarde's "Water drop" series (Remember Me), parts 2a, 2b and 3a. The titles were seen; the posts were not opened. The idea that a world "stays wet after the rain stops" is from the series via fxguide [S]. Earlier: ToyShop [P 2006 Tatarchuk].
- **Accumulation then drying.** The film and the puddles have separate time constants. Puddles last much longer.
- **What GTA V Enhanced changed.** The 2013 game "simply" swapped in wet textures. The Enhanced edition lets "water pool up in low spots", with splashes and long-range reflections [S Epic Games Store feature, 2025]. The visible gain is the **pooling and the reflection**, not the darkening.
- **What Cyberpunk shows.** A wetness system that fails to drive roughness makes roads matte, and players noticed in patch 1.3 [S PC Gamer].

**Cost.** A few ALU in the ground shader, plus one tiled ripple normal (animated, from a texture or analytic rings). Puddle reflections are the costly part:
- screen-space reflections (SSR) or ray tracing on Ultra;
- the sky probe plus a horizon fade on Low, which still reads as wet if the roughness is near zero and the Fresnel is right.

**What reads as real.**
- Dark wet ground with **bright sky reflected in the low spots**.
- Puddle edges that follow the micro-relief, not a noise mask.
- Rings on puddles while it rains, gone within seconds of it stopping.
- Drying from the edges inward, and from sunny slopes first.
- Rock dries faster than soil; soil in the shade stays dark for hours.

**In Astra.** `groundstate.js` already budgets the film, pools, Penman evaporation and snow water, and `groundClock` folds it in shared time. That is the hard, rare part, and matches Atmos's "wetness accumulation" [P]. What is left is the reading side, all inside `groundSurface`:
- `puddle` thresholds against **each layer's own height map** (the design says so), not a global noise;
- ripple normals scaled by the current rain rate (from `forecastAt`, not the clock's average);
- a drying front that follows `sun·normal` and porosity per layer;
- for Low, sky-probe reflections in puddles, never a matte puddle (the Cyberpunk lesson).

## 4. Snow that falls, lies, deforms and melts (ground layers; snow and weather on the other account)

**Technique.**
- **Lying.** Snow accumulates by slope, exposure and shelter. Then a melt model takes it away: degree-hours plus sun. `snowlie.js` and `groundstate.js` already do this.
- **On objects.** A top-facing blend on props, trees and the ship, by world normal, with depth from the same budget. Horizon Forbidden West builds snow up on Aloy's armour over time, faster in storms [S GamingBolt].
- **Deformation.** A camera-centred render target holds "depth removed". Bodies, feet, skids and particles are drawn into it from above, then subtracted from snow depth. It refills while it snows. Arkham Origins did this with 2 surfaces a frame [P via excerpts]; God of War Ragnarök and Ghost of Yōtei use it with tessellation [S, P] (the existing note). RDR2 has no Rockstar write-up; the community rebuilds it as "a render target locked to the player" [S gamedev.net, pappaniels blog].
- **Persistence.** RDR2's and Death Stranding 2's tracks persist for a while. DS2 keeps clear footprints in sand, washes sand off a body only where it is under water [S GamingBolt], and has real-time terrain changes from floods and fires [S, Kojima via GamingBolt]. A persistent trail outside the moving target needs a **world-anchored, paged** store, or a decay so old tracks fade [S Kodeco UE4 tutorial covers persistent trails].
- **The Long Dark.** Snow drifts and footprints refill in a blizzard [S wiki; not primary].

**Cost.** One 512² to 1024² float16 target around the camera (about 0.5 to 2 MB), plus a small draw of each body into it per frame. In WebGL2 there is no tessellation, so the depth reads as:
- parallax occlusion in the snow layer, Ultra;
- a dense camera-local displaced grid for the nearest 20 to 30 m, Mid;
- normal and darkening only, Low.

**What reads as real.**
- Tracks with **pushed-up rims** (a raised ring around a print), not only a dent.
- Blue shade inside tracks under clear sky.
- Fresh snow softening old tracks.
- Melt that leaves **patches** on sun-facing slopes and under trees first. `snowlie.js` does patches; under-tree melt needs the grove's canopy map, which #3078 already renders from above for occlusion.
- Wet, dark, slushy snow near 0 °C.

**In multiplayer.** Tracks made by players are *events*, not functions of the seed. Two options:
- local only: each player sees their own tracks, which is cheap and acceptable [I];
- network them as short polylines (position plus time, a few bytes a second) and let each client draw everyone's into its target [I].

The accumulation and melt themselves are shared through `groundClock`.

## 5. Seasons (climate and biomes; air and sky; engine)

**Technique.** A season is the sun's declination (axial tilt × orbital phase) plus a lagged temperature, driving:
- vegetation phenology: green-up, autumn colour, leaf-off;
- the snow line;
- weather probabilities (Atmos: each season has its own [P]);
- the light itself. Ubisoft: GI is "drastically different" with snow cover than with lush vegetation [P tech Q&A].

Shadows' winter strips foliage, which changes stealth, and brings ice and icicles [S PCGamesN]. Forza Horizon 4 compresses a year into four weeks of real time, the same for everyone [S].

**Cost.** Vegetation colour and density are per-instance uniforms or a per-biome palette row lerped by season. GI needs a re-bake or a probe update when snow changes albedo. A seasonal snow cover raises ground albedo from about 0.2 to 0.8 [I, common figure], so sky-lit ambient bounce changes a lot.

**What reads as real.**
- Autumn colour **by species and by height** (high slopes turn first).
- Bare deciduous trees with evergreens kept.
- The low winter sun with long shadows all day.
- Snow on the north faces lingering into spring.

**In Astra.** Seasons come free from real orbits. The catalogue's worlds have spin, year and tilt, and `morningOf` already notes "a year longer than its day has seasons". What is missing:
- (a) The shared clock (section 1). Without it, every visitor sees the same "morning in the first turn" and never a season.
- (b) A **phenology field**, `leafState(lat, height, t)` from the lagged temperature, read by `grove.js` (colour, density) and `ecology.js` (flowers).
- (c) The ground's snow line from the clock, not from latitude alone.
- (d) **Time compression is a decision for the owner.** A real Earth-like year is 365 days, so a visitor sees one season. Forza's choice was a week per season. An invented planet can have a short year (the catalogue already does), which keeps physical truth and still shows change [I]. An ASK below.

## 6. Day and night with real sky light (air and sky light)

**Technique.** Hillaire's LUT atmosphere (EGSR 2020) [P]:
- a transmittance LUT;
- a multiple-scattering LUT;
- a sky-view LUT;
- an aerial-perspective froxel volume.

It renders "from ground to space", and atmospheric composition can change for weather "without requiring heavy LUT update" [P]. It is used in UE5. An independent DX11 build gets the 64×64 sky-view LUT in about 0.036 ms on a GTX 1060 [S GitHub]. Its limits are horizon artefacts and no soft volumetric shadows [P slides]. The **sky's irradiance** (a small SH or cube probe, refreshed every few seconds or on a sun-angle step) lights the ground, so dusk tints everything rather than only the sky. Frostbite 2016 [P] is the earlier production form.

**What reads as real.**
- Twilight lasts (civil, nautical, astronomical) and the ground stays lit by sky after sunset.
- Shadows on snow and water go blue at dusk.
- Exposure adapts, and night is dark but readable by moon or starlight.
- Stars come out in order of brightness.

**In Astra.** Astra has its own physical air (`air.js`, `airtables.js`, `airatlas.js`) and night (`night.js`). For "alive" over time, the asks are:
- the sky probe that lights the ground must update with the **weather as well as the sun** (an overcast deck flattens and greys the ground's light);
- after the clock fix, a returning visitor at their real local time may land at night, so night must hold up as a destination [I].

## 7. Wind through vegetation (climate and biomes; engine)

**Technique.**
- **Crysis's two parts** [P GPU Gems 3 ch. 16, Sousa]:
  - a *main bend* of the whole plant along the wind, scaled by normalised height, so taller parts move more;
  - a *detail bend* of leaves and branches (edge flutter) from vertex colours.

  Sousa warns that too much bending "ruins the illusion". GPU Gems 3 ch. 6 has GPU-generated procedural wind for trees.
- **Ghost of Tsushima.** One global wind direction feeds every effect (the existing note). Its procedural grass (Wohllaib, GDC 2021) generates acres of individual blades within memory limits; the talk is members-only [P listing]. Third-party breakdowns report noise-driven clumps varying height, colour and direction, and about 83k blades at 2.5 ms; that figure is unverified [S].
- **Shadows.** All vegetation is GPU-animated from a dynamic wind system **driven by a fluid simulation** [P Ubisoft Q&A].

**Cost.**
- The main and detail bend is a few vertex ALU.
- A wind *field* is a 2D texture (64² to 128² around the camera), advected and updated per frame, sampled by grass, trees, particles and cloth.
- **Gust fronts** travelling across a field (a wave of lighter undersides rolling over grass) are a scrolling noise in that texture along the wind.

**What reads as real.**
- Gusts you can *see travel*.
- Trees moving slower and with more lag than grass.
- Leaves showing their pale undersides in a strong wind.
- Wind visible in the far forest canopy as a rolling sheen, not only up close.
- Calm at dawn and stronger in the afternoon.

**In Astra.** `grove.js` has a `wind` uniform (line 296) and windswept shapes. `windAt(world, dir, t, climate)` in `forecast.js` gives the forecast wind, and `weatherPhysics.gustFactor` gives gust ratios. The fit:
- one camera-centred **wind texture** written each frame from `windAt` plus travelling gust noise, seeded by (world, t bucket) so gusts match between players;
- read by `grove.js`, grass, `weather.js` particles and the far canopy's sheen;
- Low keeps the same field at a smaller size.

## 8. Water levels, rivers, tides (oceans; geology bake)

**Technique.**
- **Tides.** Harmonic prediction: h = H₀ + Σ f·H·cos(a·t + (V₀+u) − K), about 37 constituents for a real port [P NOAA]. M2 (lunar, 12.42 h) is the largest, and S2 (solar, 12 h) beats with it into spring and neap tides [P NOAA]. For an invented world, the **equilibrium tide** from the moons' and star's masses and distances gives M2-like and S2-like terms. Coasts then amplify them by shelf width, which a game can author or derive [I].
- **Rivers.** Shallow water on a grid by the virtual-pipes method (O'Brien and Hodgins 1995; Mei, Decaudin and Hu 2007, interactive on GPU, with erosion) [P]. Stava et al. 2008 show rivers forming, flooded areas drying and rain, interactively [P]. Large terrains use adaptive tiles (Vanek 2011) [P]. Games mostly do *not* simulate rivers at runtime [I, no game source found]. They bake the flow and render it with flow maps, scrolling normals along a baked velocity, two phases blended to hide resets.
- **Floods.** Death Stranding 2 shows real-time terrain change from floods as a scripted event [S].

**Cost.**
- A tide is a sum of a few cosines: free.
- A flow-mapped river is one texture and a shader.
- A runtime pipe simulation is a 256² to 512² GPU pass per active tile: affordable locally, but **not deterministic across GPUs** for long runs [I]. Keep it for splashes and local puddle flow, not for the shared level.

**What reads as real.**
- The shoreline creeping in and out over hours.
- Wet sand **below** the high-water line and dry sand above it: a band you can read.
- Rivers higher and browner after rain, and clear and low in a dry spell.
- Ice on lakes in winter.
- Flow that speeds up over shallows with standing waves.

**In Astra.** `ocean.js` already includes "the equilibrium tide" in the shoreline (line 266), and `water.level` is passed as `tide`. Next:
- (a) Draw the **intertidal band** from the tide's daily range: wet, darker, with stranded pools as a ground layer driven by the tide, not by rain.
- (b) A **river stage** from the ground clock's water budget upstream. A lagged, smoothed rain total over the catchment (`flow` from the geology bake) raises the level and the turbidity. This is a pure function, so it is shared.
- (c) Lake ice from the clock's temperature.

## 9. Ecosystems and wildlife on the land (living cast; climate and biomes)

**Technique.** RDR2 has about 200 species, each part of "a complex ecosystem" that must "continually fight for their place on the food chain" [P Rockstar quoted by press]:
- apex predators with routines (alligators waiting in water and taking animals at the edge) [S Phys.org];
- scavengers that find carcasses [S].

The pattern [I, general practice]:
- **spawn by habitat and time**: a table of (biome, cover, water, time of day, season, weather) → species and density, drawn by a hash of (cell, time bucket) so players agree;
- **simulate in detail only near players**;
- **leave persistent traces** (carcasses, tracks, nests) as short-lived world events.

**Cost.** Spawning is a table lookup per cell. The animals themselves are the living-cast lane's (animation, AI).

**What reads as real.**
- Animals where they would be: grazers at the forest edge at dawn and dusk, birds sheltering before rain, nothing moving in a blizzard.
- Tracks in snow and mud.
- Birdsong that changes by time and weather.
- Scavengers circling a kill.

**In Astra.** `ecology.js` places flowers and marsh plants. Fauna is the living cast's (HANDOFF-living-cast). The research's offer to that lane is a **habitat function** `habitat(world, dir, t)` → {species weights, activity}, built from the climate field, `forecastAt` and the season. It is deterministic, so two players see the same herd in the same valley [I]. Its positions are the cast's to animate.

## 10. The systemic world of Breath of the Wild and Tears of the Kingdom (all lanes, as a principle)

**Technique.** BotW's "chemistry engine" (GDC 2017, "Change and Constant: Breaking Conventions with The Legend of Zelda: Breath of the Wild", Fujibayashi, Dohta and Takizawa) [P listing; S rule text]:
- **elements** (fire, water, ice, wind, electricity) and **materials** (wood, metal, grass, the player);
- three rules: elements change materials' states, elements change each other's states, and materials do not change each other's;
- a physics engine moves things; the chemistry engine changes what they *are*.

Rain puts out fire and makes climbing slip. Metal draws lightning. Grass burns and makes an updraft. TotK (GDC 2024, "Tunes of the Kingdom") made everything physics-driven, with mass and velocity, on Havok plus an in-house layer [S Game Developer]. The rule text comes from press write-ups, not the slides.

**Cost.** The system is cheap: a small state per object and a table of rules. The design is the hard part.

**What reads as real.** The world answers the weather with *consequences*, not just looks:
- a slope too wet to climb fast;
- a fire that will not light in rain;
- a dust storm that grounds a ship;
- lightning drawn to the tallest metal.

**In Astra** [I]:
- **Elements.** The weather's state (rain rate, snow, wind, temperature, lightning) from `forecastAt` and the clock.
- **Materials.** The ground layers' (rock, soil, snow, sand, ice, wet), the ship and the visitor.
- **Rules as pure functions** of both, which the other lanes read, for example:
  - wet soil plus slope → lower grip for a walker;
  - snow depth → slower walking, tracks;
  - wind over a threshold plus dust → visibility, already in `weatherPhysics.dustThreshold` and `blowingSnowThreshold`;
  - lightning (`strikesBetween`) → strikes on the highest point near the visitor;
  - fire (lava worlds) plus wind → spread.

Being pure, the rules are shared, and the only things networked are the players' own actions.

## Ranked for Astra: what to do first

Each item is visible gain against cost, the lane that owns it, and whether it is shared in multiplayer.

1. **Shared UTC clock with a server offset** in hosted flight. Owners: one world per seed, engine lead. **Prerequisite for every row below to be the same for every player.** Small code.
2. **Wet ground read fully**: puddles in each layer's lows, ripples while it rains, sky reflection on Low, drying by sun and porosity. Owner: ground layers. The budget already exists.
3. **One wind texture** around the camera from `windAt` plus seeded travelling gusts, read by grove, grass, particles and the far canopy. Owners: climate and biomes, engine.
4. **Telegraphed weather**: the approaching deck drawn from `forecastAt(t + 1 h)` upwind, radiation fog at dawn, clear air after rain. Owners: air and sky light, climate.
5. **Seasons visible**: a phenology field read by grove and ecology; the snow line from the clock. Owner: climate and biomes. Needs the owner's answer on time compression.
6. **Intertidal band and river stage** from the tide and the ground budget. Owner: oceans; geology bake for `flow`.
7. **Snow deformation target** (local tracks), with an optional networked polyline of each player's path. Owners: ground layers, snow and weather.
8. **Habitat function** for the living cast. Owners: climate and biomes, then the cast.
9. **Elements and materials rules** as pure functions. Owner: engine lead, as a principle.

## Asks

- **ASK, owner (via the orchestrator).** Should a planet's seasons run on its own (real) year, a compressed shared calendar (Forza: a season a week), or the catalogue's short years? And should a visitor always arrive in daylight, or at the world's real time for everyone? With a shared clock, "always morning" means each player sees a different sky.
- **ASK, one world per seed.** Is there a server time on the multiplayer socket to set a clock offset from? If not, a one-line `time` reply on connect is enough.

## What I could not verify

- The BotW chemistry rules are from press write-ups of the GDC 2017 talk (GDC Vault not opened). TotK's talk is from press coverage.
- Sea of Thieves' sync method beyond press (no Rare engineering talk found). Outscal's claims of seeded deterministic waves are unconfirmed and not used here.
- RDR2's snow, mud and wetness: no Rockstar source. Death Stranding 2's sand and snow: press only.
- Lagarde's "Water drop" posts and Ghost of Tsushima's grass and wind talks were not opened.
- The Long Dark: Hinterland's wording comes through press, not their blog.
- No game source found for runtime river simulation; the claim that games bake flow maps is inference.
- In the code: I read `morningOf` and `hosted/astra.js:171` and did not trace the galaxy-view or non-hosted Astra clock. `grove.js`'s wind is a single uniform from a quick read.
