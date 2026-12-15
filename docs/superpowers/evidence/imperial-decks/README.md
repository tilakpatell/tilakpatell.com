# Aboard the Star Destroyer

2026-12-15, `codex/imperial-decks`. [The design and references](../../specs/2026-12-15-aboard-the-imperial-fleet-design.md) cover the bridge, kit and ship. The [fleet files](../../../../public/models/imperial/README.md) list the triangles, maps and transfer sizes.

## A visitor’s route

Open `#/deathstar/inside?ship=destroyer`. From the bridge go aft, take the lift, face hatch B4 and press E. A touch on the prompt does the same. Pick a room in **Find a room** and walk the amber line. The doors open on approach. Follow the passage through the junction to the far lift, board a fighter in the hangar and come back. From flight, fly the Star Destroyer and press L to start at the lift. The other rooms open from the hangar lift.

`node scripts/aboard-doors.mjs` loads both GLBs. Each walk starts at the turbolift and visits one furnished room, then walks back. The two cuts give 16 return walks. Nine rays across each of 13 openings, shut and open, on both cuts give 468 checks. The rooms’ screens share one instrument atlas with mipmaps, drawn locally at 4,096 × 2,048 on High and Ultra, 1,024 × 512 on Mid and 512 × 256 on Low.

## Renders

Open the [Destroyer in orbit](destroyer-4k.webp) and the [briefing room](briefing-4k.webp) at 3,840 × 2,160. Both run on Ultra. The first uses the exterior scene’s own camera, sun, 4,096 px shadow map and compositor. The second uses the walk camera between the benches at the open door. These are full resolution WebP copies of the browser captures.

These frames use the real room builders in headless Chromium with software WebGL. To see the same angles, open `?quality=ultra#/deathstar/inside?ship=destroyer&view=exterior`, then choose Hull. Check the bridge and hangar at `?quality=low` from Command walk and Flight line. The bridge and hangar each keep one fixed shadow map per visit. The desk lamps, wall slots and polished deck should stay legible under the window and wing shadows.

![The hull in orbit](destroyer-ultra.jpg)
![The plates and galleries](plating-ultra.jpg)
![The bridge walkway and the two crew pits](bridge-low.jpg)
![The launch racks and their shadows](hangar-low.jpg)

## In flight over Endor

Chromium on `#/galaxy/endor` with the chase camera from `scripts/ship-shot.mjs`. The fighter’s shadow camera widens to cover the Destroyer when it comes alongside. On Ultra all twelve meshes in the near model cast and receive shadow. The camera’s span grew from 0.51 to 1.60 scene units. The first sun’s 4,096 px shadow map covers the ship at that distance. The hull keeps its 8,192 px colour, 4,096 px relief and 4,096 px material map. This is a close pass with the flight HUD visible.

![The tower and the stepped decks in the galaxy](flight-ultra.jpg)

Low uses a 512 px shadow map. Both frames use the same 10,422 triangles including engine light. The hull’s vertex colours now sit under 512 px weathered paint, relief and packed material maps, shared with the rest of the system. For this comparison the model is 0.95 units long, 1 unit in front of the camera, with yaw −0.7, roll −0.35 and pitch 0.3 radians.

| Low with vertex colours alone | Low with the shared plates |
| --- | --- |
| ![The bare close mesh](flight-low-bare.jpg) | ![Plates on the same silhouette](flight-low.jpg) |

## Beyond the doors

These eight views show High detail just inside the rooms. They use the first-person camera, floor reflection and the deck’s contact shading. A visitor can reach each from the junction. Turn toward the forward passage for briefing and navigation, or follow the hangar passage for engineering.

The four 4,096 px colour maps on the High kit add brushed grain to the walls and scuff marks to the floor. The numbered signs match the room plaques.

![Junction on leaving the bridge lift](deck-junction.jpg)

![Briefing room with a projection table and wall display](deck-briefing-high.jpg)
![Navigation consoles and instrument panels](deck-navigation-high.jpg)
![Engineering from the threshold](deck-engineering-high.jpg)
![Medical bay](deck-medbay-high.jpg)
![Communications](deck-comms-high.jpg)
![Crew barracks](deck-barracks-high.jpg)
![Mess](deck-mess-high.jpg)
![Quarters](deck-quarters-high.jpg)

