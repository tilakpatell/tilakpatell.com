# Bake the Home hull's painted surfaces ahead, as WebP

The Home station's hull on the map paints its five surfaces (`exterior.js`'s `SURFACES`: plating, micro, foil, solar, paint) on a canvas, on the main thread, as you come within 8.7 km. `universe/hullSteps.js` spreads that over frames. The plating alone still holds one frame 107 ms at Low and 195 ms at Ultra the first time, measured in Chromium in the cloud (`claude/home-system-perf-hangar`). Under the owner's rule of 16 December, made ahead of time at the best quality (`docs/health/RULES.md`), these surfaces should be painted once ahead of time at each level's size. They would ship as WebP (colour lossy, normal and ORM lossless) and be decoded off the main thread with `createImageBitmap`. The kit's `createMaps` would then take a file in place of a painter. The same holds for the station's rooms, which paint theirs as you land.

Found beside it: in the dock, `scripts/home-stations-shots.mjs`'s one-frame counts for Home's bay swing between about 300 and 700 draw calls (660k to 1.6M triangles at Low). The swing is the same at either size of the bay, so some frames carry a second pass of the whole room. Which pass it is (a reflection cube's refresh, a shadow, the contact shade) is still to be found, by counting over many frames.

The bay's light, to judge on the owner's GPU against a path-traced render of the same view (the made-ahead rule):
- **The rig.** It is four spots and four points, the kit's limit a room (`station.test.js`), aimed where he aimed them in a room a fifth this size. The light bars on the roof's trusses glow but light nothing; only the room's cube carries them.
- **The mouth.** The sun in through it clips the deck white at Low in software GL.
- **The likely answer.** Light that does not move belongs in a lightmap baked ahead (Blender's Cycles) from every bar, not in more live lamps.
