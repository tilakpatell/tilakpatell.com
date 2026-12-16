# The next four of the owner’s stations onto the kit

Projects and Home are on the kit. Experience (`claude/hangar-source` at `7f1c57db`: `hangar-source/app/js/stations/experience.js`, `experience_plan.js`, `experience_dioramas.js`, `experience_wings.js`; its README and 17 pictures), then Résumé, Contact and Terminal (at `7cff4296`: each a module, a plan and its wings, a README and pictures) are not started on `main`: nothing of them is on a branch either, so the next session starts from `main`.

In order, one station a pull request, by [the recipe](../../../architecture/universe-home-stations.md#porting-a-station-onto-the-kit); steps 2 and 3 (his shared shell and props in the kit, the stage taking a module) are done:

1. **First, the walker** ([its own line](the-docks-walker-reading-a-stations-walkmask-and-floory.md)): Experience and Contact have round rooms, Terminal an open well and Résumé two floors, and the dock’s walker reads the plan’s rooms alone. Until it reads the stage’s `walkable` and `floorY`, nobody can be kept out of a well or walked up a stair. Hold it with tests: an upstairs thing cannot be used from below, Résumé’s three upper rooms attach to the scene, a use spot’s floor is its thing’s.
2. Each station’s `home/station/<id>/` (module, `plan.js` with a true-size `HANGAR` as Home’s and Projects’, `data.js` reading `src/data/` with a test a record), its `home/<id>.js` and `home/<id>Scene.js` on `home/station/scene.js`, its row in `scripts/fixtures/station.js`’s `STATIONS` and in `universe/homeHull.js`’s `EXTERIORS`.
3. Contact’s channels are GitHub, LinkedIn and the Contact page only, never an address of a mailbox (hold it with a test, as `home/station/home/data.test.js` does).
4. For each, the pictures: his own, then the site’s after from his stops at Ultra alone and in the dock ([how a station is photographed](../../../architecture/universe-home-stations.md#how-a-station-is-photographed)), and the landing and the launch filmed.

Faults the session before this one reported in its own, lost, ports, to be looked for when each is ported again (none is in `main`’s code): a camera offset that cut the bottom of Contact’s screen; in Terminal a help panel nobody could reach, a stand-in figure left behind, directions the wrong way round, a prompt that did nothing and the Help spot too far from its screen.
