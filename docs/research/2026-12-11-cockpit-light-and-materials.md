# Light and materials from the crew’s seats

## Question

What can the site’s cockpits borrow from Battlefront II’s lighting so a pilot can read the shape of the dashboard and still see through the canopy?

## Findings

- **Local light can be wrong even when exposure is right.** Over 19 comparable frames, the BF2 web port averaged 0.06 stops below the game. The hangar beyond Hoth’s ice caves was 0.6 to 1.25 stops darker and the floor had lost much of its blue. A fixed camera looking across the doorway exposed the discrepancy. [BF2 visual comparison](https://github.com/tilakpatell/bf2-briefs/blob/main/reports/visual-scoreboard.md)
- **A surface reflects the space around it.** BFEngine attaches a local reflection volume to its parent transform. The web port reconstructs placed boxes with their own filtered cube maps, while baked directional irradiance supplies diffuse light to static geometry. These give an exposed metal rim and its painted surround different responses to the same room. [BFEngine local IBL](https://github.com/tilakpatell/bf2-engine-src/blob/main/Code/Engine/World/Sim/Entity/LocalIBLEntity.cpp) · [BF2 reflection volumes](https://github.com/tilakpatell/bf2-web/blob/main/WebPort/tools/cook-original-world-reflections.mjs) · [BF2 diffuse lighting](https://github.com/tilakpatell/bf2-web/blob/main/WebPort/runtime/enlighten-gi.js)
- **Paint has its own highlights.** One verified BF2 generic object preset defaults to metallic 0 and reflectance 0.5. Smoothness varies across the colour texture’s alpha channel and a separate normal texture describes the surface relief. This lets the finish change across a single coloured part. [BF2 material study](https://github.com/tilakpatell/bf2-web/blob/main/WebPort/validation/2026-10-16-pbr-material-models/README.md)

## Application to the ships

Use each cabin’s window and fixtures to shape its reflections. Give the pane-facing edge of a panel a broad highlight from outside. Let instrument spill reach the lip beneath the instrument and fall away before the footwell. Use roughness to distinguish painted fascias, exposed metal trim and soft padding at the distance they occupy on screen. The pilot and gunner should see those features move naturally across the surfaces as they look around.

Compare the same seat, bearing and shield state before and after a lighting change. Check the instrument face, adjoining panel, shadow under the dash and exterior view separately. The RV’s worn fittings, the Falcon’s busy consoles, the X-wing’s compact instruments and the cruiser’s coloured controls give four different tests of the same rig. [Existing crewed ship design](../superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md)
