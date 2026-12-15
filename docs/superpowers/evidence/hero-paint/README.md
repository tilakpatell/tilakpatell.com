# The heroes’ painted costumes and eyes: before and after

Pictures for the pull request that painted the other twelve heroes of the 2017 game and mended their eyes ([the asset page](../../../assets/crew-paint.md)). Taken 2026-12-14.

Each pair is the same model (`<hero>.ultra.glb`), the same pose (the game’s idle), the same three cameras (the whole figure, the chest, the face) and the same light, 1,280 × 720. “Before” is the model as it ships; “after” is what `crewPaint.js` makes of it at Ultra: the 8,192 cuts of its costume (4,096 where a part has no larger), its eyes, its eyes’ aim and its teeth.

| Pair | What to look at |
| --- | --- |
| `han-before.jpg`, `han-after.jpg` | Han Solo: the jacket’s stitching and pocket flaps; hazel eyes where there were grey |
| `luke-before.jpg`, `luke-after.jpg` | Luke Skywalker: the vest’s wool and the belt’s metal; blue eyes |
| `leia-before.jpg`, `leia-after.jpg` | Leia Organa: the quilting’s seams and the rank badge; brown eyes that look ahead |
| `chewie-before.jpg`, `chewie-after.jpg` | Chewbacca: the bandolier’s boxes; eyes with an iris where there were two blank balls; teeth no longer a white blank |
| `bobafett-before.jpg`, `bobafett-after.jpg` | Boba Fett: the armour’s chips and the flight suit’s cloth (he has no face to mend) |
| `obiwan-before.jpg`, `obiwan-after.jpg` | Obi-Wan Kenobi: the boots, belt and under-tunic brown where the shipped map has them red; the tunic’s weave; blue-grey eyes |
| `lando-before.jpg`, `lando-after.jpg` | Lando Calrissian: the eyes, rolled up under the lids before, looking ahead; the shirt and the belt’s leather |
| `maul-before.jpg`, `maul-after.jpg` | Darth Maul: the tunic’s folds and the belt (his eyes are his own map and are left) |
| `palpatine-before.jpg`, `palpatine-after.jpg` | Palpatine: the robe’s weave; the eyes, rolled up and grey before, yellow and looking ahead |
| `anakin-before.jpg`, `anakin-after.jpg` | Anakin Skywalker: the leather tabard and the belt; blue eyes |
| `bossk-before.jpg`, `bossk-after.jpg` | Bossk: the flight suit’s cloth and the vest’s ribs (his eyes are his own map and are left) |
| `dooku-before.jpg`, `dooku-after.jpg` | Count Dooku: the tunic and the cape’s clasp; brown eyes |

## How they were made

A page in headless Chromium on software GL (SwiftShader) loads each hero with the site’s own loader (`loadWalrusBody`, its packs’ `idle`) and paints it with the site’s own `paintCrew`, so the pictures show the code that ships and not a stand-in for it. The light is a studio’s, not a world’s: three’s `RoomEnvironment` at 0.55, a warm key and a cool rim, ACES tone mapping. It shows the maps and the eyes; it does not show how a hero reads under a world’s own light, which is still to be looked at on a real card ([the galaxy’s hand-off](../../HANDOFF-galaxy.md), “Left”).

The renderer is the classic one, so skin and hair are the plain GLB’s here in both pictures; on the node renderer the game’s own material draws them. Lando’s cape lies over his shoulder in both pictures: that is how his own idle clip poses it, and it was not changed.
