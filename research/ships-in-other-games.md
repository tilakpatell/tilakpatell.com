# Big ships in black space: how other games and ILM do it, and what this site should change

Research note, 2026-12-16. Read-only for the repository. Labels used throughout:

- **[P]** primary source: the developer, the studio, the paper's authors, the patent record, or the engine's own docs/code.
- **[S]** second-hand: press, wikis, guides, forum posts by players.
- **[I]** my inference. Not documented anywhere I could open.

Where a page could not be opened or did not say what I looked for, the text says so. Nothing in the patents section is legal advice.

---

## 1. The short answer

**Why our hull reads flat grey.** A real hull, like ILM's model, is mostly painted. Paint is a dielectric surface: it scatters the key light diffusely, at every angle. Our Imperial II is drawn as a mostly uniform grey, and its file's albedo averages 0.26 (`src/lib/three/hullSurface.js` header) [P, repo]. The plate fields vary its tone by only ±10 %, and plates within a field by ±5 % (`SURFACE.fieldDepth/plateDepth`) [P, repo]. With environment diffuse at 0 and a black sky, a face that is not square to the one star has almost nothing to show. Its diffuse term falls off with the cosine of the angle to the sun. Its specular term reflects black everywhere except a pin-point sun. On long flat faces the normal-map detail averages out past a close pass. The file's paint sheet repeats about 13 times along the 1.6 km hull and carries no colour, so it "averages to one grey" (the file's own comment) [P, repo]. The result is a large, evenly toned, mid-grey mass whose only change is a soft cosine gradient, with fully black undersides. The eye reads that as untextured metal that reflects nothing.

**What the best work does differently.**
1. **Something to reflect.** EVE says plainly that "most ships in EVE reflect the nebula of the area of space they are in" and that "the reflection is often perceived as part of the ship and its color" [P]. Its cubemaps are hand-crafted from 3D clouds and then painted over [S, forum quote].
2. **Strong, large-scale tonal breakup that survives distance.** ILM kept the miniatures' imperfections on purpose, with greebles "slightly rotated and offset", because "if you don't have that imperfection in there, your eye will see it" [P, ILM]. Painted panel variation is the signature of the reference models [I from the models; no ILM paint write-up found].
3. **A motivated, non-black shadow side.** The light there comes from the galaxy band, a planet, the ship's own lights and engine glow, not from an ambient term [I, consistent with the site's own photoreal rule].
4. **A tone curve and exposure that do not crush a bright hull against black.**
5. **Scale cues**: lit windows, running lights, turrets, and engine light that falls on the hull.

None of these needs ray tracing. All of them fit three.js at Low.

---

## 2. Game-by-game comparison

