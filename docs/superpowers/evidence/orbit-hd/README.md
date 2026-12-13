# Generated worlds from orbit, in high definition

The high-definition audit’s lane for generated worlds (2026-12-13, [the audit](../../../research/2026-12-13-high-definition-audit.md), pull request #2007). What changed is in `HANDOFF-endless-universe.md` and [the record](../../landed/universe.md) (“Generated worlds from orbit in high definition”); this page is the pictures and the numbers. Every picture is headless software GL (SwiftShader) in a container with no GPU: no frame time here is a real chip’s.

## The pictures

[sheet.jpg](sheet.jpg): four generated worlds (Quame, a rock world; Huanyahquoh, a desert; Zheizhi, an ocean world; Zhuxiohua, an ice world), a row each, on High. Columns, left to right: `main` parked beside (3.5 radii from the middle, the world filling the frame), this branch parked beside, `main` close (1.5 radii), this branch close.

Made by `node scripts/planet-look-sheet.mjs --names Quame,Huanyahquoh,Zheizhi,Zhuxiohua --disc 720 --near <3.5|1.5> --orbit <512 on main|1024>` (the sheet’s `--orbit` wears each world’s own map, baked as its worker bakes it), on `main` at `e05941a9` and on the branch.

What to look for: on `main` the ground is the map’s blur with a grain over it, coasts melt into the sea, and the rock world’s fissures are smears. On the branch the map has four times the texels; the coasts wander at the pixel with no staircase from the texels’ grid; the rock world’s fissures are crisp and its family’s craters show; the desert’s dunes run across its sand; the ice world catches a sheen round the sun’s highlight; the clouds are shaded where more cloud lies toward the sun.

## The numbers

| | before | after |
| --- | --- | --- |
| a map’s bake in the worker (Node, one thread, six planets) | 512 × 256: 1.8 to 2.2 s | 1,024 × 512: 7.0 to 7.9 s (256 × 128, Low and Mid: 0.5 s, unchanged) |
| the first picture on High and Ultra | the 512 × 256 bake | the same 512 × 256 bake, at the pool’s first priority; the 1,024 × 512 one is asked only once the world is 200 px tall (`FINE_PX`), behind every first map |
| texture held a world, colour and relief with their mips | 1.4 MB | 5.6 MB once its fine map is in (only a world that grew 200 px tall); 1.4 MB before |
| the map cache’s ceiling | 16 maps | 16 maps’ worth of 512 × 256 (a 1,024 × 512 weighs four): the same memory |

Twin parity (`node scripts/twin-parity.mjs galaxy-bodies`, the node side on WebGL 2): `orbit-map-high` 50.7 dB, 0.05 % off (its map made in the case, in the bake’s layout). The rest of the set as before; the two night cases (22 to 25 dB) and the Mid ones (about 30 dB) draw canon looks or the Mid path, which this change leaves as they were, and the night cases differ because the node twin has no night-sky term (already so on `main`).

Owed: frame times on a real chip (`scripts/perf-probe.mjs`), High and Ultra parked beside a generated world, before and after.
