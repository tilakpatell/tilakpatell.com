# One Imperial fleet across the site

## Context

The same ship had different silhouettes at a planet, in traffic and on the flight deck. The owner asked for the detail of the original viewer everywhere outside Battlefront, including the 8K hull, lighting and moving exhaust.

## Decision

Share one model for each ship through the page’s glTF cache. Use the full 8192 × 8192 hull map for the Imperial II at close range on all detail settings. Use each fighter’s own mesh with its cockpit. Retain the small meshes made from the same designs for distant formations. Leave the Battlefront catalogue, physics and game loader alone.

Place the glow on the imported model after fitting the hull so it cannot change its scale. A single transparent draw per powered ship moves a band of light along the engine axes. Reduced motion holds the band still. Parked fighters stay idle.

The Death Star’s inside route also opens the Star Destroyer tour. Load the exterior or each room on demand. The menu links to the bridge, passage, hangar and pilot seat. The existing phone gate still applies.

## Consequences

The [model files and sources](../../public/models/imperial/README.md) travel with the site. The hull file is 7.22 MB on the wire. The decoded colour map alone can occupy about 341 MiB including mipmaps. Instances share maps and geometry. The browser can still limit the maximum texture size. Data saving and small texture limits select smaller room scans. Local suns and skies light the fleet in flight. The tour reproduces the viewer’s light and camera positions.

## Revisit when

Check the map allocation and timing on physical devices if a visit causes a context loss or visible pause. Recheck the engine centres when a hull is re-exported.
