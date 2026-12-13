# The whole site, audited for how it looks: why it reads as an old web game, and the lanes that change it

Date: 2026-12-13. The owner’s ask: “audit everything in the site to understand how we can change this from looking like a … web game in the 2010s to making it like really good on the web and high def.” This note is what the site draws today, seen in a browser and read in the code, what makes it read as dated, and the lanes the work was cut into. Each lane is a session and a pull request of its own; a lane writes what it landed in its area’s record and takes its line out of the hand-off it names.

## How it was looked at

- **In a browser.** `npm run build`, `vite preview`, then Playwright’s Chromium (`--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --enable-webgl`) at 1440 × 900, with `tp-intro` set to `1`, `tp-start` to `"universe"` and `tp-quality` to `high`, each route left 60 to 75 s to settle: `/`, `/home`, `/projects`, `/universe`, `/albuquerque`, `/cybertron`, `/c-137`, `/scranton` and the rest of the worlds. The container has no graphics chip, so every picture is SwiftShader’s: what is drawn is the same anywhere, how fast is not, and nothing here is a frame time. The galaxy, its surfaces and the Caribbean refuse software WebGL (the card that asks for a graphics chip), and the Road was still tuning itself to the screen after 99 s; those were read in the code and their committed evidence instead.
- **In the code.** Four readings, one a slice, every claim with its file and line: the render pipeline (`src/lib/three/`, `src/runtime/`, `src/lib/device.js`, `src/lib/stage3d.js`), space (`src/components/universe/`, `src/components/expanse/`, the galaxy’s bodies), the worlds on the ground (each folder under `src/components/` but Battlefront and the tributes) and the 2D shell and HUDs (`src/index.css`, `src/components/universe/*.css`, `src/runtime/hud/`).

## The short answer

The renderer is not what dates the site. A desktop with a graphics chip is already given eight samples, a drawing sharper than its screen, 4,096 px shadow maps, half-float targets, a careful bloom and the Neutral tone mapper (`src/lib/device.js`, `BUDGETS`). The best of the pipeline (ambient occlusion, screen-space light, cascades, temporal anti-aliasing: `src/lib/three/light/`) reaches four places only: the universe map, the galaxy, the galaxy’s surfaces and Battlefront. What reads as a browser game of 2012 is five things, in the order they cost the picture:

1. **Shade has no form.** The house shade replaces a shaded pixel with its colour times the shadow colour (`src/lib/three/house.js`, `src/lib/three/houseNodes.js`), and the house material is Lambert. In shade a normal map, an occlusion map, the sky’s light and every highlight vanish, so a scanned world reads as painted wherever the sun is not. It is the largest single cause of the flat look, and it is a choice of the house style ([the decision](../decisions/2026-12-06-the-house-style.md)).
2. **Most worlds have no contact with their ground.** Off the lit node chain nothing has ambient occlusion: the classic chain has no such pass (`src/runtime/webgl.js`), and neither has `createStage` (`src/lib/stage3d.js`), which about fifty scenes are drawn through. Shadow maps are off in all twelve of Middle-earth’s towns, in Albuquerque, in the Citadel and in the planet flight. A car, a house and a person stand on their street without a shadow under them.
3. **The sky does not light anything.** Seventeen sites take three’s `RoomEnvironment` (a studio room) for their reflections, and five worlds have no environment at all; the shared HDRIs are three interiors at 512 × 256. Metal and glass read flat grey.
4. **The models are albedo only.** Fifteen of the Meshy scripts ask for `enable_pbr: false`. With a normal map: Albuquerque 0 of 31 models, Middle-earth 0 of 29, C-137 0 of 142, the shared people 0 of 14. Close up they read as plasticine. In space, a generated planet wears a 512 × 256 map from orbit (`src/lib/land/flight/orbitMapSize.js`), the home stations (the first thing a visitor sees) are 91 primitives with six-sided rods (`src/components/universe/stations.js`), and the capital ships that fill the screen at the gate carry 256 px maps.
5. **Sharpness is spent and never earned back.** The runtime’s pace steps the canvas down to half and cannot climb (`createPace({ climb: false })`, `src/runtime/index.js`); `createStage` drops a scene from two pixels a point straight to one after one slow window and nothing returns; the calibration only walks downward across visits. One hitch while a world streams in can halve its resolution for the rest of the visit. The shared classic chain’s composer target has no samples, so the Death Star’s inside loses all anti-aliasing exactly when its bloom is on, and the map and the galaxy draw a retina screen with none.

