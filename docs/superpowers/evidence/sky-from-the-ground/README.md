# The sky from the ground (lane S2)

The pictures and numbers behind `HANDOFF-universe.md`’s “The sky from the ground, lane S2” and `HANDOFF-galaxy.md`’s “The surfaces’ sky, lane S2”. Design: `docs/superpowers/specs/2026-12-05-worlds-space-sky-free-roam-design.md`. Decision: `docs/decisions/2026-12-05-a-generated-planets-hour-is-its-landing-spots.md`.

Everything here was taken in headless Chromium on software GL at 1280 × 720, so a frame’s time is relative, never real. Before is `main` at `70aeb7cf`, served from a second worktree; after is the lane’s branch.

## How to take them again

```
npx vite --port 5188
OUT=lab/sky LABEL=day   node scripts/flight-sky-shot.mjs e:-14,-18:6:0@day e:-14,-20:4:3@day e:-14,-20:4:0@day e:-14,-19:9:0@day
OUT=lab/sky LABEL=night node scripts/flight-sky-shot.mjs e:-14,-18:6:0@midnight e:-14,-20:4:3@midnight e:-14,-20:4:0@midnight e:-14,-19:9:0@midnight
OUT=lab/sky LABEL=dusk  node scripts/flight-sky-shot.mjs e:-14,-18:6:0@dusk e:-14,-19:9:0@dusk
OUT=lab/sky LABEL=num   node scripts/flight-sky-shot.mjs e:-14,-18:6:0 hoth --views north,over
OUT=lab/sky CHROME=/opt/pw-browsers/chromium node scripts/surface-shot.mjs coruscant 0,0,40,0,horizon 0,0,40,90,side,-0.15 0,0,40,200,up,-0.42
CHROMIUM=/opt/pw-browsers/chromium node scripts/twin-parity.mjs surface:sky
```

`lab/` is git-ignored; the strips below were laid side by side from those shots.

## The planet flight: four generated planets

Each strip is before by day, after by day, after at the spot opposite the planet’s noon. Before, a generated planet had no hour: one picture.

| planet | what it is | toward the horizon | looking up |
| --- | --- | --- | --- |
| `e:-14,-18:6:0` Quounmeiei | ice, green air, rings, two moons, snow | ![ice](flight-ice.jpg) | ![ice, up](flight-ice-up.jpg) |
| `e:-14,-20:4:3` Yaixiiooo | lava, ash in the air, no moon | ![lava](flight-lava.jpg) | ![lava, up](flight-lava-up.jpg) |
| `e:-14,-20:4:0` Meefuh | ocean, heavy cloud, three moons, rain | ![ocean](flight-ocean.jpg) | ![ocean, up](flight-ocean-up.jpg) |
| `e:-14,-19:9:0` Heefuhio | desert, amber air, two moons | ![desert](flight-desert.jpg) | ![desert, up](flight-desert-up.jpg) |

Reading the strips: the first panel of each is `main`, so the flat brown disc over Meefuh is the old moon (the crescent beside it is the new one). The coral bars that cross some panels, by day and by night, are laser bolts in flight (`bolts.js`, the strip’s red, unlit on purpose), not rings: Meefuh has none. Where a card says “The dust rises” or “A blizzard closes in”, an occurrence is tinting the air.

A low sun, after only (the ice planet toward its sun, the desert toward and away):

![dusk](flight-dusk.jpg)

What to look for: the dark band where the fogged ground met the dome is gone (the lava planet’s range, the desert’s far dunes); the sun is there; the clouds have a lit side; the ice planet’s rings are a pale arc by day and cut by the planet’s shadow at night; the moons show a phase; the night ground can be walked by.

## The numbers

The same pose on both builds (`--views north,over`: level and due north, then 43° up), the default landing spot, high tier.

| route and view | draw calls | triangles | median frame | worst of 60 |
| --- | --- | --- | --- | --- |
| `e:-14,-18:6:0` north, before | 83 | 672,716 | 1,333 ms | 2,333 ms |
| `e:-14,-18:6:0` north, after | 82 | 700,845 | 1,433 ms | 1,917 ms |
| `e:-14,-18:6:0` over, before | 46 | 352,120 | 33 ms | 67 ms |
| `e:-14,-18:6:0` over, after | 45 | 387,981 | 50 ms | 117 ms |
| `hoth` north, before | 184 | 855,426 | 1,033 ms | 1,283 ms |
| `hoth` north, after | 182 | 882,151 | 1,050 ms | 1,283 ms |
| `hoth` over, before | 49 | 469,422 | 33 ms | 67 ms |
| `hoth` over, after | 47 | 496,147 | 33 ms | 67 ms |

