# The picture: what everything drawn is held to

The owner’s standard for anything a visitor sees in 3D, in one page, for every session and every tool. It gathers his words of 2026-12-16 (“modern AAA visual fidelity”, the block quoted in [the decision](../decisions/2026-12-16-the-picture-is-held-to-one-written-standard.md)) and his standing rule “Photoreal” in `RULES.md`, and says how each is read in this codebase. `RULES.md` is still the rule; this page is its detail. Where the two differ, `RULES.md` wins and this page is fixed.

Read it before you draw, change or review anything in a scene: a ship, a station, a world, a planet’s ground, a character, a prop, an effect, a HUD.

## How to read it here

The owner’s block names three.js classes (`MeshPhysicalMaterial`, `RGBELoader`, `EffectComposer`, `FogExp2`). The site has its own pipeline: a shared renderer under `src/lib/three/`, its own shaders and node twins, Astra (`src/astra/`) for a planet from orbit to the ground, and a HUD kit in `src/runtime/hud/`. So each rule below is a rule about **the picture**, met through the site’s own code. Where the site’s own part does more than the class named (Astra’s physical air against an exponential fog), the site’s part stands. Nothing here is a licence to rip out a working system and put a stock one in its place.

## Geometry and assets

- **No stand-ins.** Nothing a visitor can see is an untextured box, sphere or cylinder, a flat colour, an unlit material or an inline drawing standing for a thing. A solid thing is a modelled thing. A stand-in seen while the real model loads is a fault too: hold the frame, or show nothing, until the model is there.
- **What gives light is drawn as light.** A star, a lamp’s core, a bolt, a plume and a spark are emitters, not surfaces: they are not asked for normal and roughness maps, and they are held to the rules under “Light” and “The film” instead.
- **Sources.** Real models and measured maps, at their native size: the site’s own generated models (`scripts/gen3d/`), Meshy and Sketchfab where the owner has allowed them, CC0 libraries (Poly Haven, the Khronos sample assets), NASA’s maps for real bodies. Everything is fetched ahead of time, committed and credited (`RULES.md`: no runtime calls to asset services). When nothing fits, build layered geometry with real displacement and make its maps from many octaves of noise; never ship the flat first draft.
- **Density tells scale.** A hull, a street or a valley carries small things (greebles, pipes, signs, rocks, plants, litter) at the sizes that tell the eye how big it is. Repeated things are instanced.

## Surfaces

- **Every surface has its maps:** colour, normal, roughness, metalness and occlusion, at the texel density the camera gets close enough to see (`src/lib/detail.js` for what a device holds).
- **Paint is not metal.** A painted hull, a wall and a rock are dielectrics (metalness near 0); metal is for bare metal, scuffs through paint and fittings. A surface that reads “grey and reflecting nothing” usually has this wrong.
- **No surface is uniform.** Roughness varies across every surface: dry and matte beside wet, oiled, polished or worn (about 0.85 against 0.08, with a clear coat where the thing has one). Colour varies too, at more than one scale: panel to panel, plate to plate, stain and streak, edge wear.
- **Nothing is clean.** Wear follows cause: grime where water runs and collects, scorching by engines and guns, dust where nothing moves, scratches where things rub, rust and chips at edges. Decals carry markings, stains and damage.
- **Detail survives distance.** What reads as plates at 50 m must still read as breakup at 5 km: larger tone steps for the far view, and roughness that widens as the detail’s normals average out, so a far surface does not turn into one flat tone or a field of sparkle.
- **No visible repeat.** A tiled map is broken by macro variation, rotation or blending, so the eye never finds the tile.

## Light

- **Light comes from the scene.** One strong key (the star, the sun, the moon) with real contrast, and everything else from what is there: the sky, a planet’s shine, bounced light, lamps, windows, engines, fire. No ambient or hemisphere light, and no fill or rim with no source (`RULES.md`, “Light and shadows in every session”). A rim that separates a silhouette is welcome when something in the scene makes it: the star behind, a planet’s limb, a lamp, an engine.
- **Surfaces reflect their surroundings.** The environment a surface mirrors is the scene’s own sky and neighbours, captured or baked (the galaxy’s band, a nebula, a near planet, a hangar’s walls), or a measured HDR of a real place. A black environment is a fault: polished and painted things then reflect nothing.
- **Shade is never pitch black, and never flat.** Bounce and sky light keep paint legible in shade; occlusion and contact shadows ground every part on its neighbour and every object on its floor.
- **Shadows are soft and sharp in the right places:** sharp at contact, softening with distance, at a map size the view holds (2048 and up for a hero), with bias tuned so there is no acne, no peter-panning, no stair-stepped edge.

## Air and depth

- **On a world, the air is real:** Astra’s physical atmosphere or a world’s own fog, coloured by the sky at the horizon, thickening with distance in layers, so far ground fades into the sky’s colour and never ends at a hard line. Dust, rain, snow, spray and haze are drawn where the place has them.
- **In vacuum there is no air:** no fog, no heat shimmer, no drifting dust between ships. Depth in space comes from light, occlusion, size and what is behind (stars, the galaxy’s band, a nebula, a planet).

