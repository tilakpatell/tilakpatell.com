# How space games and engines light space, and what the map still lacks

## Question

The owner, 2026-12-13: “research games and engines and make the best possible lighting we can in the universe”. The ship’s own light landed over the two days before (the probe, the live reflections, its shadow, the baked occlusion, a world’s shadow on the key, the lens’s bloom). So: what do shipped space games and modern engines do that the universe map does not yet, and which of it is worth its cost in a WebGL 2 fragment shader that must also run on a tablet?

## Findings

What was found, with where it was read. Where a page would not open, it says so; nothing below rests on a page that was not read unless marked.

- **EVE Online (Trinity).** GGX and Schlick since 2014 ([PBR and making EVE look real](https://www.eveonline.com/news/view/pbr-and-making-eve-look-real)); ships reflect the region’s nebula ([new nebulae](https://www.eveonline.com/article/introducing-new-nebulae-into-eve)); one shadow map fitted to the ship’s bounds in 2011 ([beauty hides in the shadows](https://www.eveonline.com/article/beauty-hides-in-the-shadows)); in 2023 cascades, and TAA taken on to stop specular shimmer ([visual upgrades across New Eden](https://www.eveonline.com/news/view/visual-upgrades-across-new-eden)). The map has the first three already.
- **Star Citizen (StarEngine).** Its own list: multi-scattering atmospheres, cloud shadows, sun shafts, and “sun shaft occlusion on a planetary scale” ([the StarEngine reel, as reported](https://wccftech.com/starengine-video-shows-off-stunning-visuals-for-an-open-galaxy-game/)). Its gas clouds are lit volumes (Brown, GDC 2015, [Advanced visual effects with DirectX](https://gdcvault.com/play/1021768/Advanced-Visual-Effects-With-DirectX)).
- **SpaceEngine.** Eclipse shadows worked out analytically in the planet’s fragment shader, several a planet, and a planetshine switch (its news posts; search snippets only, the pages did not open).
- **Everspace 2 and Homeworld 3 (Unreal).** Baked and screen-space GI, then Lumen ([Everspace 2 on UE5](https://www.unrealengine.com/tech-blog/everspace-2-sets-a-course-for-the-future-through-unreal-engine-5)); ray-traced shadows and ray-marched fog ([Homeworld 3’s tech test](https://www.pcgameshardware.de/Homeworld-3-Spiel-6460/Specials/Technik-Test-1446655/2/)).
- **Star Wars: Squadrons (Frostbite).** Went to forward rendering for VR at little loss, since space combat has few lights (Motive’s “The making of VR”, a search excerpt; the page did not open).
- **Elite Dangerous, No Man’s Sky, Outer Wilds, Battlefront II’s Starfighter Assault.** No primary source on their space lighting was found. Elite’s “one star keys the ship and its worlds eclipse it” is what the map’s `worldShadow.js` was built on already.
- **Light shafts.** Mitchell, “Volumetric light scattering as a post-process” ([GPU Gems 3, ch. 13](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-13-volumetric-light-scattering-post-process)): the light’s picture with what hides it drawn black, smeared along the lines to the light’s place on the screen, each read weighed a constant share of the one before. It fails when the light is off the screen, and it is light in a medium: in a vacuum there is nothing to see it in.
- **Shadows without a shadow map.** A sphere’s shadow at a point is closed-form (the overlap of two discs, as `eclipse.js`’s `cover` has it); Schneegans and others show a straight-line penumbra reads wrong and that limb darkening matters ([Eurographics 2022](https://diglib.eg.org/handle/10.1111/cgf14676)). A ring’s shadow on its planet is one ray against the ring’s plane and one read of its strip.
- **Rings.** Their brightness goes by the phase: back-scattering lit side, forward-scattering against the star, a dim unlit side ([Jónsson’s Saturn ring profiles](https://bjj.mmedia.is/data/s_rings/index.html)).
- **Atmospheres.** Hillaire’s sky is built to scale from a phone to a desktop by its LUTs’ sizes and its steps ([Eurographics 2020](https://diglib.eg.org/handle/10.1111/cgf14050)); O’Neil’s is a handful of samples ([GPU Gems 2, ch. 16](https://developer.nvidia.com/gpugems/GPUGems2/gpugems2_chapter16.html)).
- **Specular shimmer.** Tokuyoshi and Kaplanyan’s geometric specular anti-aliasing widens a GGX lobe by how fast the normal turns across a pixel ([Improved geometric specular antialiasing](https://www.jp.square-enix.com/tech/library/pdf/ImprovedGeometricSpecularAA.pdf)); Frostbite treats the sun as a disc, not a point ([Moving Frostbite to PBR, §4.6](https://seblagarde.wordpress.com/wp-content/uploads/2015/07/course_notes_moving_frostbite_to_pbr_v32.pdf)).
- **Exposure, bloom, tone map, banding.** Unreal meters a percentile window of the histogram; Jimenez’s thirteen-tap chain with a Karis average is the bloom ([as written up](https://learnopengl.com/Guest-Articles/2022/Phys.-Based-Bloom)); Khronos’s Neutral keeps a colour’s hue to its shoulder; a triangular dither after the output transform ends banding ([Gjøl](https://pixelmager.github.io/linelight/banding)).

## What the map has, against that

Read in the code on `main` at `793c9c40` (2026-12-13):

| in the games | on the map |
| --- | --- |
| PBR, nebula reflections, a fitted ship shadow, baked occlusion | there (`spaceLight.js`, `skyReflect.js`, `lib/three/light/`) |
| a star keys, its worlds eclipse it | there, but once, at the ship: `keyShade.js` dims the one key light, so a station in full sun dims with you |
| Jimenez bloom, a hue-keeping shoulder, a dither | there (`lib/three/bloomChain.js`, `post.js`) |
| light shafts | **none**: no pass, and no dust lit by the star at all |
| a planet’s shadow on its ring, a ring’s on its planet | the first on generated and deep-space rings; the second on one gas giant only; neither on the hand-made rings |
| moons’ shadows on worlds | none |
| scattering by the star’s own colour | the air’s shell marches and takes a sun’s colour (`lib/three/atmosphere.js`), but the map makes it with none: every world’s air is lit one warm white |
| a star as a disc in a highlight | none: a point |

## What the site should take

In the order of what shows most for what it costs:

1. **Light shafts, in dust.** The one thing in every game above that the map had nothing of. Kept to where there is something to scatter the light (a belt, a nebula, a trace elsewhere), so it stays natural. Built with this note, and it is a quieter thing than the games’ reels: the home sun fills a third of the frame from anywhere in the home system, and a glow wide enough to streak was fog at any strength that showed ([the decision](../decisions/2026-12-13-a-stars-light-is-seen-in-the-dust.md)).
2. **A world’s shadow where things are.** The eclipse’s share worked out a fragment (or an object on a low tier) for stations, rocks, other ships and moons, in place of one number at the ship; and a ring’s shadow on its planet.
3. **The star as a disc**, in the highlight and the terminator, for anything close to a sun (the home stations are 2.6 of its radii out: the sun is 45° across from there).
4. **The air’s shell lit by its own star’s colour and share.**
5. **Dust and rings by the phase**: brighter looking toward the star.

2 to 5 are written as open work in [the map’s light hand-off](../superpowers/HANDOFF-space-light.md). The same day’s [audit of the whole site’s look](2026-12-13-high-definition-audit.md) cut lanes for the home worlds’ air and the home stations; this note is the light of space itself, and leaves those two to their lanes.
