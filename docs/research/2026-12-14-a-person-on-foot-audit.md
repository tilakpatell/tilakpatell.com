# A person on foot in the Universe: why the figure reads as a game asset, and the order it is mended in

Date: 2026-12-14. The owner’s ask: “Why is it astra unvierse looks so realistic … but tilakpatell.com looks like [bad] especially when walking with characters?”; “we want it photorealistic” ([the rule](../health/RULES.md), “Photoreal”; [the decision](../decisions/2026-12-14-the-universe-is-photoreal.md)). This note is the on-foot scenes as they draw today on High, seen in a browser and read in the code, before any of it is changed. The question: once a figure is in a scene, what in its light, shading, grounding, movement and camera makes it read as an asset placed on a backdrop rather than a person in a place? The models themselves are another lane’s ([the cast’s audit](2026-12-13-high-definition-audit.md), point 4); what a model would need from that lane is listed at the end.

## How it was looked at

- **In a browser.** `npx vite --port 5188`, Playwright’s Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --enable-webgl`, 1280 × 800, `?quality=high#/universe`, `tp-intro` `1`, `tp-start` `"universe"`, `tp-universe-ship` each of `falcon`, `rv` and `cruiser`.
  - **A planet from the ground**: the ship put 22 units off the planet (`__universeDebug.home.at(id)`), `__universeDebug.startFoot({ id })`, the wait for `foot.phase === 'walk'`, eight seconds, then a frame; two more turned 120° each (`foot.look`); then with every element but the canvas hidden, looking down (`foot.look(0, 150)`) so the feet are in frame, and W held nine seconds, then Shift with it six more. Planets: `breakingbad`, `rickmorty`, `middleearth`.
  - **A home station’s inside**: `node scripts/home-inside-check.mjs --station home --quality high --no-budget`, its fourteen frames.
- **A census in the page** after each landing: every shown skinned mesh’s material type, the size of each map it carries, its roughness, metalness, side and whether it casts and receives; every shown light; the scene’s environment; the renderer’s tone mapper, shadow type and `renderer.info`.
- **In the files**: each figure’s GLB read for its maps and triangles (the JSON chunk’s materials and accessors).
- **In the code**: `src/components/universe/foot.js`, `footScene.js`, `footFigures.js`, `builtFigures.js`, `spaceLight.js`; `src/lib/three/locomotion.js`, `light/heroShadow.js`, `light/contact.js`; `src/components/universe/places/homeFolk.js`, `dockScene.js`, `insideLight.js`; `src/components/expanse/flight/walker.js`.

The pictures are not committed (they are remade by the commands above); the numbers are below.

## The short answer

