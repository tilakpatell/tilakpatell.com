# The galaxy's places are sized to an older ruler

`galaxy/places.js` sizes its places (`PLACE_KINDS`, line 41) by "a Star Destroyer's 1,600 m being 16": 100 m a map unit. The galaxy draws on the one metre now, `MAP_METRE` (0.027 units a metre, `systems.js`'s `mapLength`), where a Star Destroyer is 43.2 units. So everything sized by that comment is drawn 2.7 times smaller than it says. Its "frigate's hull is 3 or 4 long", meant as 300 to 400 m, is 111 to 148 m. An outpost is 330 m across its rings (`nodes/placesDraw.js`).

Found by the space stations' measure (`node scripts/stations-measure.mjs`, its galaxy rows; #3326). Likely fix: restate each kind's `r` and `reach` in metres on `MAP_METRE`, and size the drawn pieces in `placesDraw.js` to them.