The classic pages are in good order: two faces, a type scale with presence, restrained elevation, tested contrast. What dates the 2D side is the first screen (a starfield of eight dots tiled every 420 px and a flat CSS disc for a planet, `src/index.css`, `src/components/launch/launch.css`), the HUDs’ small mono capitals on bordered boxes with glows (48 glow shadows and 28 scanline or hazard patterns in the universe’s sheets; type under the kit’s own 0.7 rem floor at `src/runtime/hud/cluster.css` and in `src/components/universe/navmap.css`), and loading veils whose title is 18 px.

## What was seen, a route at a time

| the route | what the picture shows |
| --- | --- |
| `/home`, `/projects` | Clean and current. Nothing to mend but the ornaments (the saber scroll bar’s metal hilt, the portrait’s targeting brackets) and photographs too small for a 2× screen. |
| `/` while it loads | The chart of the universe is handsome; the title under it is small against it. |
| `/universe` from above | A small sun whose rays read as a drawn sprite, worlds as specks, a belt of brown lumps, and most of the frame empty. Nothing has scale. |
| `/albuquerque` | A toy town: flat-coloured boxes, bubble trees, a ground of one blotched colour, and not one cast shadow. The plainest case of the old look. |
| `/cybertron` | Box towers with lines of light. Audited on 2026-12-06 and mended in six lanes since; left out of this round. |
| `/c-137` | A white, blown-out sky; a lawn of one flat green; the house’s painted maps smeared close up; six HUD buttons stacked down the right edge. |
| `/scranton` | A scanned room with no occlusion in its corners and nobody’s feet on the floor; the figure’s arms stand off its sides. |

## What is already good, and is left alone

The bloom, the half-float targets, the tone mapper, the tier’s anisotropy, the supersampling on a plain monitor, the WebGPU dynamic resolution, the lit node chain itself; the map’s sky and sun (noise cubemaps coloured each frame, live star sprites, a blue-noise dither, an occluded flare); the ship’s light in space; the galaxy’s surfaces on High and Ultra; the Caribbean; the Avengers’ compound; Earth; the Red Book. The tributes (Dot Matrix, the 64, the block game) draw as their hardware did. Battlefront is `bf2-web`’s.

## The lanes

A lane is one session, one branch and one pull request, and edits only the files it is given. The first wave’s lanes share no file. The second wave takes what the first lands into the worlds, and starts when the first has merged.

### The first wave

