# The Home station reviewed: the level in force, the mirror’s size, the telescope, and pictures at 4K

**The Home station reviewed before it landed** (2026-12-15, `claude/home-stations-9j-home`; [the map](../../../architecture/universe-home-stations.md#home-the-concourse), [how a station is photographed](../../../architecture/universe-home-stations.md#how-a-station-is-photographed), [the pictures](../../evidence/home-stations/2026-12-15-home-at-4k.md)). The port on `claude/home-station-home` (`a7e6eb0d`, written by a helper stopped before it reported) was brought onto `main` and read as a stranger’s pull request against the owner’s source (`claude/hangar-source` at `7cff4296`), by two readers and in a browser.

What held: Projects builds as before (the build’s order, zones, sun, cones and rigs line for line; its moved files differ in their imports alone); Home’s rooms, rigs, exposures and 23 props match his, the bay is 72 by 104 by 24 m with a mouth 50 by 16 and pads of 21, 9 and 9 m, every doorway stands on both its rooms, a walker reaches all seven rooms and every place to stand, and no word is copied from his `content.js`.

What was wrong, each with a test that failed first:

- The dock never sized the floor’s mirror: 64 by 64 at every level, Projects’ too, on `main`. `home/station/scene.js` hands the stage the drawn size before the first frame and when it changes (`scene.test.js`).
- The dock handed the renderer’s tier, which says high at Ultra, so Ultra was built at High’s row. The level in force (`lib/device`’s `detail`) now goes from `scene.js` through the dock, `homeDock.js` and `homeDress.js` to the stage and the contact shade (`scene.test.js`, `home/stationScenes.test.js`).
- A build that threw left a dark, half-made station and said nothing; a station let go freed only its maps. It is said, taken out and freed; everything under the root is freed (`scene.test.js`).
- The orrery’s panel said the stations ring the sun, its card that they orbit Earth: the panel takes the card’s words (`station/home/data.test.js`).
- The telescope called a camera flight the dock does not have. It is the fifth thing to do, as his copy has it (`home.test.js`).
- The fixture’s film pass did not compile (three’s colour-space chunk included twice): `scripts/station-check.mjs --more "tone=film"` draws, and the fixture stages Home (`station=home`).
- The landing’s recorder forced 800 by 450. Pictures and films are held to 3840 by 2,160 by `scripts/lib/capture.mjs` (`capture.test.mjs`), films stepped on Chrome’s virtual time.

Not changed, written down: Projects’ page screen ([left](../../left/home-insides/projects-page-screen-is-never-drawn-and-would-share-its-wall-with.md)). Whoever walks in the pictures is the fallback figure (the crew’s models are not in the repository: the on-foot lane’s). No graphics chip here: the dock holds only Low on this machine ([left](../../left/home-insides/the-dock-at-high-and-ultra-photographed-at-4k-on-a-machine.md)).
