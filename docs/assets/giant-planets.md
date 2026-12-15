# Saturn, Uranus and Neptune: generated from measurements

No space agency has published a global map of these three planets’ cloud tops at the size the universe map needs: Hubble’s are 1,800 and 721 texels across, and Cassini never made one of Saturn ([the inventory](../research/2026-12-14-real-bodies-inventory.md)). The owner, 2026-12-14: “If you can’t find it generate high res and try your best needs to be AAA highest quality”. So [`scripts/giant-maps.mjs`](../../scripts/giant-maps.mjs) makes Saturn, Uranus and Neptune at 8,192, with 4,096, 2,048 and 1,024 cuts of the same map for the other levels, from what has been measured, offline, with no outside service, the same bytes from the same inputs. [`solarMaps.js`](../../src/components/universe/solarMaps.js) marks them `modelled`, so a scene knows the fine detail is made.

## What is measured, and what is made

| Part of the map | Where it comes from |
| --- | --- |
| Colour by latitude | measured: [Hubble OPAL](https://archive.stsci.edu/hlsp/opal) 2026 global maps, three filters each, the median of every row of latitude (Simon et al. 2015; DOI 10.17909/T9G593; CC BY 4.0). Rows the rings cross on Saturn, and the dim rows at the edge of what was seen, are left out and filled along the profile |
| The colour’s balance | measured: the disc’s mean colour in a spacecraft’s photograph: Cassini’s portrait PIA06193 for Saturn, Voyager 2’s PIA18182 for Uranus and PIA01492 for Neptune (NASA/JPL) |
| How strongly Saturn’s bands show | measured: the brightness contrast down the lit disc of Cassini’s portrait, 2.4 times that of Hubble’s 2026 profile; the profile’s is scaled to it, its hue left as Hubble’s (scaling each colour by its own made stripes of pink and green that no photograph shows) |
| Where clouds are stirred | measured: the wind by latitude. Saturn: Hubble 2018 to 2025 ([Zenodo 10.5281/zenodo.18362806](https://zenodo.org/records/18362806), CC BY 4.0). Uranus: Sromovsky et al. 2015’s ten-term fit (arXiv:1512.05009, table 5). Neptune: Sromovsky et al. 1993’s Voyager fit, as quoted by Fitzpatrick et al. 2014 (arXiv:1312.2676). Eddies are laid on the flanks of the jets, where the wind changes fastest with latitude |
| Saturn’s hexagon | measured place and shape (78° north, six straight sides), judged from above beside Cassini’s PIA21611 (NASA/JPL-Caltech/Space Science Institute/Hampton University). Every band within about nine degrees of the jet is laid out on hexagons (`hexagonal`: a texel looks up the latitude its hexagon crosses at a flat, r cos φ), so the jet and the bands either side run straight with corners 15% farther out; the jet is a dark line with a bright one outside, four fainter hexagons nest outside it, the air inside is a share darker with rings round the pole, the eye is dark in a bright ring, and 260 small bright storms from a seed lie inside (`hexTone`, `storms`). Its lines fold with the flow; its colour is Hubble’s 2026 season’s, not Cassini’s blue of 2012 or gold of 2016. A first try, a six-sided bend of ±1.25° in the band, did not read from above |
| A pole or a half never seen | made: the rows as far the other side of the equator. That is Uranus’s whole southern half, turned away from the Sun and Earth for decades |
| The eddies themselves, and the cloud texture they carry | made: a flow laid down from a seed (it is not solved for), through which each texel is traced back to where its cloud started; it takes that band’s colour and texture, so a band’s edge folds and draws out as cloud does |
| Bands thinner than the telescope’s rows | made: a field of latitude, carried the same way |
| Ovals, Neptune’s dark spot and its bright cloud | made, of the kinds each planet shows, placed by hand: no one of them is a storm that was there, except that Neptune’s three are where Voyager 2 saw its Great Dark Spot (21° south), the Scooter (42° south) and Dark Spot 2 (55° south) in one frame |
| Neptune’s bands and methane cirrus | made: see [Neptune](#neptune) |
| Relief | made, and slight: these cloud tops lie under haze |

Saturn’s bands are where Hubble saw them in 2026, near the equinox, so there is no blue northern hemisphere as in Cassini’s 2004 portrait: that was a season.

## Neptune

Hubble’s profile of Neptune is nearly featureless, so what a visitor knows Neptune by is made, from where Voyager 2, Hubble and Webb see it, and judged beside Voyager’s natural-colour portrait (PIA01492, NASA/JPL, public domain) from the latitude Voyager saw it from (`&lat=-25` in the preview). A first try was a flat blue with one dark spot and did not beat the stand-in; what changed (`PLANETS.neptune`):

- **Bands** (`zones`): a share of brightness by latitude laid on Hubble’s profile and carried by the eddies with it: the dark band from 50 to 72 south with a paler collar round the pole inside it, the pale belt from 20 to 45 south, a dimmer equator, darker blue from 45 to 65 north. Darker is deeper blue as well: red falls as the share to the power 1.7, green 1.35, blue 1.
- **Methane cirrus** (`cirrus`, `streaks`, `streakCover`): 110 streaks from a seed, most where Voyager saw them (20 to 42 north, 24 to 48 south), a few long and bright, most short and faint, each a bright core in a glow some times wider, tapered and thinner at its ends. They are laid over the blue as white is (`colour` over the deck by how much they cover), not multiplied into it, which only made a brighter blue; they stand higher in the relief. They are where the cloud was a quarter of the way back through the eddies (`carried`), so they bend with the flow but stay long and nearly straight, as Voyager’s are; carried all the way they folded into curls like Earth’s clouds.
- **The dark spot** 19° by 9.5° at 21 south (Voyager’s was 13,000 by 6,600 km), a deeper blue, with bright cloud along its southern edge, arcs on its northern rim and a streak trailing east; Dark Spot 2 with its bright core; the Scooter.
- **Brightness** (`exposure` 0.72): Voyager’s portrait is stretched until its blue fills the channel, which no albedo does, and at that brightness the disc washes to a pale violet under the preview’s sun. At 0.72 of it the lit disc has the photograph’s hue: red 0.32 of the blue, green 0.48 (the photograph’s 0.28 and 0.46).
- **Limb darkening** is the renderer’s, not the map’s: a map has one brightness a texel whatever the angle. A plain diffuse sphere (the preview’s) darkens toward the limb about as Voyager’s portrait does on its lit side; a scene that places Neptune draws it with no extra brightening at the rim.

## The flow

`eddies` builds a stream function on a 2,048 × 1,024 grid at twelve moments: a band of waves a few degrees wide on each flank of a jet (up to forty, strongest where the shear is), riding at that flank’s wind, with weak small eddies between. The flow is its curl, so it has no divergence: cloud is folded and drawn out, never piled up. Each output texel is stepped back through it 72 times. Only a small share of the wind’s difference between latitudes carries the cloud (`shear`); carried by all of it for the days this stands for, every cloud would be a hair-thin streak. Saturn is stirred gently and drawn out long; Neptune more.

## Verification

```sh
node scripts/giant-maps.mjs fetch <folder>
node scripts/giant-maps.mjs bake <folder>
npx vitest run scripts/lib/sphere-noise.test.mjs src/components/universe/solarMaps.test.js
```

The sources’ sizes and SHA-256 are in `scripts/data/giant-sources.json`. [The pictures](../superpowers/evidence/giant-planets/README.md) set each beside a spacecraft’s photograph.
