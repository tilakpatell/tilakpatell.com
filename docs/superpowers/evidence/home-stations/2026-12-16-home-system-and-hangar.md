# The home system and the Home hangar, 16 December

Software GL (SwiftShader, no graphics chip), Low, 1280×720, on `claude/home-system-perf-hangar`. These pictures show what changed, not how it looks on a real chip. The 4K pictures from the owner's RTX 5090 are asked for in one desktop proof run: `node scripts/desktop/proof.mjs script --ref claude/home-system-perf-hangar --script home-system-proof` (`scripts/home-system-proof.mjs` runs the probe, then the bay shot, at Ultra and Low).

| | before | after |
| --- | --- | --- |
| the Home station from the map, 300 m out (`scripts/home-system-perf.mjs`'s `station`) | ![before](2026-12-16-home-from-the-map-low-before.jpg) | ![after](2026-12-16-home-from-the-map-low-after.jpg) |
| the Falcon landed, the bay from beside the lobby door (`scripts/home-stations-shots.mjs --views bay --third`) | ![before](2026-12-16-home-bay-low-before.jpg) | ![after](2026-12-16-home-bay-low-after.jpg) |

Flying through the home system (`fly`): ![flying](2026-12-16-home-system-flying-low.jpg)

The numbers:
- **The home system at Low:** sitting, flying and at the station it is 68–98 draw calls and 287–333k triangles a frame, with 253–255 shader programs. Of those triangles the flown Falcon is 102k, already its light cut.
- **The Home hull's build as you come near:** its worst frame drops from 259 ms to 107 at Low and from 411 ms to 195 at Ultra, timed in Chromium on this machine; when warm, from 95 to 43 and from 308 to 119.
- **The bay:** these "after" pictures show a ×1.5 bay that was tried and then dropped. The owner chose instead to keep the bay at the bottom of a full station body, as the others are (decision `2026-12-16-a-home-stations-bay-hangs-at-its-bottom`). The bay is back to 72 by 104 m under 24. The desktop run shows the final look.
- **Ultra:** at 1280×720, and again at 960×540, software GL ran this machine out of memory, so Ultra's frame counts come from the desktop run.

**Final, on the owner's ruling (the bay at the bottom, like the others):**

![the Home station from the map, its bay hung under it](2026-12-16-home-from-the-map-low-bay-below.jpg)

With both bodies back, flying in the home system at Low costs 108–111 draw calls and 379–393k triangles, against 93 and 325k with the two drawn as their hangars alone. That is the cost of the full stations.

**The desktop run came** (run 49914406121, 16 December 21:54 UTC): its numbers, and what each stall was, are [2026-12-17-home-system-on-the-card.md](2026-12-17-home-system-on-the-card.md).
