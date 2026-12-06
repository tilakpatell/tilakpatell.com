# No two generated planets alike, round 3: giants and their rings

Lane P1’s third round, 2026-12-06 ([the design](../../../specs/2026-12-06-planets-unique-round-3-design.md)). Every picture is headless software GL’s (SwiftShader). The counts are exact. The compile times are relative.

## The pictures

The before is `main` at `eef5be23` (with `main`’s `src/components/galaxy`, `src/lib/space/planetLook.js` and `src/components/expanse/scene/ringLook.js` in place). The sheets come from `node scripts/planet-look-sheet.mjs --mode giants --count 12 --tier <mid|low>`, `--mode giants --count 2 --names Veehai,Neifouhaeo --aim pole,chain --disc 400` and `--mode canon-gas`. Each giant is drawn on the galaxy’s body shader with its ring as `expanse/scene/near.js` lays one, its band from the generator (`gen/systems.js`’s `ringBandOf`), tilted 0.45 radians toward the camera so its north pole shows.

| | picture |
| --- | --- |
| 12 generated giants and ringed worlds, at mid, before over after | [giants-mid.jpg](giants-mid.jpg) |
| the same at low | [giants-low.jpg](giants-low.jpg) |
| close in, about 400 px each, before over after: Veehai with its pole hexagon (`--aim pole`, tilted 0.95 radians), and Neifouhaeo with its chain of ovals (`--aim chain`, turned to face them) | [close-mid.jpg](close-mid.jpg) |
| the galaxy’s own Endor’s giant, Yavin and Bespin, and a belt’s dust disc, before over after | [canon-mid.jpg](canon-mid.jpg) |

**What to look for.** Before, all twelve were violet or pale cream, with violet rings. After, each has its own family:

| family | giants |
| --- | --- |
| ammonia cream or Jovian tan | Huanyahquoh, Ooiooai, Zhuzhi, Zhaio, Veehai |
| sulphur ochre | Zhuxiohua |
| a hot Jupiter’s dark | Molunlay |
| pale teal | Unvevei |
| methane blue or deep azure | Yunyuquua, Zhaiyfou, Meezhio |
| violet, as before | Neifouhaeo |

Some giants also wear a hexagonal jet round the north pole (Huanyahquoh, Ooiooai, Veehai) or a chain of white ovals (Neifouhaeo).

The coordinator’s review of the first pictures asked for two changes, made here:

- **The pole’s hexagon.** It read as a drawn outline, so it is now a jet a few degrees wide, a tone darker than the cap. Its edges are a pixel or so soft (scaled by the pixel’s own size), its course is six-sided, and the cap inside wears a band’s tone. It fades out when the jet gets finer than the pixel, as on the low sheet.
- **The ovals.** They barely showed, so each is now a bright core in a soft halo a little darker than its band, twice as long as tall along the flow.

The close-ups show both at about 400 px. The rings take their giant’s colours and differ in width, gaps and density: Unvevei’s is a broad veil, Huanyahquoh’s and Zhuxiohua’s thin bright bands. At low the rings still read as rings.

## The canon giants and belts, unchanged

Endor’s giant, Yavin and Bespin, and a ring drawn at `uBand` 0 (a belt’s dust), were rendered at the same pose before and after and compared byte for byte: **0 of 120,000 bytes differ** on each.

- **The giants.** They carry no `pack` (`planetFace.test.js` holds it), and at 0 every new gas term is skipped.
- **The belts.** Every new ring term is multiplied by `uBand`, which is 0 for a belt, so its value is exactly the old one.

The gas family’s shader text moved, so `bodySkin.test.js`’s pinned gas hashes and `bodies.fixture.json`’s Bespin case are renewed with a note. Bespin’s uniforms and defines are the same.

## The node renderer

`galaxy/nodes/bodyFamilies.js` carries the gas terms line for line. `scripts/twin-parity.mjs`’s new `giant-face` case (Yavin’s look with five ovals, the pole hexagon and the widest wander) passes the parity line, and so does the canon `yavin-giant` case:

| case | PSNR | off |
| --- | --- | --- |
| `galaxy-bodies:giant-face` (new) | 57.0 dB | 0.00 % |
| `galaxy-bodies:yavin-giant` | 56.9 dB | 0.00 % |

## The frame

A body in a fresh renderer at 256 × 256, compiled and drawn once:

| look | tier | draw calls | triangles | programs | compile and first frame |
| --- | --- | --- | --- | --- | --- |
| Bespin | mid | 2 | 36,416 | 2 | 131 ms |
| Bespin with every giant term | mid | 2 | 36,416 | 2 | 127 ms |
| Bespin | low | 2 | 36,416 | 2 | 145 ms |
| Bespin with every giant term | low | 2 | 36,416 | 2 | 101 ms |

- **Geometry and inputs:** no new triangles, draws, uniforms or variants. The giant’s terms are a uniform value on the gas program every giant already compiles, and every ring’s text is still the same, so one program draws them all.
- **First sight:** nothing new compiles. `near.js`’s `prepare` readies a giant and its ring off the frame, as before.

## Not checked

A real graphics chip. A giant’s cloud deck in the flight, which keeps the generator’s palette, so a methane-blue giant’s deck is still its violet or cream (in the hand-off’s Left).
