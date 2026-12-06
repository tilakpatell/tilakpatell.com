# No two generated planets alike: giants and their rings from space

Lane P1’s third round, 2026-12-06. It follows [the second round’s design](2026-12-06-planets-unique-round-2-design.md), which gave rock worlds, moons and settled worlds their own faces from space and left the giants as they were.

## What was asked

The coordinator confirmed the lane’s pick: gas giants and ringed worlds, a quarter of the generator’s type weights, were all pale bands round violet or cream with the same storm. Asked for: colour families per giant (ammonia cream, methane blue, sulphur ochre, hot-Jupiter dark and so on); band count and width with turbulence between them; vortex chains, a pole hexagon on some, and the storm’s size and latitude per giant; rings whose gaps, tint, opacity and width differ per world and still read as a ring at low. Under the same guards as before: the canon giants byte-identical, every new term 0 on canon, the node twin with parity cases, the roster lock, ground hash and fingerprint untouched, no new triangles, draws or uniforms, the first sight warmed.

## The design

- **Colour families.** The generator gives giants eight colour slots, a planet’s own shuffled per system so siblings never share one (`variety.js`). `planetLook.js`’s `GIANT_FAMILIES` makes each slot a family: violet (its bands round the planet’s own colours, as before), methane blue, a deep azure, a hot Jupiter’s dark, a pale teal ice giant, sulphur ochre, ammonia cream and a Jovian tan. Each giant turns and lights its family a little its own way, from a stream of its own. Sibling giants never share a family. A ring wears its giant’s pale and dark bands (`near.js`’s `ringColours`), so it takes the family too.
- **Bands and storms.** The band count and turbulence were already per giant. The great storm’s size now ranges from 0.02 to 0.12 and its latitude to ±0.75. The gas family’s one spare param, `pack`, carries three numbers for the shader (`galaxy/bodyFamilyShaders.js`’s GAS):
  - the ovals in a chain of white ovals along a band of its own, each a bright core in a soft halo a little darker than the band, twice as long as tall along the flow (0, or 2 to 5, on about two giants in five);
  - a hexagonal jet round the north pole: a band a few degrees wide, a tone darker than the cap, its edges soft to the pixel, the cap inside a band’s tone, fading as it gets finer than the pixel (on about one in four);
  - how far its bands’ widths wander (0 to 9).

  At 0, which every canon giant is, each is skipped.
- **Rings.** The ring shader (`expanse/scene/ringLook.js`) reads each ring’s own seed, which it already had, for:
  - where within its band it starts and ends, a thin bright band or a broad veil;
  - how many gaps it has and how broad;
  - its density;
  - its tint, ice brighter and bluer or dust thinner and redder.

  Every term is scaled by `uBand`, so a belt’s dust (`uBand` 0) is what it was. There are no new uniforms: one program still draws every ring, and there are no node twins of rings.
- **The node twin** (`galaxy/nodes/bodyFamilies.js`) carries the gas terms line for line, and `scripts/twin-parity.mjs` has a case with every term on.

## Checked

`galaxy/planetFace.test.js` holds four things: the families, each whole; eight sibling giants in eight families; the pack’s ranges; and no pack on any canon giant. The canon giants and a belt’s dust render byte for byte as on `main`, with the parity and the frame in `evidence/planets-unique/round-3/`. Not in scope: a giant’s cloud deck in the flight, which keeps the generator’s palette (`lib/land/flight/generated.js`), a ring’s geometry (the generator’s band), and siblings past eight and a seeded ocean’s own sea (in Left).
