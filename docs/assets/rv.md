# Walt and Jesse’s RV, with its wings

The player’s RV is the 1986 Fleetwood Bounder the show drove, as the [driver’s seat](../../src/components/cockpit/vehicles/rv.js) already had it: a Class A motorhome with a flat nose under a raked two-pane windscreen, a long rear overhang, dual rear wheels and the brown, orange and tan stripes below the windows. The map flies `public/models/universe/rv-wings.glb`. The cockpit swings `public/models/cockpit/rv-wing.glb` out of the RV’s sides and shows the whole RV from outside as it leaves the road. Both files are made here by `scripts/build-rv.mjs`. Nothing is fetched and no texture service is needed.

The RV is one model at three levels. Ultra loads `rv-wings.hq.glb` and `rv-wing.hq.glb`, every map as painted at 8,192 pixels. High loads the plain files with the same maps at 4,096. Mid and Low load `rv-wings.lo.glb` and `rv-wing.lo.glb` at 1,024. `finest` in `src/lib/heroFile.js` picks the first, and the [shared texture policy](../decisions/2026-12-14-native-texture-detail.md) picks the last. The geometry is the same in all three. The cockpit warms the file its level will ask for, never another.

## How it is made

`scripts/rv/plan.mjs` holds the proportions in metres: the body, the axles, the windows, the door, the stripes and the wing. The geometry and the paint both read it, so a window’s frame sits on its painted glass.

`scripts/build-rv.mjs` builds the geometry with three’s own builders. The shell is a loft of rounded sections from nose to tail. The wheel arches are cut by the sections’ floor. The windscreen’s rake and the brow are the sections’ roof. The loft’s flat sides are left out and stood again as walls with every window cut through them, and the flat of the windscreen’s slope is left out for its two panes. Behind the glass is an inside to see: the walls’ inner faces, floor and ceiling, the dashboard, the wheel and two seats, and the sofa, dinette, galley, lockers, bath wall, bed and half-drawn curtains in blocks of the right size and colour. Everything else is a part of its own: window frames, drip rails, the door’s frame and step, mirrors, wipers, grille bars, lamps, bumpers, the ladder, the roof rack, the air conditioner, vents, the aerial, the rolled awning and six wheels with dished rims and four rows of tread blocks on each tyre, the ribs of the lower panels and the skin’s rivets. Each wing is a lofted NACA 2413 section with a rounded tip, flap tracks, a jet pod with an eighteen-blade fan and a tail cone, a pylon, and the plate, bolts and struts that hold it to the body.

`scripts/rv/paint.mjs` paints two atlases as layers of colour, height, roughness, metal and occlusion. `scripts/rv/kit.mjs` rasterises the layers with sharp, wears the colour with noise, takes the normal map from the height and packs occlusion, roughness and metal into one map. The body’s atlas holds both sides, the roof, the nose, the tail, a tyre, its tread, the shroud, the awning and swatches of plain finish. The wings’ atlas holds a wing’s two faces, the pod and the pylon.

| Level | File | Each of the six maps | On the card, RGBA8 with mips | Download |
| --- | --- | ---: | ---: | ---: |
| Ultra | `rv-wings.hq.glb` | 8,192 | about 2,048 MiB | 20.9 MB |
| High | `rv-wings.glb` | 4,096 | about 512 MiB | 8.8 MB |
| Mid, Low | `rv-wings.lo.glb` | 1,024 | about 32 MiB | 2.8 MB |

Every map is painted once at 8,192 pixels, as the owner asked on 2026-12-14, and the level below is that painting brought down, not painted again. The shapes are vectors, so nothing is enlarged: the body’s atlas is laid out at 4,096 and the wings’ at 2,048, and each is rasterised at its final size. Six maps are colour, normal and ORM for the body and for the wings. The glass adds two of 16 pixels at every level. Ultra is what Auto gives a capable desktop. A laptop on High pays a quarter of it. Maps that stay compressed on the card (KTX2) would cut each level’s memory to about a quarter again, but six 8,192 UASTC maps are far past the host’s 25 MiB a file and several times the download, so they are not used here.

The paint carries years in the desert, all in the maps: the sun’s fade down from the roof and in patches on the stripes, scuffs, chips down to the primer, streaks under every window, dust caked below the belt and where the rain runs off the roof.

## Light

