# A ship in the galaxy mirrors the sky it is in

**A ship in the galaxy mirrors the sky it is in** (2026-12-16, `claude/ibl-reflections-1797387034`). In flight in the Star Wars galaxy, a ship's metal and glass used to mirror a stand-in: `systemEnvironment` in `galaxy/scene.js`, which was a dark blue ball with painted sun blobs and a blue blob, made once a system. Now `galaxy/liveSky.js` draws the scene into a cube at the ship, one face a frame, through the universe map's probe (`universe/skyReflect.js`). The cube holds the system's baked sky, its stars, the planet, its moons, the capital ships, the fleet and the gate home. Three's PMREM prefilters it into one target that is reused, so the swap compiles nothing. The planet below and a Destroyer alongside now light a hull's shade in their own colours. The suns' sprites are left out because the key lights carry them, so a star is not lit twice, which is the universe map's rule. The stand-in is kept only until a system's first capture, made at the same PMREM size, and then freed.

| level | cube a face | every | memory held (cube and depth, PMREM and its ping-pong) |
| --- | --- | --- | --- |
| Ultra | 512 | 2 s | 19 MB + 50 MB |
| High | 256 | 3 s | 4.7 MB + 12.6 MB |
| Mid, and any touch screen | 128 | 6 s | 1.2 MB + 3.1 MB |
| Low | 64 | once a system | 0.3 MB + 1.4 MB |

Before this, the stand-in held 6.3 MB on every level. A capture adds one draw of the scene per frame for six frames, then one PMREM pass. Captures stop inside a level's own area (`areaLook.js` owns that environment), in a jump's tunnel, and at the pace's floor. Checked in software GL at Endor, High and Low (software GL does not reach Ultra), at the same camera with the stand-in and with the live capture, with no page errors. Frame times are owed from the owner's desktop. `liveSky.test.js` holds the levels, the suns left out and the single reused target.