| the lane | what it changes | its files |
| --- | --- | --- |
| **A stage keeps its sharpness and its corners** | `createStage`’s ladder softened (a warm-up, a first rung of 0.85 and not straight to 1, anti-aliasing kept when bloom is shed, a climb back after clean windows, the cap of 1.75 raised to 2 on Ultra); ambient occlusion (three’s `GTAOPass` at half size, High and Ultra, a scene’s choice, shed first), SMAA where the target has no samples, and a static dither on the output | `src/lib/stage3d.js` and what it needs beside it |
| **The runtime’s classic chain** | a multisampled half-float target for the shared composer; `smaa` and `ao` kinds in the chain’s vocabulary; the dither; the runtime’s pace allowed to climb back, with a floor of 0.67 | `src/runtime/webgl.js`, `src/runtime/index.js`, `src/runtime/quality.js`, `src/lib/three/pace.js`, `src/lib/three/finish.js` |
| **Form in the shade** | the shadow colour tints the light a shaded pixel still takes (its normal map, its occlusion, the sky’s) instead of replacing it; a standard variant of `house.material()`; a new decision beside the house style’s, the Lean statement, both twins at parity | `src/lib/three/house.js`, `src/lib/three/houseNodes.js`, `proofs/` |
| **Albuquerque, and the sky as a light** | a helper in `src/lib/three/` that bakes a world’s own sky to an environment (the galaxy surface’s way, lifted), in place of `RoomEnvironment`; sun shadows on High and Ultra with the baked floor kept under them for Mid and Low; a finish for its albedo-only buildings and cast (relief and a roughness that varies); ground and trees that read as a place | `src/components/albuquerque/`, a new file under `src/lib/three/` |
| **Generated worlds from orbit** | the orbit map at 1,024 × 512 on High and Ultra; the family shader’s own octaves under the map in colour and relief; a highlight on ice and wet ground | `src/lib/land/flight/orbitMapSize.js`, `src/components/universe/budget.js`, `src/components/galaxy/bodySkin.js`, `src/components/galaxy/bodies.js`, `src/components/galaxy/bodyShaders.js` and its node twin |
| **The home worlds’ air and faces** | Rayleigh and Mie in the ray-marched air (a thin blue limb, an orange terminator) on Mid and up; roughness and a sea’s glint on the fandom planets, their relief brought back toward 1, a detail normal near; `bigSign` in the house’s face with a thin lit edge | `src/lib/three/atmosphere.js` and its node twin, `src/components/universe/planets.js`, `src/components/universe/planetShading.js` |
| **The home stations as models** | the stations of the home system made as models (30 to 60 thousand triangles, 2K maps with `-sm` copies, baked occlusion), generated ahead, committed and credited, the code builds kept for Low; `holoTile` in the house’s face | `src/components/universe/stations.js`, `src/components/universe/kit.js`, `public/models/universe/stations/` |
| **The 2D side** | first the HUDs (type tokens with a floor of 12 px, the sans for words and mono for numbers, one glass from `--glass`, the glows off bars and pips, every line under the kit’s own floors mended), then the front door (a sky that does not repeat and a planet with air for the welcome, the loading veil’s title at display size, Archivo preloaded with a matched fallback, a dark `theme-color` under the cover) | `src/runtime/hud/*.css`, `src/components/universe/{hud,universe,navmap}.css`; then `src/index.css`’s welcome sky, `src/components/launch/`, `src/components/worlds/loadingVeil.css`, `index.html` |

### The second wave

Each takes the first wave’s helpers (the stage’s occlusion, the sky as a light, the form in shade) into worlds, a world a lane: Middle-earth’s towns and the Shire (sun shadows on High and Ultra, the sky’s light, occlusion, the Shire’s grass and fog); Hogwarts’ grounds (occlusion on High, the sky’s light, a far cascade so the castle is shadowed, away from Hogsmeade’s iron, which is pull request #1996’s); Scranton and the Avengers’ compound (occlusion and the sky’s light indoors and out).

### Left for the owner’s word, and not started

- **Auto has no middle.** A chip scoring 50 or more is given Ultra and anything under it Low (`src/lib/device.js`, `AUTO_BY_SCORE`), so a middling chip pays for Ultra in resolution, the blurriest coin, and a 740M draws with no anti-aliasing, no shadows and anisotropy 1. A High band (50 to 279) and a kinder Low are each a few lines, and each reverses a thing the owner said on 2026-10-13 (“a weak chip is Low”): his to say.
- **Maps over 2K.** The fandom planets’ 4,096 px maps are Ultra’s alone, by the texture rule (“2K at most on desktop”). Wearing them on High is one line and breaks the rule.
- **The casts made again with PBR.** Asking Meshy for `enable_pbr: true` across Albuquerque’s, Middle-earth’s and C-137’s casts is about two hundred generations: the owner’s credits to spend. The first wave’s Albuquerque lane gives the models it has a finish in the page instead, and says what that bought.
- **C-137 and the Curve.** Their files are pull request #1964’s. The Citadel’s set wants ink and shadows once it merges.
- **A real chip.** Nothing here was seen on a graphics chip. Every lane gates what costs a frame to High and Ultra and leaves it for the pace to shed; the frame times on the owner’s desktop (`scripts/perf-probe.mjs`) are owed for each.
- **The scroll’s hard cut between themes**, the nav’s ten things at its widest, the skins’ rivets and hazard stripes on the map’s menu ([the decision](../decisions/2026-12-07-the-universe-wears-a-character.md)) and photographs made larger: found, written here, not in this round.

## What the site should take from it

Three things account for most of the gap, and each is shared, so one change lifts many worlds: light that keeps its form in shade, occlusion and shadow under everything that stands, and the sky as the light. After those the gap is the models, which is bytes and credits and wants the owner’s say. The renderer’s settings want little but to stop throwing sharpness away.