The renderer under the figure is sound since the physical look landed (#2456): the filmic tone mapper, three’s own lights, soft shadow maps on. A person still reads as a cut-out for six reasons, in the order they cost the picture:

1. **Nothing on foot throws a shadow on the ground.** The universe’s one shadow box is fitted round the ship (`spaceLight.js`’s `shadow.fit` on `hero()`, `light/heroShadow.js`), and the landing’s ground does not receive (`footScene.js` sets `receiveShadow` nowhere; only `landings/furnish.js`’s set pieces do). Looking down at Walt and Jesse on Albuquerque’s planet there is no shadow from either, nor from the RV parked beside them, which reads as hovering. The stand-in, a 64 px radial spot under each (`footScene.js`’s `blobTexture`, `homeFolk.js`’s the same), is all but invisible on sand and on grass. The lead’s body does not cast at all (the census: `castShadow` false on the lead’s two meshes, true on the mate’s).
2. **The sky does not light the figure.** On a planet’s ground `scene.environment` is still space’s: the star field’s PMREM (768 × 1024 cubeUV, intensity 1), under a painted sky the light knows nothing of. The lights are the map’s: the key (2.24 to 2.35), a fixed blue fill at 0.36 from below and behind, the probe. So a figure under Albuquerque’s dusk sky is lit like a ship in orbit, from one side with a cold underlight, and its shade is neither the sky’s colour nor the ground’s bounce.
3. **Every figure is one colour map.** Read from the files: Walt, Jesse, Hank, Tuco, the seven shared people, the Office’s five, Invincible’s three and the peoples’ bodies each carry a base colour and nothing else, at a constant roughness (0.8, 0.55 or 0.5) and metalness 0. No normal, no roughness, no occlusion map exists to reach the renderer, so nothing is lost on the way in: there is nothing to lose. Skin, denim, leather and a rubber glove answer light identically. The lead’s map is 2048 px, a mate’s and a trooper’s 1024.
4. **Rick and Morty are still drawn in a toon ramp** on the map’s planets: `MeshToonMaterial` with a rim (`rickmorty/portal/meshyCast.js`’s `rimToon`, through `footFigures.js`), the one figure the physical look did not reach. Rick’s coat and legs also draw see-through in the frames (a screen-door pattern, the grass showing through), which may be software rendering’s (below).
5. **The camera crops the person.** Over the shoulder at 3.4 m back and 0.55 m above the head on a 56° lens (`foot.js`’s `CAM`, `FOOT_FOV`), the lead stands bottom-centre with the legs out of frame from the knee, and the prompts (“Enter Albuquerque”, “Get back in the RV”) are drawn over their back. Inside a station it is nearer still: the lead fills half the frame’s height and is cut at the thigh. The feet, where grounding is judged, are never in the picture unless the visitor looks down.
6. **The stand-ins.** The Falcon’s and the X-wing’s crews are the 2017 game’s bodies, which a checkout without the bucket does not hold; what draws instead is `builtFigures.js`’s figure of capsules and spheres. That is all a cloud session can see of Han, Chewie and Luke, on a planet and as the lead inside a station.

Movement is in better order than the ask assumed. `locomotion.js` already holds the walk and the run to one stride phase advanced by ground covered over stride length, so the feet are paced to the ground by construction; it leans into a turn and pitches into a start, and blends idle, walk and run by weight with no clip switch. What is left there is small and listed below.

## What was measured

Frames on High in software rendering, 1280 × 800, ratio 1; draw calls and triangles from `renderer.info` after the frame.

| the scene | calls | triangles | figures drawn (material; maps; casts) |
| --- | --- | --- | --- |
| Albuquerque’s planet, the RV’s crew | 115 | 400k | Walt (lead): standard, colour 2048, rough 0.85, no cast. Jesse: standard, colour 1024, rough 0.8, casts |
| C-137’s planet, the cruiser’s crew | 147 | 732k | Rick (lead): toon with rim, colour 2048. Morty and a Meeseeks: toon with rim, colour 1024 |
| Albuquerque’s planet, the Falcon’s crew | 152 | 330k | Han and Chewie built from shapes; one trooper: standard, colour 1024 |
| Middle-earth’s planet, the Falcon’s crew | 219 | 271k | Han and Chewie built from shapes |
| Home, the concourse | 116 | 260k | fourteen in the station, seven alive in the hall |
| Home, the cantina | 128 | 297k | one alive |

Every landing: tone mapper 7 (Neutral), shadow type 1 (PCF), the key’s shadow map 1024 px (the plan’s 2048 for High, `spaceLight.js`; stepped down here, most likely by the pace in software), camera near 0.004, no fog object, no background (the sky is a mesh).

## What was seen, a scene at a time

| the scene | what makes the figure read as an asset |
| --- | --- |
| Albuquerque’s planet | No shadow from anyone or from the RV. The figures are evenly lit front and back while the sky says the sun is low on the horizon. Ground and rocks a single warm tone with no occlusion where a rock meets sand. Jesse’s hoodie, jeans and skin shade alike. |
| C-137’s planet | Rick washed pale against saturated grass, his outline soft where the toon ramp flattens him; Morty the same. No shadow. The trees and the house are drawn in the same toy art, so here the figure is not the only thing that reads as drawn. |
| Middle-earth’s planet | Stars drawn over a dusk sky at ground level; the built stand-ins; the hobbit hole and trees hold up better than the figures do. No shadow. |
| Home’s concourse | The best of the four: a room’s own PMREM and lamps (`insideLight.js`), and the lead’s shadow from the room’s lamps is planned for (`dockScene.js`’s `lamps.adopt`). The regulars stand on the floor with no contact darkening under their feet and the same brightness wherever in the hall they stand. The camera is too close to the lead to see any of it. |

## What the site should take from it, in order

Each a pull request of its own, a rule that is pure tested first, with a before and an after at the same camera and the counts.

Every level gets each of them (the owner, the same day: “Give low everything too just make it work … increase performance or lower draw distance”): Low and Mid take the same sky light, shadow, contact and materials at a smaller shadow map and environment, fewer figures casting and a lower update rate, never a stand-in for the feature. And Rick and Morty’s worlds are photoreal too, themed by subject only (“I dont want it low poly slop”), so the toon material goes at every level.

1. **Light.** On a planet’s ground the environment becomes the sky the figure stands under: a PMREM made from the landing’s own sky and ground colours as the crew step out, worn while on foot and given back on leaving (as `dockScene.js` wears a room’s, `wearEnv` and `shedEnv`), with the fixed blue fill replaced by that sky’s bounce. Rick and Morty move to the standard material on the map’s planets. With it, a check script that shoots these same cameras, so every later change has its before.
2. **Grounding.** The shadow box follows whoever walks while on foot (it is the ship’s only while flying), the landing’s ground and set pieces receive, the lead casts; the radial spot gives way to a contact shadow that darkens with how near a foot is. `light/contact.js` is written for the node renderer and the map draws on the classic one, so it needs a classic half or a cheaper equal (a capsule’s analytic occlusion on the ground’s material). Inside a station the same under the regulars.
3. **Movement and the camera.** The stride is already locked. Left: a turn in place (today the figure pivots on the spot with its feet still), the run’s 6 m/s against the clip’s own stride, and the camera: further back and lower so the whole person and the ground they stand on are in frame, on a longer lens, with the prompts moved off the lead.
4. **Skin, cloth, hair, eyes.** With one colour map a figure, what the renderer can add without a new model: roughness and a little sheen told by region from the colour map (skin, cloth, leather, metal, as `folk.js`’s `outfit` already tells shirt from trousers), a detail normal for cloth weave and skin, and a wrap on skin. Each tested, each cheap. It does not replace real maps.

## For the model lanes, most wanted first

No credits were spent and no desktop job queued. These need remaking by the lanes that own the models; the reason is the same throughout, a colour map alone at a fixed roughness.

1. **Walt and Jesse** (`public/models/albuquerque/walt.glb`, `jesse.glb`): the leads a visitor walks as; 41k triangles is enough, the maps are not. Normal, roughness and occlusion at 2048.
2. **Rick and Morty** (the Meshy cast’s): leads too, and authored for a toon ramp; under a standard material their flat colours will read as plastic until they have roughness and a normal.
3. **The regulars a visitor stands beside in a station**: the Office’s five (10k triangles), Mike, Saul, Hank and Tuco (12k): seen at arm’s length in `homeFolk.js`’s talk.
4. **The seven shared people** (`public/models/people/`, 12k, and their 3k far cuts): crowds, seen further off.
5. **The peoples’ bodies** (`public/models/universe/peoples/`, 2k to 5k triangles): the living cast’s hostiles; the triangle count as much as the maps.

## What software rendering could not show

- Frame times, and whether the key’s shadow map is 2048 on a real chip at High.
- Whether Rick’s see-through coat is the site’s (a near fade, an alpha hash) or SwiftShader’s.
- Foot sliding by eye: at two to three frames a second a walk cannot be watched. The stride lock was read in the code and is held by `locomotion.js`’s tests; the after for the movement change will measure a planted toe’s drift a step, in a test.
- The 2017 game’s bodies (Han, Chewie, Luke, the troopers’ full cuts): not in a checkout without the bucket.
- Specular response on anything: SwiftShader draws it, but with one colour map and roughness 0.8 there is little to see.

## Found on the way

`__universeDebug.planets` is assigned twice in `src/components/universe/scene.js`: the list of planets, then the planet powers’ hook over it. `scripts/landing-check.mjs`, `door-check.mjs`, `entry-check.mjs`, `foot-portal-check.mjs`, `leaves-check.mjs` and `props-check.mjs` call `d.planets.find(…)` and fail today with “no such planet”. This audit went round it through `home.at(id)`; the hook is mended with the check script in the first change above.