## A light cruiser under the same lamp

The two views use the same camera, directional light and reflected sky in Chromium on Ultra. In the first frame the engine casing and a hatch are white all the way into shadow. The second frame uses the [fleet maps](../../../assets/fleet-panels.md). Follow the hull plates from the prow to the shadow behind the raised bridge.

| Before | With the new surface and lighting |
| --- | --- |
| ![Grey hull and white engine housings](cruiser-before.jpg) | ![Panel seams and shaded engine housings](cruiser-after.jpg) |

## Fighter detail

The fighters use 4,096 px colour with 2,048 px relief and material maps in these Ultra views. The original geometry gives the glass its shape. The cockpit’s curved surface carries the highlight across its UV seams.

![The TIE fighter cockpit under raking light](fighter-glass.jpg)

| Striker | Advanced |
| --- | --- |
| ![Striker’s angled wings and collector panels](striker.jpg) | ![Advanced’s hull and wing finish](advanced.jpg) |

## Fourteen hulls in light and shade

These are 560 × 350 Chromium captures from two directions with a fixed sky and a directional light. The local close models use the galaxy’s own material loader. Each has a 4,096 px normal map and a 4,096 px map of occlusion, roughness and metalness on Ultra. The two colour columns give the largest base colour map and the size of any separate plate colour layer. The latter adds fine detail over the original painted markings. The [asset notes](../../../assets/fleet-panels.md) distinguish original markings from projected plate colour.

| Ship | Lit side | Shaded side | Base colour | Added layer |
| --- | --- | --- | ---: | ---: |
| Lucrehulk | ![Lucrehulk under direct light](lucrehulk-main.jpg) | ![Lucrehulk in shade](lucrehulk-shade.jpg) | 4,096 px | — |
| Arquitens | ![Arquitens under direct light](lightcruiser-main.jpg) | ![Arquitens in shade](lightcruiser-shade.jpg) | 4,096 px | — |
| Executor | ![Executor under direct light](executor-main.jpg) | ![Executor in shade](executor-shade.jpg) | 4,096 px | — |
| Lambda shuttle | ![Lambda shuttle under direct light](shuttle-main.jpg) | ![Lambda shuttle in shade](shuttle-shade.jpg) | 4,096 px | — |
| Gozanti | ![Gozanti under direct light](gozanti-main.jpg) | ![Gozanti in shade](gozanti-shade.jpg) | 4,096 px | — |
| Light freighter | ![Light freighter under direct light](freighter-main.jpg) | ![Light freighter in shade](freighter-shade.jpg) | 4,096 px | — |
| GR-75 | ![GR-75 under direct light](transport-main.jpg) | ![GR-75 in shade](transport-shade.jpg) | 4,096 px | — |
| IG-2000 | ![IG-2000 under direct light](ig2000-main.jpg) | ![IG-2000 in shade](ig2000-shade.jpg) | 4,096 px | 4,096 px |
| Acclamator | ![Acclamator under direct light](acclamator-main.jpg) | ![Acclamator in shade](acclamator-shade.jpg) | 4,096 px | 4,096 px |
| Core ship | ![Core ship under direct light](coreship-main.jpg) | ![Core ship in shade](coreship-shade.jpg) | 4,096 px | 4,096 px |
| Delta-7 | ![Delta-7 under direct light](delta7-main.jpg) | ![Delta-7 in shade](delta7-shade.jpg) | 512 px | 4,096 px |
| Nebulon-B | ![Nebulon-B under direct light](nebulon-main.jpg) | ![Nebulon-B in shade](nebulon-shade.jpg) | 1,024 px | 4,096 px |
| MC80 | ![MC80 under direct light](moncal-main.jpg) | ![MC80 in shade](moncal-shade.jpg) | 256 px | 4,096 px |
| Venator | ![Venator under direct light](venator-main.jpg) | ![Venator in shade](venator-shade.jpg) | 4,096 px | — |
