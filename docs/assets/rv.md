# Walt and Jesse’s RV, with its wings

The player’s RV is the 1986 Fleetwood Bounder the show drove, as the [driver’s seat](../../src/components/cockpit/vehicles/rv.js) already had it: a Class A motorhome with a flat nose under a raked two-pane windscreen, a long rear overhang, dual rear wheels and the brown, orange and tan stripes below the windows. The map flies `public/models/universe/rv-wings.glb`. The cockpit swings `public/models/cockpit/rv-wing.glb` out of the RV’s sides and shows the whole RV from outside as it leaves the road. Both files are made here by `scripts/build-rv.mjs`. Nothing is fetched and no texture service is needed.

High and Ultra load the plain files. Mid and Low load `rv-wings.lo.glb` and `rv-wing.lo.glb`, the same geometry with maps of 1,024 pixels, chosen by the [shared texture policy](../decisions/2026-12-14-native-texture-detail.md). The cockpit warms the cut its level will ask for, never both.

## How it is made

`scripts/rv/plan.mjs` holds the proportions in metres: the body, the axles, the windows, the door, the stripes and the wing. The geometry and the paint both read it, so a window’s frame sits on its painted glass.

`scripts/build-rv.mjs` builds the geometry with three’s own builders. The shell is a loft of rounded sections from nose to tail. The wheel arches are cut by the sections’ floor. The windscreen’s rake and the brow are the sections’ roof. Everything else is a part of its own: window frames, drip rails, the door’s frame and step, mirrors, wipers, grille bars, lamps, bumpers, the ladder, the roof rack, the air conditioner, vents, the aerial, the rolled awning and six wheels with treaded tyres and dished rims. Each wing is a lofted NACA 2413 section with a rounded tip, flap tracks, a jet pod with an eighteen-blade fan and a tail cone, a pylon, and the plate, bolts and struts that hold it to the body.

`scripts/rv/paint.mjs` paints two atlases as layers of colour, height, roughness, metal and occlusion. `scripts/rv/kit.mjs` rasterises the layers with sharp, wears the colour with noise, takes the normal map from the height and packs occlusion, roughness and metal into one map. The body’s atlas holds both sides, the roof, the nose, the tail, a tyre, its tread, the shroud, the awning and swatches of plain finish. The wings’ atlas holds a wing’s two faces, the pod and the pylon.

| Atlas | Colour | Normal and ORM | Lighter cut |
| --- | ---: | ---: | ---: |
| Body | 8,192 | 4,096 | 1,024 |
| Wings | 4,096 | 2,048 | 1,024 |

The files keep the first models’ frame so the code that flies them needed only new numbers. The cab faces −x, the wings run along z and the wingspan is 1.9016 units. The one wing is the right one with its root at +z. The script prints where the jets and the wingtip lamps are on each file. Those numbers live in `FLYER` and `WING_RAW` in `src/components/cockpit/vehicles/rvNodesWings.js` and its twin `rv.js`, and in `POD` in `src/components/universe/shipModelsCore.js`, which also sizes the stand-in drawn until the model arrives.

Neither file carries an emissive map. The map treats a material with one as the ship’s own engine light. The livery reads the body’s colours as it read the first model’s: cream panels take the hull’s paint, the stripes take the trim and the glass and tyres stay.

## Rebuilding

```sh
node scripts/build-rv.mjs
node scripts/bake-ao.mjs public/models/universe/rv-wings.glb
node scripts/lighter-cuts.mjs --only models/universe/rv-wings --force
node scripts/lighter-cuts.mjs --only models/cockpit/rv-wing --force
```

The second step adds the `_AO` attribute every model on the map carries. Check the result from any side with `node scripts/glb-shot.mjs`, whose views now take `@x_y_z_far_lx_ly_lz` for a camera of your own. Check it in flight with `node scripts/exhaust-shots.mjs rv`. Check the launch with `MOMENTS=wings:5600,out:10200 node scripts/cockpit-shots.mjs rv`.

## References

Proportions came from published photographs and brochure drawings of the 1986 Fleetwood Bounder and from stills of the show’s RV. They served as references only. The model, its maps and its wings are original work for this site, credited in `public/games/credits.json`. The [measurements](../superpowers/evidence/crewed-ships/README.md#the-rv-and-its-wings-2026-12-14) compare it with the model it replaced.
