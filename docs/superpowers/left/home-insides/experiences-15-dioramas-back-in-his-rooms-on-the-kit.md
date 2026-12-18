# Experience’s 15 dioramas back in his rooms on the kit

#3333 moved the owner’s Experience station onto the kit and took out the old hall’s dioramas, so 15 of his finished models under `public/models/universe/home/experience/` stand in no room: binder, boombox, ecg, instrument, m-desk, m-engine, m-headphones, m-rack, m-radar, m-spectrometer, medbox, microscope, radio, scope, toolchest (each with its `hq` and `lo` cuts). They are kept, not deleted: `scripts/lib/station-files.mjs`’s `KEPT` holds them, so `scripts/lib/station-files.test.mjs` passes while no loader names them.

To do (the space stations’ piece B, first station): put each back in his rooms on the kit where his old hall showed them (`claude/hangar-source`’s `experience_dioramas.js`), each at its true size in metres (`src/data/stationSizes.js`), by `.claude/skills/porting-a-home-station/`. As each is loaded again, take it off `KEPT` (the test fails on a kept model a loader names). Delete no file and no credit.
