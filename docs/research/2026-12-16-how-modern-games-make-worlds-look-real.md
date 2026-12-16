# How modern games make worlds look real, and why ours reads as old

The owner, 2026-12-16, about 15:00 UTC: “Can you research how people make ultra high realistic worlds like gta 6 and cyberpunk and why ours looks 2000s and we need to fix that and make it so the terrain and graphics are modernized like the Star destroyer interior”; and, of Astra’s ground switches, “Why are these switched off nothing should be switched off”. The question has five parts: what the best open worlds do that the eye reads as real; where our generated planets fall short of it, file by file; what the site’s own Star Destroyer interior does right; what a browser can and cannot do; and the order of work, lane by lane, that closes the gap.

This was read on 2026-12-16 against `main` at `7b1a1ae0da`, the open pull requests and the coordination issue ([#3001](https://github.com/tilakpatell/tilakpatell.com/issues/3001)) up to 15:20 UTC. It builds on six notes on the unmerged branch `claude/research-ships-in-other-games` and nine on `main` (listed under “Already researched elsewhere”), and does not repeat them. Two rulings of the same afternoon frame the plan. First, the planet-in-flight picture is rebuilt from scratch as a mesh engine ([#3001, 7774542949](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774542949); its design is [7774674478](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774674478)). Second, Astra’s worlds get geology baked ahead of time ([7774534663](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774534663)). Neither is redone here.

How far to trust it:
- Every frame time below is an estimate unless it says “measured”. No frame of this work has been drawn on a graphics chip.
- What GTA 6 does is known only from press write-ups of Digital Foundry’s videos and of Rockstar interviews.
- Fabian Bauer’s SIGGRAPH 2019 talk on Red Dead Redemption 2 is the one primary Rockstar source. It is cited by slide ([course page](https://advances.realtimerendering.com/s2019/index.htm)).
- Claims seen only in a search snippet, or from a fan or an outside artist, are left out.

## What makes GTA 6 and Cyberpunk read as real

These are ranked by what the eye notices first. The ranking is judgement; the facts under each item carry their source.

1. **Light in the shade.** Shade takes its colour from the sky and from lit surfaces near it, and corners darken.
   - Red Dead 2 lights the shade from a 32 × 32 grid of sky-irradiance probes stored as spherical harmonics. They are relit live for clear or overcast sky, at 0.22 ms on a PS4. Its volume’s ambient is “Sky light + indirect bounce light * AO” (slides 36, 66–68).
   - On GTA 6, Digital Foundry says: “You can’t get rid of Ray-tracing Global Illumination, it’s inherent to the way the game works” ([RockstarINTEL](https://rockstarintel.com/digital-foundry-reacts-to-gta-6-trailer-astonishing-detail-but-60fps-mode-unlikely)).
   - Cyberpunk 2077’s Overdrive mode replaced three things with one path tracer: a probe grid of indirect light (1.5 to 4 m), screen-space reflections and screen-space occlusion. It uses two bounces, because with one the rooms stayed too dark ([NVIDIA](https://www.nvidia.com/en-us/geforce/news/cyberpunk-2077-ray-tracing-overdrive-mode-interview/)).
   - Unreal’s Lumen shadows the sky’s light in its final gather ([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-global-illumination-and-reflections-in-unreal-engine)).
   - The 2000s look is the opposite: one flat ambient term, so shade is grey or black and objects float.
2. **Shadows at every scale.** Shadows are sharp at contact and softer away from it. Terrain and cloud cast long shadows, and small things cast shadows too.
   - Red Dead 2:
     - four sun cascades;
     - a terrain shadow marched across the height map, whose ray length sets the softness;
     - a blurred cloud shadow map (slides 34–35);
     - on PC, soft, long and grass shadows ([Shacknews](https://shacknews.com/article/115067/red-dead-redemption-2-pc-graphics-settings-guide)).
   - Unreal’s virtual shadow maps are 16k × 16k, stored in pages, with clipmaps from 64 cm to about 40 km and contact-hardening ([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine)).
   - Cyberpunk had about ten shadow-casting lights before ray tracing. Under path tracing, every loaded light casts one ([80.lv](https://80.lv/articles/interview-how-cyberpunk-2077-s-night-city-was-built-almost-entirely-by-hand/)).
   - On the base PS5, GTA 6 filters its shadow maps, “similar to Red Dead Redemption 2” ([LibertyCity, summarising Digital Foundry](https://libertycity.net/news/gta-6/8997-digital-foundry-analyzes-gta-6s-second.html)). The PS5 Pro adds ray-traced shadows ([Dexerto](https://www.dexerto.com/gta/gta-6-s-ps5-pro-upgrade-is-bigger-than-you-might-expect-3429387)).
3. **Air with depth.** Distance turns into layered, lit air with real cloud, not one fog colour over a painted dome.
   - Red Dead 2’s unified volumetrics:
     - a froxel grid of 160 × 88 × 64 over the first 160 m;
     - past it, a half-resolution march at one ray in four a frame, rebuilt over four frames;
     - clouds from a 32 km cloud map, with a height profile for each cloud type;
     - an 8 km fog map driven by weather and time of day;
     - a phase function with g = 0.8 for cloud and 0.9 for fog;
     - seven stages in all, about 2.6 ms on a PS4 (slides 9, 14–20, 28–31, 42–57).
   - Its sky is Bruneton’s precomputed scattering with Hillaire’s improvements, the earth’s shadow included (slides 61–63).
   - GTA 6’s storms roll across the map, and rain shows in the distance ([Game Informer](https://gameinformer.com/exclusive/2026/09/29/exclusive-grand-theft-auto-vi-features-tropical-storms-and-hurricanes)).
   - GTA V still used a dome and a ring of cloud textures in 2013 ([Courrèges](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/)).
4. **Materials that vary, wear and get wet.**
   - Cyberpunk puts a layered shader on almost every model ([Adobe Substance](https://www.adobe.com/products/substance3d/magazine/cyberpunk-2077-a-world-full-of-substance.html)):
     - shared tileable materials, blended by a sparse mask;
     - “microblends” that give the mask sharp edges;
     - overrides for weathering and wet.
   - The physics of wet (Lagarde, via [fxguide](https://www.fxguide.com/?p=43362)):
     - diffuse gets darker, and how much is not linear in albedo;
     - specular gets smoother and stronger, and colour more saturated;
     - porous, rough, dark surfaces wet the most;
     - puddles are flat mirrors with F0 about 0.02;
     - specular dries before the darkening does.

     One factor for every material is the older method.
   - GTA 6: “recently showered areas will remain wet on the ground and create persistent puddles once the storm passes” (Owen Shepherd, Rockstar, via [GamingBolt](https://gamingbolt.com/gta-6s-weather-system-includes-moving-storm-systems-dense-atmospherics-and-hurricanes)).
   - Red Dead 2 keeps a 2048² “mud map” of footprints and ruts, and uses it for parallax occlusion on the terrain ([imgeself](https://imgeself.github.io/posts/2020-06-19-graphics-study-rdr2)).
5. **Ground with real detail and things on it.**
   - Horizon Zero Dawn places all its nature on the GPU from density maps: 500+ asset types and 100,000+ objects, in about 250 µs. Its world data are 2D maps, “all generated, all paintable” ([GDC 2017](https://www.guerrilla-games.com/media/News/Files/GDC2017_VanMuijden_GPUBasedProceduralPlacementInHorizonZeroDawn.pdf)):
     - erosion wear, flow and deposition, cavity and water flow, at 0.5 m;
     - rock colour and lichen variance, at 1 m.
   - Unreal’s Nanite tessellation displaces landscapes at runtime ([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine)).
   - Ghost of Yōtei culls about a million trees, rocks and bushes to about 60,000 drawn, and tessellates terrain and snow ([PlayStation Blog](https://blog.playstation.com/?p=411201)).
   - Ghost of Tsushima draws its grass blade by blade on the GPU ([GDC 2021](https://gdcvault.com/play/1027214/contactUs)).
6. **One sun and sky drive everything.**
   - Red Dead 2 weights its sky ambient towards the sun or moon, and its reflection probe “Needs to match sky irradiance probes!” (slides 36, 70).
   - GTA V adapts exposure slowly, and faster from dark to bright than back ([Courrèges](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/)).
   - Light, shadow colour, haze and wetness change together, so dusk and noon are different pictures.
7. **Reflections that match the world.**
   - GTA V ([Courrèges, part 2](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study-part-2/)):
     - redraws a 128² cube map every frame;
     - draws planar reflections for water and mirrors;
     - draws headlights as lights, so wet roads mirror them.
   - Red Dead 2’s water mixes screen-space reflection, the probe, planar reflection and a height-map trace. A simplified march makes clouds show in it. It costs 0.19 ms on a PS4 (slides 71–72).
   - GTA 6 traces reflections on glass, mirrors and rivers, and uses screen-space reflection on large water (LibertyCity, above).
8. **A stable picture and a film.**
   - GTA V has a filmic tone curve with bloom before it, slow eye adaptation, and light lens distortion and chromatic aberration at the edges (Courrèges).
   - Red Dead 2 adds temporal anti-aliasing, motion blur and depth of field (imgeself).
   - GTA 6 renders at about 1440p internally, at 30 fps ([Pure Xbox](https://www.purexbox.com/news/2026/08/in-depth-gta-6-analysis-hints-at-potential-resolution-and-fps-targets-for-the-full-game)). Its realism comes from light and content, not pixel count.
   - What stops foliage and highlights fizzing is frame history. Unreal’s TSR builds detail over frames ([Epic](https://dev.epicgames.com/documentation/en-us/unreal-engine/temporal-super-resolution-in-unreal-engine)).
9. **Distance without pop-in.**
   - “NO POPPING!” is on Red Dead 2’s list of design goals (slide 9).
   - GTA V dithers between levels of detail, draws distant hills in one call and draws far lights as instanced quads: “All the little lights you see in the far distance are real” (Aaron Garbut, Rockstar, via Courrèges part 2).
10. **Life and motion.**
    - GTA 6 has over 33,000 unique people (Rob Nelson, Rockstar, to the Washington Post, via [GadgetReview](https://www.gadgetreview.com/gta-vi-has-33000-unique-npcs-and-rockstar-wants-every-one-to-feel-real)).
    - It has over 600,000 animations, against Red Dead 2’s 300,000 ([TechRadar, reporting the New York Times](https://techradar.com/gaming/rockstar-reveals-it-built-a-gta-6-team-that-focused-solely-on-creating-more-realistic-npcs-with-over-600-000-animations-twice-as-many-as-red-dead-redemption-2-had)).
    - Ghost of Tsushima’s wind is a simulation that moves everything ([GDC](https://gdcvault.com/play/1027350/Blowing-from-the-West-Simulating)).
    - A still world reads as a game.

**What it costs them.** Red Dead 2’s whole atmosphere, all seven stages, cost about 2.6 ms on a PS4 (slide 57, Rockstar’s measurement). It got there with half resolution, one ray in four, time slicing and frame history. “Scalable for low and high end platforms” was a design goal (slide 9). Weaker hardware got fewer samples, never fewer features. That is the site’s own rule (`docs/health/RULES.md:120`).

**What does not carry over.** Path tracing, ReSTIR, MegaLights, ray-traced indirect light and reflections, and DLSS all need hardware ray tracing or a vendor’s API. No browser has either (see “What the browser allows”).

## Why ours reads as from the 2000s

An earlier answer to the owner said most of the flatness comes from features that are switched off. That is part of it, not the whole.

Turning every switch on does move the ground a long way. On the wet world `u1:mw:0:2` ([#3177’s measure](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774539083), [its correction](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774567597)):
- land above 1 km goes from 47% to 20%, and above 3 km from 14% to 3.1%;
- that is close to Earth’s 28% and 5%, with the high ground gathered into belts and arcs;
- slopes over 15° go from 13% to 32.5%.

But three things stay the same whatever the switches say: the base shape has no erosion, the light in the shade is a guess and the materials are recoloured to constants.

**The bar, measured.** The first account’s orchestrator measured three pictures at 1,400 px, with luminance from 0 to 1 ([7774508180](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774508180)):

| picture | darkest 1% | median | brightest 1% | spread | fine detail |
| --- | --- | --- | --- | --- | --- |
| hangar (`docs/superpowers/evidence/astra-entry/hangar-4k.webp`) | 0.04 | 0.24 | 0.99 | 0.95 | 0.124 |
| deck (`docs/superpowers/evidence/astra-entry/deck-4k.webp`) | 0.01 | 0.12 | 0.87 | 0.86 | 0.060 |
| the owner’s ice world at 8 m (`pictures/owner-2026-12-16-ice-world-at-8m.jpg` on `claude/pictures-owner`) | **0.30** | 0.58 | 0.82 | **0.52** | **0.016** |

Its targets for daylight ground, at every level:
- shade below 0.06;
- a spread of at least 0.8;
- fine detail of at least 0.05, from 2 to 20 m;
- near objects within 10% of their hue, inside 100 m.

The owner judged Astra’s baseline, with nothing lifted:
- his picture was committed at 07:13 UTC (`2feefefd3f`);
- the fix that let any switch reach Astra on the site landed at 07:54 UTC (`202ed14acb`);
- `air` drew black until 11:01 UTC (`65cd5f8252`).

The gaps follow, most visible first. Each names the items of the ten above that it misses.

1. **The shade is a milky veil and never dark** (items 1, 3). The ice world’s darkest 1% is 0.30, against the hangar’s 0.04.
   - Sky light is one colour, scaled by the air table (`src/astra/terrain.js:1946-1953`). The “hemisphere” mixes that one colour with ground bounce by `dot(normal, up)` (`src/astra/groundlight.js:28-31`).
   - Bounce is a fixed share, `albedo*.057*max(0.,mu)*sun*shadow` (`terrain.js:1955`).
   - Occlusion is a guess from grain and macro normals, with a floor of 0.46 (`terrain.js:1943`). No point is ever more than about half shaded by what surrounds it.
   - The air tints near things. In the owner’s picture the Falcon and the crane read lavender-blue at about 30 m (7774508180, item 4).
2. **Built features are switched off for every visitor** (items 5, 9). The site’s list has eight names (`src/lib/space/astraSwitches.js:33`, the same at every level, `src/components/expanse/flight/hosted/levels.js:60-65`). Astra has seventeen (`src/astra/elevate.js:26`).
   - These are off:
     - `plates`: mountain belts, arcs and rifts;
     - `drainage`: river networks and their valleys;
     - `streams`: the drainage below that network;
     - `landforms`: craters by a size law, ice ridges and cracks, chaos, sastrugi, crevasses and maria; on dry worlds, beds, canyons and dry lakes;
     - `lava`: traced, cooling flows.
   - `streams` is cut into the CPU height only (`terrain.js:248`). Its shader twin “is not yet bound … so the picture does not draw streams yet” (`docs/stack/astra.md:21`). With no footprint gate, a sample costs 10 ms against 0.01 ms (#3177’s measure). #3157 brings both the gate and the twin.
   - `sea-spectrum`, `stars` and `cache` have nothing behind them: `elevated()` never reads them outside a comment. `variants` changes no picture.
   - On ice, the painted cracks and bands give way to real forms only under `landforms` (`docs/stack/astra.md:19`). With `relief` and `cover` on, an ice world “barely changes” at 2 km and 100 m ([7764690916](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7764690916)).
   - Three features outside Astra’s list are built and off:
     - the sun’s shadow on Astra’s ground (#3134, `HOSTED_SHADE`);
     - Astra’s depth, handed to the site (#3141, `host-depth`);
     - the near ground as the world’s own height (#3077, `true-ground`).
   - Two are built and never called:
     - the snow’s glints (`src/astra/snowlook.js`, imported only by its test);
     - the ground fields that put rock on crests, snow in hollows and wet in the lows (`src/astra/groundfields.js:57-60`, no caller outside its test).
   - What keeps them off is written down: “A change to the picture goes behind a switch until it has been shown” (`docs/stack/astra.md:30`), and “a generated kind’s ground switch stays off” while a checklist line fails (`docs/health/WORLD-GENERATION.md:10`).
3. **The shape is noise with no erosion** (item 5).
   - On a temperate world the base height is six octaves of value noise from one 512² texture, the finest a 345 m lattice.
   - `relief` adds fourteen octaves from 6 km down to 0.75 m (`src/astra/relief.js:1-5`).
   - Noise has no downstream: its valleys do not join and its ridges do not drain. That cannot be fixed one pixel at a time ([the bake’s design](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774534663)).
   - Picture: `docs/superpowers/evidence/astra-relief/relief-3up.jpg`. At 1.5 km it is one olive tone, beside a NASA photograph of dark wooded valleys between pale fields.
4. **Things float, and the hills cast no shadow at midday** (item 2).
   - “The ground of a hosted planet receives no shadow map” (`src/components/expanse/flight/arrive/keelShade.js:1`). The site’s leaves are drawn to depth only (`hosted/depth.js:28`), and Astra hands its frame over with the depth cleared (`hosted/hook.js:3-4`).
   - Relief shadows itself only when the sun is below about 56°, and the shadow fades out from about 44° (`terrain.js:1936-1940`: `mu<.83`, `smoothstep(.69,.83,mu)`).
   - Picture: the owner’s ice world, where the Falcon floats over a soft smear.
5. **The ground is painted** (item 4).
   - The six scans’ own colour is thrown away. `cvTint` keeps a tone ratio clamped to 0.17–2.6 and multiplies it by hand-picked constants (`src/astra/cover.js:268-279`).
   - The scans fade out as a pixel grows from 0.09 to 0.52 m of ground (`cover.js:284`). Past roughly 100 to 500 m, the ground is noise times constant colours.
   - Wet is one darkening and one cut in roughness, the same for every material (`terrain.js:1839`, `:1842`). A Lagarde-style film and rain ripples exist (`groundlight.js:1-2`, `:37-54`). But the ground has no memory of rain (#3173 adds one), and water does not pool where the ground’s shape would hold it.
   - The ground’s specular mirrors one sky colour or the ground bounce (`groundlight.js:34`). It does not mirror the sky’s gradient or what stands on the ground (item 7).
   - Pictures: `docs/superpowers/evidence/astra-cover/hosted-pair.jpg`, `docs/superpowers/evidence/astra-1to1/home-ground-Ultra.jpg`.
6. **The near ground is flat, blurred and swims** (items 5, 9).
   - Anisotropic filtering is capped at 4 (`src/astra/render.js:92`, `cover.js:504`). The device row gives 16 on High and Ultra (`src/lib/device.js:86-87`).
   - Low draws no parallax. `coverLevel` gives 0 steps at quality 0.6 and below (`cover.js:192`), and Low is 0.5 (`levels.js:61`).
   - Grass blades end at 30, 26 or 22 m, by level (`src/astra/grove.js:234-236`).
   - The near kilometre is a plane fitted again every frame ([terrain from the air](https://github.com/tilakpatell/tilakpatell.com/issues/2900#issuecomment-7765061886); `docs/superpowers/left/orbit-planets/astra-the-near-ground-moves-with-the-eye.md`):
     - a hill 200 m off swings 10 to 21 m as one flies past;
     - stones pop in and out between 80 and 150 m;
     - on the dive, relief grows out of a smooth sphere.
   - Picture: `docs/superpowers/evidence/astra-cover/grassland-three-up.jpg`.
7. **The picture crawls** (item 8).
   - Astra’s resolve has “No frame history” (`src/astra/resolve.js:1-3`).
   - A `'glsl'` world always gets the classic renderer (`src/runtime/backend.js:20-21`). None of the node chain’s passes run there, temporal anti-aliasing among them (`src/lib/three/light/post.js:109`, `:120`).
   - The flown Star Destroyer measured 27 to 42% shimmer, against a line of 25% ([#3015](https://github.com/tilakpatell/tilakpatell.com/pull/3015)).
   - Small crater rims shimmer when they are a few pixels across (#3108).
8. **Two lighting models in one frame** (items 1, 8).
   - The flight still has `THREE.Fog` and a `HemisphereLight` (`src/components/expanse/flight/scene.js:165-168`), and the house look (`module.js:318`).
   - Astra’s rocks and trees light themselves with hemisphere lights and three’s fog (`src/astra/rocks.js:303`, `grove.js:284-286`).
   - The site’s meshes are tone-mapped through three’s ACES in Astra’s hook (`render.js:294`), while Astra applies its own film (`src/astra/cloudpass.js:12-13`).
   - The rules forbid all of this (`docs/health/RULES.md:114`, `docs/health/GRAPHICS.md:29`). The flight is still “Waiting for a route” to the one picture (`docs/superpowers/HANDOFF-one-picture.md:33`).
9. **Lower levels drop features** (every item). The video presets still turn these off:
   - on Low: anti-aliasing (`src/lib/video.js:56`), shadows (`:58`), cloud shadows (`:61`), indirect light (`:62`), bloom (`:68`) and anisotropy (`:76`);
   - on Low and Mid: contact shadows (`:60`) and volumetric light (`:64`);
   - below Ultra: lens flare and god rays (`:69-70`).

   That breaks the rule that a level is made to run “never by leaving the feature out” (`RULES.md:120-121`).

## What the Star Destroyer interior does right, and how to carry it

The interior (`src/runtime/imperial/`) is a closed set: every source of light is in frame and every surface is authored. The table gives what it does, measured or read from the code, and where each thing carries over.

| what the interior does | where | on the ground | in space |
| --- | --- | --- | --- |
| **Real darks.** GTAO in every corner (16 samples at half size on Ultra, 6 at a third on Low), on top of occlusion written into its shaders | `picture.js:57-60`, `:109` | The new engine’s mesh writes depth and normals, so the flight’s GTAO (`GROUND_AO`, `src/components/expanse/flight/lightRules.js:179`) reaches the ground. Sky visibility from horizon angles replaces the 0.46 floor | Baked occlusion on hulls (`src/lib/three/light/aoBake.js`) |
| **Light from fittings in frame.** Two 2.6 × 65.3 m area lights at power 15, and a key through the launch aperture | `hangar.js:40-43`, `:91` | One sun, with sky light from the real atmosphere by direction; the lamps of towns and cities as lights | The star as the one key; engines light the hull (landed) |
| **It reflects its own lamps.** A half-float environment of its ceiling strips, and a planar mirror floor up to 3,072 px | `hangar.js:68-82`, `:524-527` | Ground, ice and wet specular mirror the sky and what stands near, not one colour (`groundlight.js:34`); the sea reflects its sky (#3183) | Hulls mirror a captured sky (#2887, landed) |
| **Scanned surfaces with wear.** A 4K metal scan and a wear map, projected in world metres from three sides, drive colour, roughness and micro-normals | `hangar.js:395-451` | Keep the scans’ own colour and roughness (`cover.js:268-279`); project cliffs from three sides; carry each layer’s measured mean past where the scans stop | Macro paint tone and wear (#2740, #2742, drafts) |
| **Density.** 3.1 million triangles in the hangar; 888 draws and 3,175k triangles on the flight line | `docs/superpowers/evidence/destroyer-decks-picture/README.md` | Stones at every distance (#3159), grass past 30 m, debris, the forest’s crowns from 2 km (#3148) | Greebles at the sizes that tell scale |
| **Lit air.** Lamp beams, haze and motes | `picture.js:113-118` | Shafts under cloud (#3104), the measured haze (#3101), ground fog (landed) | None: vacuum has no air (`GRAPHICS.md:37`) |
| **One film, dark and contrasty.** One exposure; bloom only on what is hotter than white | `picture.js:1-7` | One film for the flight’s whole frame | The universe map is on the one picture (`src/components/universe/scene.js:488`) |

The interior has no frame history either, and its metal’s anisotropy is also 4 (`hangar.js:397`). Its look comes from light, darks, reflections and density, not from sharper filtering. Picture: `docs/superpowers/evidence/destroyer-decks-picture/sheet-new-ultra.jpg`.

## What the browser allows

Astra’s ground and the flight are `'glsl'` worlds on three’s classic WebGL 2 renderer (`src/components/expanse/flight/module.js:205`, `src/runtime/backend.js:20-21`).
- The node chain has indirect light, screen-space reflection, temporal anti-aliasing and upscalers (`src/lib/three/light/passes.js:78-94`). These reach only node worlds.
- SSR and TRAA run only on WebGPU (`post.js:120`).
- three is pinned at `^0.186.1` (`package.json:59`).

**Scaling the estimates.** A full-screen pass that costs *t* on the RTX 5090 at 4K costs about 9× to 20× *t* on an Apple M2 or M3 at its own resolution ([NVIDIA](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/), [Apple](https://support.apple.com/en-us/111867)):
- the low end applies when bandwidth limits the pass: 1,792 against 100 GB/s;
- the high end applies when arithmetic does: 104.8 against about 3.6 TFLOPS for the M2.

Ultra targets at least 3,840 px on the long edge (`docs/architecture/graphics.md:46`). So a MacBook Air at Ultra draws about 9.6 megapixels, more than 4K.

The only measured cost of the new engine so far is on a processor: 6 to 9 µs a height sample, and 2 to 9 ms for a 33² chunk (7774674478).

**Feasible now** (three r186, classic renderer, already in the repository):

| technique | here today | 5090, 4K (est.) | M2/M3 (est.) | for |
| --- | --- | --- | --- | --- |
| GTAO on a ground that writes depth | `GTAOPass` in the flight (`lightRules.js:179`) and the Destroyer | 0.1–0.2 ms at half size | 1–4 ms | contact shade under everything on the ground |
| Sun shadow maps with contact-hardening | #2843 landed; #3156 draft | not established | not established | grounding; soft far, sharp near |
| Terrain self-shadow and sky visibility from the height field | Astra marches its own height already (`terrain.js:1598-1612`) | not established | not established | long shadows at every sun height; real darks |
| Precomputed atmosphere (transmittance, multiple scattering, sky view, aerial perspective) | Astra’s air tables; Hillaire’s tables in #3182’s plan | not established | not established | sky light by direction; near things keep their colour |
| 16× anisotropic filtering | in the device row (`device.js:86-87`); Astra caps it at 4 | not measured | not measured | sharp ground at a glancing angle |
| KTX2 / Basis textures | `src/lib/three/ktx2.js`, used for the galaxy surface | less bandwidth | about 4× less memory than WebP decoded to RGBA8 ([McCurdy](https://www.donmccurdy.com/2024/02/11/web-texture-formats/)) | native 4K–8K scans on a 16 GB Mac |
| Frame history with Playdead’s clip | in Astra’s cloud pass (`cloudpass.js:1-17`) | — | — | the start of a temporal resolve |

**With work:**

| technique | what it takes | 5090, 4K (est.) | M2/M3 (est.) | for |
| --- | --- | --- | --- | --- |
| Temporal anti-aliasing on the classic path | a jittered projection and a resolve, built from the cloud pass’s clip; a decision reversing `resolve.js:1-3` | about 0.1 ms | 1–2 ms | no crawl on fine relief, highlights or panel lines |
| Temporal or spatial upscale | TAAU and FSR1 exist only in the node chain (`post.js:51-65`); FSR1 is under 0.4 ms at 4K on an RX 6800 XT or RTX 3080 ([AMD](https://gpuopen.com/fidelityfx-superresolution/)) | 0.1–0.2 ms | 1–2 ms; at a scale of 0.5 it saves about three quarters of the shading | Macs at Ultra |
| Screen-space reflection | three ships a classic `SSRPass`; the node one is WebGPU-only | 0.5–1.5 ms | 1–3 ms | wet ground, ice, deck plate |
| Indirect light in screen space (SSGI) | node-only, so the flight would have to move to the node renderer | 1–3 ms at the Ultra preset | the Ultra preset is impractical; its Low preset at half size, 0.3–2 ms | interiors more than open ground |
| Baked lightmaps and probes | offline on the 5090, or three r187’s `LightMapper` (released 30 Oct 2026, [notes](https://github.com/mrdoob/three.js/releases/tag/r187)) after an upgrade | about 0 at runtime | about 0 at runtime | the Destroyer’s rooms, stations, hangars |
| Software virtual texturing | an indirection texture, a page atlas and a feedback pass | under 0.5 ms (Battlefield 3 spent 0.2–0.5 ms on a PS3, [EA](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc12-terrain-in-battlefield3.pdf)) | 1–3 ms | the 300 m–3 km band |
| Mesh levels of detail | meshoptimizer, used offline today (`scripts/astra-rocks.mjs`) | cluster culling 0.1–0.5 ms | 1–3 ms | hero hulls, rocks and plants with no pop |

**Not possible in a browser in December 2026:**

- **Hardware ray tracing.** So there is no path tracing (Cyberpunk’s Overdrive), no ReSTIR, no MegaLights and no ray-traced light or reflections as in GTA 6.
  - WebGPU’s acceleration structures are an open proposal ([gpuweb#11054](https://github.com/gpuweb/gpuweb/pull/11054)). The ray-tracing hardware in the M3 and the 5090 cannot be reached from a page.
  - What stands in: Astra’s own march against its height function, which is already a ray tracer for the ground; bakes on the 5090; screen-space passes and probes; and a BVH traced in a shader ([what a browser can trace](2026-12-14-what-a-browser-can-trace.md)).
- **DLSS**, frame generation and ray reconstruction: they need a vendor’s API. What stands in: our own temporal anti-aliasing and upscaling.
- **Hardware sparse textures** ([gpuweb#455](https://github.com/gpuweb/gpuweb/issues/455)). What stands in: software virtual texturing.
- **Nanite as Epic ships it.** Browser versions are experiments: [nanite-webgpu](https://github.com/Scthe/nanite-webgpu) has no 64-bit atomics and runs on Chrome only. What stands in: the new engine’s geomorphing quadtree.

## The plan

Two tracks run side by side.
- **The old path** is Astra’s per-pixel march in the hosted flight. Under the owner’s rebuild ruling it gets every built feature turned on, and the fixes that also serve the new engine, and nothing more.
- **The new engine** is where the modern picture is built. It replaces the old path once it beats it at the same cameras, at every level (7774542949).

The stages are a landing order; lanes work on several at once.

Every pull request that changes the picture is held to three things:
- the bar’s numbers (above);
- a photograph of the same kind of ground (the judge, `docs/superpowers/evidence/astra-judge/README.md`);
- a before-and-after pair at Ultra 3,840 × 2,160 and at Low, on the owner’s RTX 5090.

There is no runner on an M-chip Mac. Frame times on one are owed, and are asked of the owner.

**What goes first, and why.**
- **Stage 1** goes first for three reasons: the owner has ruled it; it is already built and changes mountains, craters, rivers and grounding at once for every visitor; and the new engine needs a fair “old” to beat.
- **Stage 2** comes next because the eye reads light before texture. The biggest measured gaps are the darks and the spread, and on a mesh ground the site’s existing occlusion and shadow passes work with nothing new invented.

**Stage 1. Everything built goes on, and the old column is measured (today).**
- **Switches.** #3157 first: `streams`’ footprint gate and shader twin. Then #3177: every name in `ELEVATIONS` on at every level, at ground version 12. Owners: forest, rivers and coasts (`…BGJc`); every switch on (`…1SW4`); the Astra coordinator (`…AxaM`), who holds `astraSwitches.js`.
- **The ground takes the sun’s shadow.** Owners: ground lighting (`…DPEe`), the coordinator and terrain from the air (`…CAdL`).
  - #3134 (`HOSTED_SHADE`, ready) goes on now.
  - #3141 (`host-depth`), with #3145’s receiver, replaces it once that pass exists. The two are never on together.
  - #3077 (`true-ground`, ready) goes on.
  - #3156 (contact-hardening) is brought to ready.
- **Code that is built but never called gets called.** The cover’s snow layer calls the snow’s glints, and the cover reads the ground fields’ rock, snow and wet shares. Owners: ground up close (`…F6Mg`, who owns `cover.js`) and snow and weather (`…DDCe`), with the terrain lead (`…DtWW`) reviewing.
- **Two one-line fixes,** both on every level:
  - anisotropy at the chip’s maximum, up to 16 (`render.js:92` for the coordinator; `cover.js:504` for ground up close);
  - at least one parallax step on Low (`cover.js:192`, ground up close).

  The same pull request puts `docs/stack/astra.md:19` right. The page says Low draws 1024 px with one tap; the code gives Low 2048 px and four taps (`cover.js:192` at quality 0.5).
- **The measure.** The bar’s table becomes a tested script (#3182, air and light, `…2bEh`). It runs over main and over this stage. Desktop runs 49823172291, 49823415486 and 49824059962 are the old column.
- **A decision,** for both orchestrators and the coordinator:
  - A built feature goes on for every visitor when it lands green. Its pictures follow, and a fault found is fixed, not switched off.
  - This amends `docs/stack/astra.md:30` and `docs/health/WORLD-GENERATION.md:10` to fit the owner’s “nothing should be switched off” and his ruling of 2026-12-15 that features land before their desktop pictures.
  - The one exception is the new engine’s switch: a replacement goes in when it beats the old.

**Stage 2. Light in the shade, on the new engine from its first picture.**
- **The engine is drawn** (#3189’s next slices; the engine lead, `…26Cx`). The mesh writes depth and normals into the flight’s frame, so `GROUND_AO` and the sun’s shadow reach the ground.
- **Sky light from the air** (air and light, `…2bEh`):
  - Hillaire’s transmittance, multiple-scattering, sky-view and aerial-perspective tables;
  - sky irradiance in spherical harmonics, so the shade takes the sky’s colour by direction;
  - the sun’s colour at the ground.

  With these, near things keep their hue.
- **Shadows at every sun height.** Owners: air and light with ground lighting (`…DPEe`); the second account’s shadows lane for every object’s shadow.
  - A horizon map per chunk, made in the worker from the chunk’s heights, gives terrain shadow and sky visibility from the same angles. It replaces the 0.46 floor.
  - Sun cascades with contact-hardening on the mesh.
- **The old path takes fixes only.** From air and sky (`…CeW8`): the measured haze (#3101) and one air for what the host draws (#3097).

**Stage 3. Materials that are layered, worn and wet.**
- **The ground’s look is the engine’s fragment stage,** `groundSurface(in) → PBR` (ground layers, `…47tU`). It:
  - keeps the scans’ own colour and roughness;
  - projects cliffs from three sides;
  - puts strata on cliffs (`cliffbands.js`);
  - lays snow by the ground’s shape (`snowlie.js`).

  Ground up close (`…F6Mg`) carries each layer’s measured mean colour and roughness to every distance. Biomes (`…EXGr`) and climate and biomes (`…24QZ`) give scan sets by biome: mud, gravel, lichen rock, firn and ice, wet sand.
- **Wet, by Lagarde.** Porosity, non-linear darkening, specular that dries first, pools in the height maps’ lows and rain remembered (#3173, snow and weather; `groundstate.js`, ground layers).
- **Compressed tiers,** so native 4K–8K scans fit (`docs/superpowers/left/orbit-planets/astra-cover-native-4k-layers-need-compressed-tiers.md`). Owner: ground up close, or a new lane.
- **Reflections that match.** The ground’s, ice’s and wet specular read the sky tables and what is around them (environment and reflections, `…D4UH`, with air and light). The sea comes from a measured spectrum (#3183, water, `…2tZF`).

**Stage 4. Shape with a cause.** This is running now, and it lands through the engine’s `heightFn`.
- **Geology baked per world** (#3180, baked geology, `…3xgp`): plates, volcanism and stream-power erosion, read alike by the engine and by `terrainHeight`.
  - The terrain lead (`…DtWW`) owns the hook in `terrainHeight` and `trHeight`, and keeps the runtime forms riding on top.
  - Gullies only where the ground falls (#3158).
- **The four terrain lanes under the lead:**
  - ice and rock (`…BxBE`): glaciers (#3096), broken ice (#3143);
  - desert and lava (`…Ej7V`): strata (#3129), lava fields (#3133), yardangs (#3161), dry washes (#3152);
  - forest, rivers and coasts (`…BGJc`): #3157, then lakes and floodplains;
  - terrain from the air (`…CAdL`): the audit from 100 m to 10 km (#3108).
- **Climate as fields** (#3184, `…24QZ`), so a range dries the land behind it and the layers and plants follow.
- **One world per seed,** with its hashes pinned (`claude/one-world-per-seed`).

**Stage 5. A stable picture and one film.**
- **Temporal anti-aliasing on the classic path,** for the engine’s ground and the flight’s frame. It is built from the cloud pass’s clip, with specular anti-aliasing that widens roughness where normals average out.
  - Owner: the anti-aliasing lane of #3015, or a new lane if that lane keeps to the Destroyer.
  - A decision record reverses `resolve.js:1-3`’s no-history rule.
  - Check the patent on LEAN mapping ([US9684975B2](https://patents.google.com/patent/US9684975)) before choosing the method.
- **An upscale for Macs at Ultra,** so the ground is drawn at about half scale and rebuilt. Owner: a new lane.
- **The flight joins the one picture.** The new engine is the generated planets’ route (`HANDOFF-one-picture.md:33`). The flight’s fog and hemisphere light go, and so do the rocks’ and trees’ hemisphere lights and fog, leaving one film for the frame. Owners: the coordinator and the engine lead, with air and light for the film.

**Stage 6. Density and life.**
- **Plants and stones,** placed by the climate and ground fields as Horizon places by its maps. Owners: biomes (`…EXGr`) with climate and biomes.
  - grass blades past 30 m that widen with distance;
  - stones at every distance (#3159);
  - the forest from 2 km (#3148).
- **One wind field** for grass, trees, snow, dust and cloud. Owner: a new lane, or snow and weather.
- **Weather that passes over:** the storm front (#3188), lightning (#3166), diamond dust (#3169). Owners: snow and weather, and air and sky.
- **Cities:** real high-resolution buildings round the visitor (the owner, 14:15 UTC), and the city in the ground (#3124, #3147). Owner: Cities on Astra (`…DD9f`).

**Stage 7. Space and interiors, once the owner lifts his 15:05 stop on work that is not terrain.**
- **Every level the same picture.** The video rows of gap 9 become fewer samples, never fewer features. Owner: a new lane; [what Low and Mid leave out](2026-12-14-what-low-and-mid-leave-out.md) lists the rows.
- **Ships:** macro paint tone (#2740, #2742), specular anti-aliasing and the shimmer fixes (#3015), and navigation lights. Owners: the ship-light lead (`…CprU`) and the anti-aliasing lane.
- **Reflections in space:** screen-space reflection on the map at High and Ultra, and probes for rooms. Owner: environment and reflections.
- **Interiors:** baked indirect light for the Destroyer’s rooms, offline on the 5090 or with `LightMapper`. Owner: a new lane. The upgrade to three r187 that `LightMapper` needs is a new lane of its own.
- **Every ship’s shadow.** Owner: the second account’s shadows lane.

## Already researched elsewhere

On `main`:
- [The high-definition audit](2026-12-13-high-definition-audit.md): the five causes of the old look; the first fixes have landed.
- [How space games light space](2026-12-13-how-space-games-light-space.md) and [how a ship takes space light](2026-12-16-how-a-ship-takes-space-light.md): hulls, the environment, paint against metal.
- [A planet’s surface against the photoreal list](2026-12-14-a-planets-surface-against-the-photoreal-list.md): superseded since Astra hosts the generated planets.
- [What Low and Mid leave out](2026-12-14-what-low-and-mid-leave-out.md): the video rows of gap 9.
- [What a browser can trace](2026-12-14-what-a-browser-can-trace.md): no hardware ray tracing; use screen space and analytic shapes, and a BVH last.
- [Terrain with a cause](2026-12-16-terrain-with-cause.md): no library adopted; what to learn, per pixel and per bake.
- [Terrain from the air, from scratch against the current](2026-12-16-terrain-from-the-air-from-scratch-against-the-current.md): the three rules that make the ground swim.
- [Cities and the planet-wide city](2026-12-16-cities-and-the-planet-wide-city.md), [generating a city and drawing it at scale](2026-12-16-generating-a-city-and-drawing-it-at-scale.md), and [streaming, baking and wave function collapse](2026-12-16-streaming-baking-and-wave-function-collapse-for-a-planet-of-city.md).
- [WebGPU, WASM and engines](2026-10-13-webgpu-wasm-and-engines.md) and [beyond WebGL](2026-10-06-beyond-webgl-webgpu-and-living-worlds.md), not reread for this note.
- The decision [ice and rock ground is made by causes, not a new noise](../decisions/2026-12-16-ice-and-rock-ground-is-made-by-causes-not-a-new-noise.md), and the standard, [`GRAPHICS.md`](../health/GRAPHICS.md).

On the unmerged branch `claude/research-ships-in-other-games`, under `research/`:
- terrain in photoreal games: scanned layers, displacement, anti-tiling, scatter;
- weather in photoreal games: one wind, ground that answers the weather, wet surfaces;
- terrain generation for planets and cities: lanes A–L, superseded on `main` by the terrain notes and the decision above;
- streaming terrain and cities: bake a macro shell and generate the rest, with 3D Tiles only for hero districts;
- ships in other games: why a hull reads flat grey;
- cities and the planet-wide city.

On the coordination issue:
- the bar ([7774508180](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774508180));
- the bake’s design ([7774534663](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774534663));
- the engine’s design ([7774674478](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774674478));
- every switch, measured ([7774539083](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7774539083)).

## What could not be established

- A frame time on any graphics chip for any of this. Every frame cited was drawn in software, and the estimates in the browser section are scaled from published timings.
- Whether the flight’s GTAO pass touches Astra’s ground today. Astra hands over a cleared depth, so probably not.
- A written reason why `plates` and `lava` were left off for visitors, beyond the general rule.
- About GTA 6:
  - Digital Foundry’s videos themselves;
  - whether its indirect light is per pixel or probe-based, and how many bounces it takes;
  - how it renders cloud;
  - how Rockstar authors terrain, rock and erosion.
- Cyberpunk’s own wet-surface model, and what its paywalled GDC 2022 talk says.
- Whether Safari on macOS exposes `timestamp-query`, which decides whether a Mac reaches the faster render paths (`src/lib/gpuProbe.js:8-14`).
