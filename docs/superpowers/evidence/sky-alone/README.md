# Evidence: in space the environment is the sky alone

The universe map’s environment (what its standard materials reflect, and take as light where nothing else lights them) was made from the cube round the ship over a painted scene: the sky at twice its displayed light (three times before the first capture), a star painted 12° across where the key is, and a blue sphere where the old fill was. The cube itself took the home sun’s own disc. So every rough face turned from the sun took the sun again through the environment’s blur, and a nebula lay on stone pinker than in the sky: the asteroids lane saw a pink tint and a pale sheen on its near rocks (pull request #2507). Now the map’s environment is the sky alone at the light it is seen at (`SKY_REFLECT.gain` 1), with no painted star or fill (`createSpaceEnvironment(…, { joined: true })`) and the home sun left out of the cube; the key carries the sun.

`node scripts/one-picture-map-shots.mjs after --only ship-unlit,ship-lit,station-lit,stations-sun --out docs/superpowers/evidence/sky-alone`, High and Low, software rendering at 1,280 × 720, nothing measured on a graphics chip. The `-before` pictures are the one-picture map’s afters (#2563 with Low’s cube), copied here to sit beside these.

| | before (High) | after (High) | before (Low) | after (Low) |
| --- | --- | --- | --- | --- |
| the ship’s unlit belly | 69, 64, 65 | 39, 38, 38 | 58, 55, 54 | 34, 33, 33 |
| the ship’s lit top | 179, 161, 141 | 168, 148, 125 | 170, 153, 131 | 159, 139, 115 |
| the big near asteroid, its back to the sun (`stations-sun`) | 66, 62, 59 | 63, 59, 55 | | |
| near asteroids by the station, sunlit (`station-lit`) | 68, 57, 45 | 65, 54, 42 | | |

- The ship’s shade loses two fifths of its light, the share the painted star and the doubled sky had been giving it, and keeps its panels: its dark is what a hull turned from the sun is in a photograph (`../one-picture-map/reference-nasa-sts108-342-002.jpg`).
- The rocks on `main` read neutral either way (their stone colour is their own, and they took the environment at 0.4); #2507’s near rocks, which showed the pink, are on that branch and are shot again by the asteroids lane once both are on `main`.
