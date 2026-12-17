# The plating at a true plate’s repeat

A generated station’s plating still repeats every 468 m (`src/components/universe/places/stationPlans.js`’s `TILE`, as it was drawn at a middling size). Its plates are therefore 100 to 150 m, where a true plate is 2 to 3 m (`src/data/stationSizes.js`’s `PARTS.plate`). The lane’s measure counts 39 rows out of range for this.

The repeat was tried true in #3340. The plating sets (`docs/assets/space-hull.md`) hold three courses of plates a repeat, so a 2.5 m plate makes a 7.5 m repeat: 546 pixels a metre on High and 137 on Low, against 4.8 to 17 and 1.2 to 4.2 today. Close up, that read as planking, and the hull lost the panels it shows today. The station-plating-shots pair, before and after, shows it. So the repeat was held, and #3340 keeps what does not change the plating’s look:
- the weathering laid by the station’s length (`HullMaterial`’s `place`);
- the far read coarser (`macro`);
- hull sections of 24 m and up.

Owed: the hull kit’s 10 by 10 m platings, whose own plates are 2 to 3 m, with their 256 m tone map (the hull kit’s piece, 7799442933 on #3001, section A). Lay them with `TILE` their 10 m, check that `macroRead` and the tone map keep the repeat from reading from 50 m and from 5 km, and shoot the plating and Falcon pairs again.