| Game | Hull material approach | What the hull reflects | Fill / exposure | Detail at distance | Scale cues | Source quality |
|---|---|---|---|---|---|---|
| **EVE Online** (CCP, Trinity engine) | PBR since 2014: GGX + Schlick Fresnel + Schlick-Smith visibility [P]. V5++ (2015): one packed "4-material" map, an artist-painted **dirt map**, and an **AO map on every ship** "reducing shine when a surface sits somewhere entirely lusterless". Packing: `_AR` albedo + roughness, `_NO` normal + occlusion, `_PMDG` paint/material/dirt/glow [P] | **Per-region nebula cubemap**: ships "reflect the nebula of the area of space they are in"; the reflection is "perceived as part of the ship and its color" [P]. Cubemaps hand-crafted from 3D clouds, colour-corrected by artists [S, forum quote of devs] | 2011 plan for nebula light falling on ships, asteroids and explosions [S, forum]. Not documented as shipped. Quality tiers: High = PBR + dirt, Medium = PBR without dirt [S] | Material map + dirt + AO carry large-scale variation [P]. Faction paint patterns (SKINs) [S] | Emissive glow channel in `_PMDG` [P]. Huge size contrast with ships next to it | 2014 PBR blog [P], V5++ blog [P], 2011 nebulae blog [P] |
| **Star Citizen / Squadron 42** (CIG, StarEngine) | Layered/tiling materials with wear (widely described; no CIG primary text found). Damage: 2015 design notes record temperature, burn, thickness and deformation per hit; paint is lost before metal; 10+ parts × 5 damage states → 200+ meshes per ship [P]. Maelstrom: physicalised, material-based damage [S] | Not documented in sources I could open | Not documented in sources I could open | Tiling + layered wear (CryEngine-family "Blend Layer" / "Dirt Layer" docs describe the base technique [P, CryEngine docs; not CIG-specific]) | Multi-crew seats, turrets and spawn points in capitals (Oct 2023 monthly report) [S, wiki mirror of CIG text] | Damage design notes [P]; others [S] |
| **Elite Dangerous** (Frontier, COBRA) | PBR since Odyssey (patch notes: SRV paint "rebalanced for the new lighting and PBR system") [P, patch notes]. Players say everything became "much more shiny" [S] | Environment maps exist (patch note: "cockpit environment maps sometimes stalled updates") [P]. No description of per-system probes found | Not documented. Players complain of "pitch-black space stations" [S] | Not documented | Emissive paint jobs [P] | Patch notes only; **no Frontier rendering talk found** |
| **Star Wars Battlefront II (2017)** (DICE, Frostbite) | Frostbite PBR: Lagarde & de Rousiers 2014 cover materials, specular occlusion, local light probes and composition, a physically based camera / EV100 exposure [P]. Battlefront (2015) used photogrammetry of Lucasfilm archive props [P, DICE GDC 2016] | Frostbite IBL: distant sky probe + local probes [P, Frostbite PBR course]. Ship-specific setup not documented | Physical camera exposure in Frostbite [P]. Space map lighting not documented | Not documented for ships | Capital ships as objective sets (Fondor: corvettes, then shield generators in a tunnel, the docking clamps, then the reactor) [S, preview] | Engine papers [P]; ship specifics [S] |
| **Star Wars: Squadrons** (Motive, Frostbite) | Capital ships "couldn't rely on normal maps, they had to be hand-modeled", "especially challenging … for the several-kilometers-long capital ships" [S, Game Developer, reporting a Motive talk] | Not documented | Not documented | **Real geometry, not normal maps**, carries detail at km distance [S] | Subsystems; flagship hardpoints [S, EA tips page + guides] | Press [S] |
| **Star Wars Outlaws** (Massive, Snowdrop) | Not documented in anything I found | — | — | — | Near-orbit play spaces only [S] | **Nothing on rendering found** |
| **Starfield** (Bethesda, CE2) | Not documented for ships | — | New GI system and volumetric fog [S, interviews] | — | — | **Nothing ship-specific found** |
| **No Man's Sky** | Stylised PBR | SSR added in Prisms (3.5, 2021) for stations and hangars [P, Hello Games notes via PS Blog]. Worlds II (5.5): "clouds, nebulae, and other planets are now reflected" [S, Gematsu quoting notes] | — | — | — | Patch notes [P/S] |
| **Everspace 2** (ROCKFISH, UE4→UE5) | UE PBR | UE4: precomputed GI + SSGI. UE5.3: Lumen; "starlight reflects into the intricate geometry of space stations" [P, Epic tech blog written with ROCKFISH] | Lumen GI | — | — | UE tech blog [P] |
| **Homeworld 3** (Blackbird, UE4) | PBR. Dev blog contrasts this with older Homeworld, where artists "would need to manually tune materials or have global lighting hacks to work with differently lit environments" [S, Bleeding Cool quoting the blog; **original post not opened**] | Real-time surface reflections, GI [S] | — | — | Subsystems on capitals (Homeworld 2 lineage) | Press [S] |
| **Homeworld Remastered** | Custom ship shader; modding wiki lists a `lightCore` global lighting term [S] | Per-level background as light source [S, modding wiki] | — | — | Subsystems | Modding docs [S] |
| **X4** (Egosoft) | Not documented | — | — | — | Large and XL ships have targetable "surface elements" with their own shields [P, Egosoft wiki] | Egosoft wiki [P] |
| **ILM, Rogue One Star Destroyer** (reference look) | Digital kitbash library scanned from vintage model kits, optimised by Virtuous. Greebles rotated/offset and edges roughened to keep the miniature's imperfection [P, ILM interview]. Upper surface detail from the 8-ft *Empire* model, its internal lighting plan too [P/S, ASC via search snippet; ASC page did not load for me] | — | Knoll: debated matching the original trilogy's stage lights (near, diverging) versus a distant parallel sun, "ended up pushing more into the realism" [P, ILM] | Kitbash greebles + painted panel tone [P for the greebles; the paint process is **not documented** in anything I found] | Internal lighting (windows) on the 8-ft model and in *Rogue One* [P/S] | ILM site [P] |

**Honest gap:** for most of these games nothing public describes the space lighting rig for capital ships. The best-documented, directly relevant facts are EVE's (nebula as reflection, AO and dirt maps, packed material maps), Frostbite's (probes, physical exposure), Squadrons' (geometry over normal maps for km-scale hulls), and ILM's (imperfection, realistic distant sun, internal lights).