The materials are metallic-roughness PBR: colour, a normal map, and occlusion, roughness and metal packed in one map. The glass is a third material, `RV_Glass`: tinted, blended at 0.62 and smooth (roughness 0.03), with two 16-pixel maps so that the hull’s finish (`tune` in `src/lib/three/gltf.js`) leaves its roughness alone and the cockpit’s night glow reads its dark colour. Paint is a gelcoat at roughness 0.3 with no metal, bare aluminium, chrome and steel are metal, and the glass is nearly a mirror, so the map’s live reflection of the sky round the ship ([`skyReflect.js`](../../src/components/universe/skyReflect.js)) shows in the windscreen, the bumpers and the wings’ leading edges.

Occlusion is ray traced when the model is built, twice over. `bakeTexels` in `scripts/rv/kit.mjs` finds every texel of the shell, of a wing’s skin, of its pod and its pylon on its surface and casts 32 rays over its hemisphere against the whole RV with the map’s own baker (`src/lib/three/light/aoBake.js`). A hit within 0.9 metres shuts a ray. It traces 737,684 texels of the body on a 1,024 grid and 493,787 of the wings on a 768 grid, softens the result and multiplies it into the painted occlusion. So the wing shades the side it is bolted to, the roof’s fittings and the awning shade what they sit on, and the arches are dark inside. `scripts/bake-ao.mjs` then bakes every corner as it does for each model on the map.

The browser does not ray trace as it draws. The renderers are three’s rasterisers, and the light on the ship in flight is the key star, the fill, the rim and the sky’s reflection. The key star also casts the RV’s own shadow on it as it flies, on Mid and above: a shadow map fitted round the ship every frame ([`spaceLight.js`](../../src/components/universe/spaceLight.js), [`heroShadow.js`](../../src/lib/three/light/heroShadow.js)), so the wings and their pods shade the side they are bolted to, the body shades the far wing, and the air conditioner, the vents and the rack shade the roof, all moving as the star’s direction changes and as the ship banks. The map is 1,024 texels across at Mid, 2,048 at High and 4,096 at Ultra, where the wingspan is about 3,600 texels of it. Low draws none.

| mesh | casts | takes the shadow | why |
| --- | --- | --- | --- |
| `RV_Body`, `RV_Wings` | yes | yes | lit and solid |
| `RV_Glass` | no | yes | a blended pane is a solid sheet in a depth pass and would black out the cabin; the cabin is shaded by the shell round it, and a pane in the wing’s shade loses the star’s glint |
| the jets’ glow | no | no | unlit |

The shadow takes only the key’s direct light. The baked occlusion takes the ambient light and the reflections (`src/lib/three/light/finish.js`), so the two do not darken the same light twice: under the wing the bake keeps the corner dark from every side, and the shadow moves over it. On the map, only the ship you fly casts and takes it.

The files keep the first models’ frame so the code that flies them needed only new numbers. The cab faces −x, the wings run along z and the wingspan is 1.9016 units. The one wing is the right one with its root at +z. The script prints where the jets and the wingtip lamps are on each file. Those numbers live in `FLYER` and `WING_RAW` in `src/components/cockpit/vehicles/rvNodesWings.js` and its twin `rv.js`, and in `POD` in `src/components/universe/shipModelsCore.js`, which also sizes the stand-in drawn until the model arrives.

Neither file carries an emissive map. The map treats a material with one as the ship’s own engine light. The livery reads the body’s colours as it read the first model’s: cream panels take the hull’s paint, the stripes take the trim and the glass and tyres stay.

## Rebuilding

```sh
node scripts/build-rv.mjs                # RV_DRAFT=1 for the shapes alone in a minute, to a scratch --out
node scripts/bake-ao.mjs public/models/universe/rv-wings.glb
node scripts/lighter-cuts.mjs --only models/universe/rv-wings --force
node scripts/lighter-cuts.mjs --only models/cockpit/rv-wing --force
```

The first step takes about eight minutes, most of it the ray tracing and the paint. The second step adds the `_AO` attribute every model on the map carries. The plain files must stay under the host’s 25 MiB a file: the script prints each map’s size, and the normal maps are the largest. Check the result from any side with `node scripts/glb-shot.mjs`, whose views now take `@x_y_z_far_lx_ly_lz` for a camera of your own. Check it in flight with `node scripts/exhaust-shots.mjs rv`. Check the launch with `MOMENTS=wings:5600,out:10200 node scripts/cockpit-shots.mjs rv`.

## References

Proportions came from published photographs and brochure drawings of the 1986 Fleetwood Bounder and from stills of the show’s RV. They served as references only. The model, its maps and its wings are original work for this site, credited in `public/games/credits.json`. The [measurements](../superpowers/evidence/crewed-ships/README.md#the-rv-and-its-wings-2026-12-14) compare it with the model it replaced.