## The film

- **Tone:** the filmic curve (ACES) and sRGB output on the shared picture; exposure is metered where the scene meters it and 1.0 otherwise. Dark greys stay greys; a hot light keeps its hue.
- **Bloom is for light sources only:** a high threshold (over 0.85) and a low strength (under 0.35). An engine, a lamp and a sun glow; a lit white hull does not. A light that clips to a white blob larger than its source is a fault.
- **Occlusion in screen space** (or better) so parts meet with a contact shadow.
- **The lens, lightly:** a little grain, a vignette and a slight chromatic aberration, all subtle enough to be missed.
- **Anti-aliasing:** no crawling edges, no sparkle on fine detail, still or moving.

## The camera

- A cinematic lens: about 40 to 50 degrees for a chase or walking view.
- The camera has weight: spring-damped following, a little hand-held movement, a field of view that opens with speed. A visitor who asks for reduced motion gets none of the shake or the kick.
- The thing being flown or played is framed at a size that reads; two ships of the same class are framed alike.

## The HUD

- The screen is about 95% picture. What is on it is thin and quiet: fine lines, small monospaced type, low opacity, no drop shadows, no boxes, no rounded glass cards. Where the world can show it (a cockpit’s own dial, a marker in the scene), it is shown there.
- It is built from the kit in `src/runtime/hud/` (`RULES.md`, “The worlds’ HUDs”). Touch controls on a supported tablet stay usable; they are the one thing allowed to take room.

## Colour

- No neon cyan, magenta or purple “cyberpunk” palettes, no glowing wireframe grids. Colour comes from materials and light.
- A named art style is the exception it has always been (`RULES.md`, “Art style”), and it is a theme, not a cartoon. The owner, 2026-12-16, of a Rick and Morty world: “AAA photorealistic and not cartoony (it’s like the hangar and star destroyer hull)”. Such a world keeps what makes it that show’s (its places, creatures, things, signs and colours) and is drawn as a photograph of them: real materials, real light, real ground. Rick’s green portal is Rick’s.

## A planet’s ground: Astra’s worlds and the custom worlds on them

The owner, 2026-12-16: “For Astra works and custom worlds using it it needs to be better rn terrain and things do not look like that”. A generated world and a named world on Astra’s ground are held to everything above, and to this:

- **Relief at every scale.** Continents and ranges from orbit; ridges, valleys, river cuts, dunes and scree from the air; rocks, ruts, cracks and ripples underfoot. No scale is smooth because another carries the detail.
- **Ground is layered by cause.** Rock where it is steep, scree below it, soil and plants where it is gentle and wet, sand where wind leaves it, snow by height and shade, mud and wet ground by water. Layers meet in ragged, height-blended edges, never a straight line or a soft airbrushed fade.
- **Close-up holds.** Standing on it, the ground has displacement or parallax, sharp normals and real roughness: gravel, cracked mud, grass with blades, snow with grain and drift. No blurred or stretched texels, on cliffs above all (project from three sides).
- **No repeat, no seam.** No tile the eye can find from any height; no line where one level of detail, one tile or one biome meets the next; nothing popping in as you fly or walk.
- **Wetness and water.** Shores darken and shine where wet; puddles and ice lie where water would; seas, lakes and rivers reflect the sky and what stands by them.
- **Cover belongs to its ground.** Rocks take their stone from the ground they lie on; plants suit the climate and thin out with height and dryness; everything scattered is instanced, grounded with a contact shadow, and stays in step with the wind and the light.
- **The far view is a picture too.** From 2 km and 60 km the ground is visible through layered haze, with cloud shadows and the horizon fading into the sky; from orbit the world shows land, sea, cloud and night side, not a ball of one colour or a white-out.
- **Places are seated.** A named world’s buildings and landmarks stand on gentle dry ground, weathered by that world’s climate, with paths, wear and clutter round them, lit by that world’s own star.
- **It is judged.** The photoreal judge (`docs/superpowers/evidence/astra-judge/README.md`) measures each world against photographs of its kind; a world with a high fault is not switched on.

## Every level

Ultra is the picture; High, Mid and Low are the same picture made to run (`RULES.md`). Everything on this page holds on Low: cost is cut by resolution, distance, counts and step sizes, never by dropping a map, a light, an effect or a thing.

## Holding a change to it

Before a change that draws something is called done, look at it in the running scene, lit side and shade side, close and far, still and moving, on Ultra and on Low, and answer:

1. Is anything a stand-in, a flat colour or a clean, uniform surface?
2. Does every light have a source, and does every polished or painted surface have something to reflect?
3. Is the shade legible, and does every part meet its neighbour with a contact shadow?
4. Does only a light source bloom, and does any light clip to white?
5. Does the detail hold at the nearest and the farthest view, with no repeat, seam, pop or shimmer?
6. Does it sit in its place: weathered by it, lit by it, at its true size?
7. Is the screen still nearly all picture?

Then ask for its picture on the owner’s GPU (a line starting **PICTURE REQUEST** in the lane’s comment on the coordination issue): the owner judges by eye, and a fault he names goes back to the lane that owns it.
