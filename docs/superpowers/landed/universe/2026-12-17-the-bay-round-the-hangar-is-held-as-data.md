# The bay round the hangar is held as data

**The bay round the hangar is held as data** (2026-12-17, `claude/destroyer-inside-plan-rows`). The plan accepted by ruling 5 (#3001, 7801614720) is now numbers in `src/runtime/imperial/shipPlan.js`, nothing drawn: `PLANNED` (two halls, the well’s gallery, the visitor’s bay), `BAY` (apertures, the well’s middle, the two side doors as joins, 24 berths in four squadrons), `launchPath`, `VISITOR` and `visitorPath`, tested in `bayPlan.test.js`.

- **Measured against the owner’s room.** His aperture’s portal stands at room z −33 (`hangar.js`), hull z −145, so the halls run z −145 … −85 and the gallery z −200 … −145: the design’s table said −141.5, which lies inside his drawn portal. His side doors sit at room z −3, halfway between his racks’ rows at −9.4 and 3.4, clear of his tool chests.
- **The mouth is passed in.** The engagement’s draft #3388 moves `MOUTH` to the well; until it is on `main` the launch paths read `sortieRules.js`’s `MOUTH` as it stands, and the visitor’s path is tested through the plan’s own well middle.