- The dome is one draw of one 32 × 16 sphere on both builds; the calls and triangles that differ are the ground’s leaves and the traffic in view at the frame read. The north views’ frames are the ground’s streaming under software GL.
- Looking up, where the dome fills the picture, a frame on the generated planet goes from two of the display’s frames to three on software GL: the dome’s shader now does real work a pixel (five octaves of cloud, two coarser looks toward the sun, a veil, rings, moons). Hoth’s dome is the string it was, and its frames are the same.
- Hoth’s picture: the sky’s band of the north view is the same to the pixel (0.000 % of it off by more than 8 in a channel); what differs elsewhere is the falling snow and the ground streamed by that frame.
- Nothing compiles after the first frame: the dome is one material with its defines set once from the tier (`skyDefines`), and one uniform moves (the clock).

The low tier, the same poses (three octaves of cloud, no second look toward the sun, no veil):

| route and view | draw calls | triangles | median frame | worst of 60 |
| --- | --- | --- | --- | --- |
| `e:-14,-18:6:0` north, before | 85 | 298,656 | 67 ms | 117 ms |
| `e:-14,-18:6:0` north, after | 78 | 319,137 | 83 ms | 150 ms |
| `e:-14,-18:6:0` over, before | 46 | 183,144 | 17 ms | 17 ms |
| `e:-14,-18:6:0` over, after | 44 | 215,145 | 17 ms | 33 ms |
| `hoth` north, before | 208 | 516,652 | 83 ms | 150 ms |
| `hoth` north, after | 204 | 544,045 | 83 ms | 133 ms |
| `hoth` over, before | 45 | 252,460 | 17 ms | 33 ms |
| `hoth` over, after | 43 | 284,461 | 17 ms | 33 ms |

A frame here is a whole number of the display’s 16.7 ms, so one more or less is a run’s wobble (Hoth’s own, whose sky did not change, moves by as much).

## The Star Wars surfaces

The dome itself, as `scripts/twin-parity.mjs` draws it on the node renderer (left before, right after; the desert’s case turns its stars up to 0.8 to hold them; Bespin’s sun is 7° up):

![the surfaces’ dome, before and after](surface-dome.png)

Both renderers agree after as before: `surface:sky:bespin` 52.7 dB and `surface:sky:desert` 52.6 dB, none off.

In the world, Coruscant’s dusk (stars 0.25), the upper sky cropped at full size, before and after:

![Coruscant’s stars, before and after](surface-coruscant.jpg)

Coruscant’s frames are the same before and after, to the triangle (the shot holds the clock and seeds the random numbers): 1,089 draw calls and 2,617,303 triangles at the landing, 843 and 2,637,375 to the side, 941 and 2,699,801 looking up.

Tatooine, looking up before and after, and toward its two suns after (white and small by the site’s own file; the larger soft discs are the falling sand, which is the weather’s):

![Tatooine](surface-tatooine.jpg)

Tatooine’s frames: 1,372 draw calls and 3,380,374 triangles at the landing before, 1,370 and 3,374,074 after; looking up 1,248 and 3,442,706 before, 1,247 and 3,439,556 after. Dagobah and Mustafar were shot before; after, they pass CI’s “Worlds on the node renderer” check, and neither has stars or a low sun for the change to show in.

The low tier and a phone’s width, the planet flight after:

![low tier, dusk](flight-low.jpg) ![a phone, dusk](flight-phone.jpg)

## The fifty’s horizon, after the owner’s yes

2026-12-05, the same day, a pull request of its own. Asked “Should the roster’s fifty planets get the new horizon?”, the owner said “Yes”. `scene.js` hands the house’s fog the fifty’s two sky colours in the screen’s numbers (`sky.js`’s `shownOf`), as a generated planet’s are; the dome, the light and the scene’s fog are theirs still.

`OUT=<dir> node scripts/flight-sky-shot.mjs hoth tatooine --views north,anti`, software GL, `high`, 1280 × 720, `main` at `486495d4` on the left and the change on the right, the strip of each picture round its horizon: Tatooine away from its suns, Hoth away from its sun, Hoth to the north.

![the fifty’s horizon, before and after](fifty-horizon.jpg)

The darker line where the far ground met the dome is gone on both. Draw calls and triangles as they were: Hoth north 180 and 832,107, away 86 before and 87 after and 839,927; Tatooine away 83 and 778,569. The median frame the same within the scatter (Hoth away 933 ms and 917, Tatooine away 750 and 750). Tatooine’s northward pair is not shown: the before was taken inside a dust storm. Two of the fifty were looked at; `sky.test.js` holds the other forty-eight to the same numbers by their colours.