---

## 3. Techniques, ranked by expected visible gain per unit of cost for this site

Context from the repo [P]:
- Classic renderer, three.js 0.186.1, with `PMREMGenerator`, `LightProbe`, `AgXToneMapping` and `NeutralToneMapping` available.
- `MeshStandardMaterial` already adds `geometryRoughness` from screen-space normal derivatives, a Kaplanyan-style geometric specular AA (`lights_physical_fragment.glsl.js`).
- The destroyer is drawn "straight under ACES". The house film owns the curve and metered exposure.
- `plateHull` adds fields of plates with ±10 %/±5 % tone and ±0.07/±0.03 roughness, plus aft grime.
- Baked per-part AO exists (`destroyerAO`). `spaceSH.js` gives probes, planet SH and specular occlusion.
- The owner's photoreal rule forbids a world on the one picture from keeping "hemisphere, ambient or fill light". **Any fill must therefore come from the scene's own sources or its sky**, which rules out the cinematic unmotivated fill as a free-standing light.

| # | Technique | What it is | Who uses it | How in three.js here | Cost | Risk |
|---|---|---|---|---|---|---|
| 1 | **An authored space environment for the hull's specular and a weak diffuse** | A galaxy-band / nebula / distant-star-field HDR cubemap (or an equirect bake of the site's own sky), prefiltered, used as `envMap` for reflections and as SH irradiance for diffuse. The black part stays black, but the Milky Way band and any nebula give metal something to mirror, and give paint a cool, faint, direction-dependent shadow side | EVE [P]; Frostbite sky probe [P]; UE skylight in Everspace 2 [P] | Bake once per system/region: render the existing sky (stars, band, nebula, nearby planet) into a `CubeCamera` at low res (128–256), `PMREMGenerator.fromCubemap`. Project to 9 SH coefficients (`LightProbeGenerator` or the repo's `projectSky`) for diffuse. Set `uSlEnvDiffuse` back above 0 **only with this map**. It is the sky's own light, so it passes the photoreal rule | One PMREM (~1–3 MB at 256), one extra texture fetch per pixel. Re-bake only on system change | Too bright a band makes the hull look studio-lit. Keep the environment's luminance physically small, roughly 1/500–1/2000 of the key, and let exposure decide [I] |
| 2 | **Bigger, art-directed macro paint variation** | Panel tone differences of roughly ±15–30 % in a few large shapes (bands along the hull, darker/lighter panel blocks, slightly warm/cool greys), sized to read at 2–20 km. Today it is ±10 %/±5 % noise | ILM models (visible in every film still) [I]; EVE paint/dirt maps [P] | Extend `plateHull`'s `SURFACE`. Add a third, coarser level (200–400 m) and a hand-authored 1-2 k "macro mask" in hull UV or the hull's metres for panel blocks and stripe bands. Allow a small hue split (±2 % warm/cool), still the file's hue on average | A few ALU ops; one 1–2 k texture | Getting a noise look instead of designed panels. Hand-place the big panels and use noise only inside them [I] |
| 3 | **Specular that doesn't die with distance (roughness from normal variance)** | When the normal map minifies, its variance should widen the highlight instead of vanishing. Otherwise far hulls go flat-matte or sparkle. Toksvig (length of the averaged normal) [P, NVIDIA paper]; LEAN [P]; Kaplanyan et al. 2016 NDF filtering [P]; Tokuyoshi & Kaplanyan 2019/2021 [P]; The Order: 1886 code [P] | Most PBR engines; Unity HDRP "Geometric Specular AA" [P] | three already does the geometric half. Add the **texture half**: precompute a "Toksvig roughness" mip chain for the hull's roughness map offline (`scripts/`, from the normal map's mips, as in MJP's SpecularAA code), **or** in-shader `roughness = sqrt(r² + (1-|n̄|)/|n̄|)` using a non-normalised mip-filtered normal | Offline: zero runtime. In-shader: a few ops | LEAN itself is under an **active Take-Two patent** (US9684975B2, see §5). Toksvig and Kaplanyan-style geometric AA are the safe choice [I, not legal advice] |
| 4 | **Planet-shine / star-colour bounce as a real light** | When near a world, its lit disc lights the hull's facing side: SH or a large area light coloured by the planet | Real orbital photos [I]; Ramamoorthi–Hanrahan 9-coef SH [P]; site already has `planetSH` | Already built for fighters. Apply it to the capital too: add the planet's SH to the hull's irradiance. For the near case, a `RectAreaLight` or sphere-light approximation on Ultra | ~0 on Low (9 coefs) | None |
| 5 | **Tone map: Khronos PBR Neutral or AgX for the space scene, or ACES with a lifted toe** | ACES crushes dark-grey into black and desaturates. Neutral keeps base colour 1:1 up to a threshold and compresses only highlights [P, Khronos]. AgX keeps very bright, saturated sources from clipping to white | Filament, Babylon, model-viewer, Blender 4.2 [S] | `renderer.toneMapping = NeutralToneMapping` / `AgXToneMapping`, or as the film's curve in the post chain (the house film owns it, `film`/`FILM_GLSL`). Try it per scene behind a flag | Free | Changes the whole picture's look. Decide once in the one-picture decision, not per world |
| 6 | **Emissive windows, running lights and lit bays at true scale** | Thousands of small lit ports, red/white nav lights, lit hangar mouth. The strongest scale cue at distance | ILM (internal lighting on the 8-ft model and *Rogue One*) [P]; EVE glow channel [P] | Ports exist (`dimPorts`, 7,808 of them) at half a lit plate. Add: (a) a **minimum on-screen size** so ports don't alias away (draw as `Points` sprites at distance, ~2 px), (b) blinking nav lights, (c) lit hangar interior. Bloom picks them up | One `Points` draw call | Over-speckling (already met once: "speckled a sunlit hull white"). Keep them on the shade side |
| 7 | **Engine glow lighting the hull, and HDR engine cores that don't clip** | Thrusters as a real light on the stern and the near hull; cores tone-mapped with hue (AgX/Neutral) instead of clipping to a white blob | Films; most games [I] | 1–3 `PointLight`/`SpotLight`s at the nozzles with physical falloff (already scaled by m² in `destroyer.js`). Emissive core drawn at a controlled luminance with a blue rim gradient, so the film shows a hue | 1–3 lights in the forward pass (on Low: 1, no shadow) | Light count in forward rendering. Fine at 1–3 |
| 8 | **Contact/self-shadow detail at km scale: baked AO strength + bent normals + per-object shadow map** | Greeble self-shadow is what makes a model read as a model. At 2–20 km the cascade texels are metres wide | EVE AO on every ship [P]; Frostbite specular occlusion [P]; Jimenez GTAO (Activision, 2016) [P, paper; URL not opened here] | Already: baked per-part AO, hero shadow, deck cascade. Add: (a) **AO darkening of specular too** (Lagarde's specular occlusion is in `spaceSH`; make sure the hull's material uses it), (b) a **bent-normal** or "AO-direction" bake so the environment term from #1 comes from the open direction, (c) a fixed **per-object shadow map** fitted to the hull's bounds (one 2–4 k map, re-rendered only when the sun angle changes > 0.002 rad, as the deck does) | Bake offline. One shadow map | Low |
| 9 | **Material LOD: different material response at distance** | Far away, swap the tiling plate detail for a precomputed "macro albedo/roughness" so the hull keeps its large-scale pattern instead of averaging to one grey | Common practice; Squadrons chose geometry over normal maps for km-scale [S] | Blend by `fwidth(uv)` or view distance from tiling detail to a 2–4 k unique macro map baked from the high-detail look | One texture | Popping. Use a smooth blend |
| 10 | **Grime, streaks and decals** | Directional streaks aft of vents, scorch, unit markings | EVE dirt maps [P]; Star Citizen damage layers [P] | `plateHull` already has aft grime and 16 scars. Add a few hand-placed decal sprites (Imperial insignia, hull numbers), using `DecalGeometry` or a projected decal in the hull shader | Small | Low |
| 11 | **SSR / traced self-reflection** | Hull reflecting its own tower and turrets | NMS SSR [P]; Everspace 2 Lumen [P] | In the hand-off already (SSR on the map; BVH self-trace on Ultra) | High on Low; Ultra only | Low value **until #1 exists**: a mirror of black is black |
| 12 | **Unmotivated cinematic "space fill"** | A soft light from the camera side so the shadow side is never black | Common in games and older films [I] | **Not allowed** as a free-standing light by the site's photoreal rule. Get the same effect from #1, #4, #6 and #7 and from exposure. The chase-camera fill added today should be reviewed against `RULES.md` | — | Rule conflict |

**Why #1 and #2 come first** [I]. Together they turn "metal with no reflections" into "painted hull with a faint sky in it". They are cheap, need no new geometry, work on Low, and every other item (SSR, traced reflections, specular AA) only pays off once there is something in the environment worth reflecting.

**A note on metalness** [I]. The station hull library (`src/lib/three/hull/materials.js`) uses metalness 0.12 for plating and 0.85 for "dark". I did not check what the Imperial II's file sets. A metallic hull under a black environment has almost no diffuse, so it reads as dark flat grey from most angles. If the destroyer's painted plates are metalness > ~0.3, bringing them to 0–0.15 (paint) and keeping metal only for scuffs and bare parts is likely the single cheapest fix. **Check this first.**

---

## 4. Capital-ship mechanics

| Game | Subsystem / section targeting | Turrets & arcs | Shields | Destruction | Crew / stations | How fighters matter |
|---|---|---|---|---|---|---|
| **Battlefront II (2017), Starfighter Assault** | Phase objectives: e.g. Fondor: escort corvettes → shield generators inside a tunnel → docking clamps → reactor core [S] | Point-defence turrets | Generators gate the hull | Final phase "creates a temporary opening at the ship's weakest point" [S, TV Tropes] | — | Fighters are the only attackers; each phase opens the next [S] |
| **Squadrons, Fleet Battles** | Four subsystems per capital: two shield generators, targeting system (turret accuracy and rate of fire), power system (exposes hull weak points) [S, guides]. EA: "take down its shields and apply damage to the hull" [P, EA tips] | Turrets with accuracy tied to the targeting subsystem [S] | Flagship shields regenerate via generators; smaller capitals' shields go once [S] | Multi-stage "tug-of-war": dogfight → two frigates/cruisers → flagship [P, EA] | Power distribution per fighter (engines/weapons/shields) | Bombers + ion weapons that disable subsystems [S] |
| **X4** | Surface elements on L/XL ships targetable and disable-able, some with own shields [P, Egosoft wiki] | Turret groups with arcs | Per-element shields [P] | Ships lose functions as elements die | Crew skill levels | Fighter wings with orders |
| **Homeworld 2 / 3** | Subsystems (engines, weapons, production modules) targetable by zooming in. Bomber frigates hit subsystems [S] | Turrets on hardpoints | — | HW3: realistic lighting + fluid sims in destruction [S] | — | Bombers vs subsystems; frigates vs strike craft |
| **Empire at War** | Hardpoints: shield generator, engines, turbolasers, hangar. Killing the generator opens the hull, killing engines stops retreat [S] | Per-hardpoint arcs | Physical shield barrier; torpedoes bypass [S] | Hardpoint loss degrades the ship | — | Bombers for hardpoints |
| **FreeSpace 2** | Targetable subsystems: engines, turrets, missile batteries, fighterbays; FRED sets each one's integrity [P, Hard-Light FRED docs] | Beam cannons and flak; taking out beams leaves a capital "helpless" [S] | — | Long, staged death sequences | — | Bombers with torpedoes; fighters escort and kill turrets |
| **Star Citizen** | Physical damage per hull part, 5 states (2015) [P]; Maelstrom material-based damage [S] | Crewed turrets | Shield faces | Physical breakup (S42 demo) [S] | **Multi-crew seats, spawn points, turret gunners** [S]; pilot–gunner tools acknowledged weak [S] | Fighters from carriers |
| **Elite Dangerous** | Subsystem targeting (thrusters, power plant, FSD…) on ships [S]; Farragut/Thargoid specifics **not found** | — | Thermal weapons strong vs shields [S] | — | Multicrew (helm, gunner, fighter controller) | Ship-launched fighters |
| **EVE Online** | No player subsystem targeting (forum requests for it exist [S]) | Turret tracking vs signature radius | Shield/armour/hull layers | Wreck | Fleet roles | Carrier fighters, but by stats, not aim |

### The five mechanics most worth having here [I]

The site already has hardpoints, eight heavy batteries, shields, engines that are knocked out and repaired, crewed stations (command, gunnery, hangar) and scars.

1. **Visible, sequenced subsystems that open the ship.** Shield generators, then a targeting system that worsens turret aim, then power, which exposes weak points. Each kill changes how the hull *looks*: domes go dark, lights die, fire, venting. This is the Squadrons / Battlefront II loop, and it pays for the art.
2. **Turret arcs a pilot can read.** Each battery has a firing cone. Blind spots below and behind the hull reward a pilot for flying close: the X-wing trench run, FreeSpace's beam-killing.
3. **Shields by facing**, with regeneration tied to a generator. Damage then has a direction, and a crew can rebalance from the command station.
4. **Staged breakup.** Pre-cut sections (bridge tower, hangar, stern) that detach and keep burning, using pre-fractured meshes swapped at runtime, the Battlefield approach [S]. Plus a long death sequence, not one explosion.
5. **Life and scale signals that react to the fight.** Running lights and windows that black out section by section as power is lost. TIE launches from the lit hangar. Red alert visible from outside. This turns a large grey object into a ship with people in it, and it is cheap, since it reuses item #6 above.

---

## 5. Patents

**Not legal advice.** "Active/expired" is what Google Patents shows, and Google itself calls its status "an assumption, not a legal conclusion". On-point results were thin. I found **no patent** on: space-sky/nebula reflections on ships, subsystem targeting on spaceships, capital-ship section breakup, or material layering by distance in games. Searches for EA/DICE, Havok and NVIDIA destruction patents returned papers, not patents.

| Patent | Title | Assignee | Priority / filed | Status (Google) | What it claims (one line) | Relevance |
|---|---|---|---|---|---|---|
| **US9684975B2** | Method and system for filtering of visual objects | Take-Two Interactive Software | 2011-02-18 / 2012-02-21 | **Active**, exp. 2033-03-26 | LEAN mapping: project bump normals onto a plane, linearly filter them and their second moments, derive a covariance, light with it (inventors Baker, Olano) | **Steer clear of LEAN.** Use Toksvig / geometric specular AA instead [I] |
| **US10137372B2** | Virtual scene lighting with light probe culling based upon visibility | Square Enix (orig. Eidos) | 2016-10-04 / 2016-12-13 | **Active**, exp. 2037-02-01 | Diffuse GI from nearby probes, using only those probes whose occlusion-plane zone containing the point is visible from the probe | Only if probe *grids* with occlusion planes are built. A single sky probe per ship is unaffected [I] |
| **US9480921B2** | Potential damage indicator of a targeted object | Wargaming.net | 2014-03-12 / 2014-03-12 | **Active**, exp. 2034-04-20 | Showing, on a targeted vehicle's regions (e.g. hull vs turret armour), the damage the currently selected weapon could do, updated on weapon change (claims not read; summary from abstract) | Avoid a per-region "your weapon would do X here" overlay on targeted subsystems [I] |
| US7786993B2 | Environment mapping | Sony (SCEA) | 2001-10-10 / 2005-09-07 | Expired (lifetime), 2024-12-13 | Reflection vectors computed with pseudo-normals bisecting view and surface normal | Expired; background |
| US7061489B2 | Precomputed radiance transfer for rendering objects | Microsoft | 2003-08-15 / 2004-09-27 | Expired (fee related, 2018) | PRT: transfer matrix maps SH lighting coefficients to exit radiance | Expired. SH irradiance (Ramamoorthi–Hanrahan) is free to use |
| US7167176B2, US7633503B2, US7948490B2 | Clustered PCA for PRT; local deformable PRT; GPU radiance-transfer coefficients | Microsoft | 2000s | **Status not checked** | PRT variants | Only if PRT is adopted. It is not recommended here |
| US5444624A | Exclusively assigning a vehicle duty position in a computerized vehicle simulator | General Dynamics Land Systems | 1992 / 1992 | Expired (fee, 1999) | Networked workstations request and broadcast exclusive crew positions on a virtual vehicle | Expired prior art for multi-crew seats |
| US9330576 | Vehicle crew training system | Raydon | — | **Not opened** | Networked crewman modules for a vehicle crew (snippet) | Military training. Low relevance |
| US9547921B1 | Texture fading for smooth LOD transitions | Google | — | **Not opened** | Blend two texture LODs over time at a fade rate (snippet) | Time-based fade. Distance blending in a shader is long-standing prior art [I] |
| US11833423B2, US12134038B2 | Generating LOD visual assets in a video game | Activision | — | **Not opened** | Generating LOD assets / proxies and switch distances (snippet) | Concerns tooling. Hand-made LODs are unaffected [I] |
| US7963833B2 | Games with targeting features | Microsoft | — | **Not opened** | Soft-lock targeting (snippet) | Low |

---

## 6. How the site compares (from `docs/` and a few greps)

What the site has that the best games have [P, repo docs]:
- PBR with AO read through Jimenez bounces and Lagarde specular occlusion (`spaceSH.js`)
- sky and planet SH (`projectSky`, `planetSH`)
- probes and planet reflections for fighters (`reflectAt`, `slTraced`)
- baked per-part AO for the destroyer (`destroyerAO`)
- a hero shadow plus a deck cascade
- plate fields with roughness variation and aft grime, and 16 scars
- dimmed ports, turrets and hardpoints, a capital lane with batteries, shields and engines
- metered exposure, bloom, ACES film

What it lacks, relative to EVE, Frostbite and ILM [I]:
- (a) **an environment with content** on the capital ship: env diffuse 0, black sky
- (b) **tonal breakup at the scale the ship is seen**: ±10 %/±5 % is small next to the reference models' panel blocks
- (c) possibly **too-metallic paint**: unverified, check first
- (d) a **tone curve** that keeps dark greys and hot engine hues
- (e) visible **scale cues** at distance (ports sub-pixel, no nav lights)
- (f) **texture-side specular AA** (three covers only the geometric side)

---

## 7. Sources

Primary [P]:
- EVE, PBR (2014): https://www.eveonline.com/news/view/pbr-and-making-eve-look-real
- EVE, V5++ textures/shaders/dirt: https://www.eveonline.com/news/view/the-many-additions-of-v5plusplus
- EVE, new nebulae, ships reflect the nebula: https://www.eveonline.com/news/view/introducing-new-nebulae-into-eve
- ILM, John Knoll on *Rogue One* (imperfection, distant sun, kitbash library): https://www.ilm.com/john-knoll-discusses-rogue-one/
- Star Citizen damage design notes: https://robertsspaceindustries.com/comm-link/transmission/14568-Design-The-New-Damage-System (via search; content summarised from wiki mirror https://starcitizen.tools/Comm-Link:Design_Notes_-_New_Damage_System)
- Elite Dangerous Odyssey patch notes (PBR, env maps): https://forums.frontier.co.uk/goto/post?id=9253449 (Update 2) and https://forums.frontier.co.uk/threads/elite-dangerous-odyssey-update-6.586906/ (Update 6); quotes from search snippets, threads not opened in full
- DICE, Photogrammetry and Star Wars Battlefront (GDC 2016): https://www.ea.com/frostbite/news/photogrammetry-and-star-wars-battlefront
- Lagarde & de Rousiers, Moving Frostbite to PBR (SIGGRAPH 2014): https://seblagarde.wordpress.com/2015/07/14/siggraph-2014-moving-frostbite-to-physically-based-rendering/
- SIGGRAPH 2013 PBS course (Karis UE4; Neubelt & Pettineo, The Order 1886 + SpecularAA code): https://blog.selfshadow.com/publications/s2013-shading-course/ ; https://github.com/TheRealMJP/SpecularAA
- Ramamoorthi & Hanrahan 2001, irradiance in 9 SH coefficients: https://graphics.stanford.edu/papers/envmap/
- Toksvig / NVIDIA, Mipmapping Normal Maps: https://developer.download.nvidia.com/whitepapers/2006/Mipmapping_Normal_Maps.pdf
- LEAN mapping (Olano & Baker): https://www.cse.chalmers.se/edu/year/2011/course/TDA361/Advanced%20Computer%20Graphics/LEANMapping.pdf
- Kaplanyan, Hill, Patney, Lefohn 2016, NDF filtering: https://research.nvidia.com/sites/default/files/pubs/2016-06_Filtering-Distributions-of/NDFFiltering.pdf ; GDC 2016 slides: https://developer.download.nvidia.com/gameworks/events/GDC2016/akaplanyan_specular_aa.pdf
- Tokuyoshi & Kaplanyan, Stable Geometric Specular AA (JCGT 2021): https://www.jcgt.org/published/0010/02/02/paper-lowres.pdf (the 2019 I3D paper itself not opened; citation via Crossref)
- Unity HDRP geometric specular AA: https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@16.0/manual/Geometric-Specular-Anti-Aliasing.html
- Khronos PBR Neutral: https://github.com/KhronosGroup/ToneMapping (repo not opened; description via https://gamedev.net/news/khronos-pbr-neutral-tone-mapper-released-for-true-to-life-color-rendering-of-3d-objects-r2733 [S])
- Everspace 2 on UE5 (Lumen, precomputed GI + SSGI before): https://www.unrealengine.com/tech-blog/everspace-2-sets-a-course-for-the-future-through-unreal-engine-5
- No Man's Sky Prisms: https://www.nomanssky.com/prisms-update/ ; https://blog.playstation.com/?p=349725
- EA, Squadrons capital ships: https://careers.ea.com/games/starwars/squadrons/tips-and-tricks/how-to-take-down-capital-ships-and-flagships-in-star-wars-squadrons ; Fleet Battles: https://careers.ea.com/games/starwars/squadrons/tips-and-tricks/how-to-play-fleet-battles-in-star-wars-squadrons
- Egosoft X4 wiki (surface elements): https://egosoft.com:8444/confluence/x/VwaTB
- Hard-Light FRED docs (FreeSpace subsystems): https://fredzone.hard-light.net/freddocs/editors.html
- CryEngine Blend Layer / Dirt Layer: https://www.cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1048616 ; https://www.cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1310847
- Patents: https://patents.google.com/patent/US9684975 ; https://patents.google.com/patent/US10137372 ; https://patents.google.com/patent/US9480921 ; https://patents.google.com/patent/US7786993 ; https://patents.google.com/patent/US7061489 ; https://patents.google.com/patent/US5444624 ; (snippets only) https://patents.google.com/patent/US7167176 , https://patents.google.com/patent/US7633503 , https://patents.google.com/patent/US7948490 , https://patents.google.com/patent/US9330576 , https://patents.google.com/patent/US9547921 , https://patents.google.com/patent/US11833423 , https://patents.google.com/patent/US7963833
- Repo: `docs/health/RULES.md` (Photoreal), `docs/architecture/light.md`, `docs/architecture/destroyer-tour.md`, `src/lib/three/hullSurface.js`, `src/lib/three/destroyer.js`, `src/lib/three/hull/materials.js`, `node_modules/three/src/renderers/shaders/ShaderChunk/lights_physical_fragment.glsl.js`

Second-hand [S]:
- Squadrons hand-modelled capital ships: https://www.gamedeveloper.com/marketing/what-star-wars-squadrons-can-teach-us-about-reviving-classic-genres
- Squadrons subsystem guides: https://www.ginx.tv/en/how-to-destroy-squadrons-capital-ships-system-locations-weak-spots-strategies-and-tips-and-tricks ; https://blog.hyperx.com/article/10995/star-wars-squadrons-capital-ship-subsystem-locations-guide
- Battlefront II Fondor phases: https://www.dualshockers.com/star-wars-battlefront-2-starfighter-assault-ps4-pro-gameplay/ ; https://www.tvtropes.org/pmwiki/pmwiki.php/VideoGame/StarWarsBattlefrontII2017
- Homeworld 3 blog coverage: https://bleedingcool.com/games/homeworld-3-releases-new-blog-detailing-current-development ; https://gamingtrend.com/news/homeworld-3-devs-release-new-blog-post-discussing-weapon-and-unit-damage
- Homeworld 2 subsystems: https://well-of-souls.com/homeworld/hw2/tech_systems.htm
- Homeworld Remastered shader wiki: https://github.com/HWRM/KarosGraveyard/wiki/Shaders
- Empire at War hardpoints: https://starwars.archivum.wiki/article/Star_Wars:_Empire_at_War ; https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/EmpireAtWar
- EVE nebula cubemaps hand-crafted, nebula light plans: one of https://forums-archive.eveonline.com/topic/27174/3 or https://forums-archive.eveonline.com/topic/29418/7 (dev quote in a player thread, seen as a search snippet; which thread holds it not confirmed)
- Star Citizen multi-crew / Maelstrom: https://starcitizen.tools/Comm-Link:Star_Citizen_Monthly_Report_-_October_2023 ; https://theimpound.com/blogs/star-citizen-news/star-citizen-live-q-a-covers-vehicle-gameplay-design-and-balance
- Elite player reports: https://forums.frontier.co.uk/threads/we-need-to-talk-about-the-lighting-in-the-game.629778
- Battlefield pre-fracture survey: https://link.springer.com/article/10.1007/s11042-022-13049-x
- Starfield GI: https://www.tweaktown.com/news/92159/starfields-new-creation-engine-took-so-long-to-do-bethesdas-todd-howard-happy-with-results/index.html
- NMS Worlds II reflections: https://www.gematsu.com/2025/01/no-mans-sky-worlds-part-ii-update-now-available

Could not open or found nothing:
- ASC *Rogue One* articles (page returned empty)
- the original Homeworld 3 dev blog
- any Frontier, CIG, Massive, Bethesda, Motive or Egosoft rendering talk on capital-ship lighting
- the Khronos ToneMapping README
- Jimenez GTAO paper URL (not opened)
- full claims of US9480921
- no ILM write-up on how the Star Destroyer models were painted (panel variation is inferred from the models, not from a document)
