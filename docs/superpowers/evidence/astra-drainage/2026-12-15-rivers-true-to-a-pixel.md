# Rivers true to a pixel, a finer network (2026-12-15)

The pictures and numbers behind the change to Astra's `drainage` switch that keys a river table to its ground, makes the network 512 nodes a face edge and draws a river's own share of each pixel (`src/astra/drainage.js`, `terrain.js`, `relief.js`). The switch is off by default; nothing here is what a visitor sees today. All of it is software GL (SwiftShader), with no graphics chip: **no frame time here was taken on a real chip.**

![Old against new, Ultra and Low](2026-12-15-rivers-sheet.webp)

## The frames

Pelara (`u1:mw:0:2`), 120 km over 40.8S 154.5W, a lowland of many small rivers, looking 1.35 rad down, a clear sky (`clouds=0`), `elevate=plates,relief,drainage`, the host page of `scripts/astra-hosted-orbit.mjs`. Each is a native 3840 × 2160 frame (the page's own size, scale factor 1, never enlarged), stored as WebP at quality 92 to stay under a megabyte:

| | Ultra (quality 1) | Low (quality 0.22) |
| --- | --- | --- |
| old, `main` at `05e61316` | [old-ultra](old-ultra-120km-3840x2160.webp) | [old-low](old-low-120km-3840x2160.webp) |
| new | [new-ultra](new-ultra-120km-3840x2160.webp) | [new-low](new-low-120km-3840x2160.webp) |

One pixel is about 44 m of ground at the frame's middle. An Ultra frame took 35 to 38 minutes here and a Low one 20.

**Reference, described and not committed.** NASA ISS062-E-121160 (the meandering lower Mississippi from the station; public domain, Earth Science and Remote Sensing Unit, NASA Johnson Space Center) and ISS070-E-34898 (the upper Mississippi). What to look at in them: a river is one unbroken line however narrow, its width steady along a reach; its bends are round, never cornered; tributaries join it at a slant; the land either side is brown and green fields and woods in sharp relief under thin air, and the valley reads as a paler band many channels wide.

## What the pair shows, read at the frames' own pixels

- **Old.** The small streams are hair lines that fade in and out along their length (the stream down the middle of the centre crop is there for a few hundred pixels and gone for the next), at Ultra and at Low alike. A bank was smoothed over a width in the watershed's units, so a stream near a pixel wide was drawn at a fraction of its weight, a different fraction pixel to pixel.
- **New.** Every stream is one unbroken line of even weight, at Ultra and at Low. The rivers are not the same rivers: the network is finer (a node every 20.3 km, from 32.5), so the pair compares how a stream is drawn, not where it runs.
- **Low against Ultra, the same picture.** New Low against new Ultra: mean difference 1.32 of 255, most 29, 0.14% of pixels over 4 levels (old Low against old Ultra: 1.33, 43, 0.23%). Mean colour of the frame 51, 84, 109 at Ultra and 50, 84, 108 at Low.

## What still falls short of a photograph

Said plainly, because the bar is a photograph and a current game, and these frames are neither:

- **The ground is washed blue.** From 120 km the whole frame is a grey-blue (51, 84, 109): the air's haze, the judge's high fault, the clouds and air lane's. No colour of land, no relief, no valley reads through it. A river is a darker line on blue.
- **Rivers corner where reaches meet.** A reach bends between its two nodes and meets them on the chord, so at a node the river turns in a V ([left](../../left/orbit-planets/astra-rivers-no-corner-where-two-reaches-meet.md)).
- **A river is drawn on the ground whatever its height**, so a third of reaches cross ground under their own water line ([left](../../left/orbit-planets/astra-rivers-lakes-where-the-flood-filled-a-hollow.md)).
- **No frame from near the ground.** The river from 2 km (17.15S 26.9W, 851 m wide) was queued at 1920 × 1080 and not drawn before this was written.

## The numbers

- `node --test src/astra/tests/drainage.mjs` (8 pass): 7,091 confluences of rivers draining 16 cells or more (2,397 at 320); 92,631 land nodes walked to the sea with the filled height falling at every step; of 400 nodes of the table with plates none under its ground, 39 of the table the old key would have served; a 10 m stream down a 40 m pixel covers 0.25 of it.
- `node src/astra/tests/drainage-gpu.mjs` (`ok`): depth within 4.9 cm of the CPU at 64 points (8.2 cm at 320, over its 8 cm); the reach's centre line within 0.32 m and its width within 1e-7; cover within 3.0e-4 over 128 streams and pixels.
- `node src/astra/tests/relief-gpu.mjs` (`ok`): 5.81e-5 of the amplitude at 64 points (6.09e-5 before; 6e-5 is the tolerance).
- The table: 24 MiB (9.4), two held (four): 48 MiB against 37.5. Its build: 7.1 s here (2.8), on the calling thread.
- Frame differences by a script over the four PNG frames (largest channel difference a pixel): new Ultra against old Ultra mean 1.17, most 67, 3.85% over 4 levels; new Low against old Low 1.24, 83, 4.11%.
