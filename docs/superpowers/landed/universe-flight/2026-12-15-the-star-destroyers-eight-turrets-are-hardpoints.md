# The Star Destroyer’s eight turrets are hardpoints

On 2026-12-15, `claude/destroyer-hardpoints` gave the capital lane its mounts. The owner’s hull already has its heavy turrets modelled: four stepped stacks of drums a side along the superstructure’s flank (the file’s `cyl` instances 3 to 34, four to a stack, at x ±207 to ±213 m, z 162, 209, 256 and 303 m, their tops near y 59 to 68 m), with no barrels. So no turret is generated or added (the Meshy jobs that were planned are not submitted): `turretAt(root, id)` (`src/lib/three/hullSurface.js`, re-exported by `destroyer.js`) returns an empty mount at a stack’s top, `port-1` to `port-4` and `starboard-1` to `starboard-4`, bow to stern, to aim, fire from and recoil. `hullSurface.test.js` holds the table.

Left: a mount draws nothing, so a tracking or recoiling gun is not seen; his drums have no barrel to turn. The two ion positions have no drum in the file and no hardpoint.
