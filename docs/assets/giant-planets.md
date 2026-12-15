# Saturn, Uranus and Neptune: generated from measurements

No space agency has published a global map of these three planets’ cloud tops at the size the universe map needs: Hubble’s are 1,800 and 721 texels across, and Cassini never made one of Saturn ([the inventory](../research/2026-12-14-real-bodies-inventory.md)). The owner, 2026-12-14: “If you can’t find it generate high res and try your best needs to be AAA highest quality”. So [`scripts/giant-maps.mjs`](../../scripts/giant-maps.mjs) makes Saturn and Uranus at 8,192 (Neptune’s is not shipped yet: [below](#neptune)) from what has been measured, offline, with no outside service, the same bytes from the same inputs. [`solarMaps.js`](../../src/components/universe/solarMaps.js) marks them `modelled`, so a scene knows the fine detail is made.

## What is measured, and what is made

| Part of the map | Where it comes from |
| --- | --- |
| Colour by latitude | measured: [Hubble OPAL](https://archive.stsci.edu/hlsp/opal) 2026 global maps, three filters each, the median of every row of latitude (Simon et al. 2015; DOI 10.17909/T9G593; CC BY 4.0). Rows the rings cross on Saturn, and the dim rows at the edge of what was seen, are left out and filled along the profile |
| The colour’s balance | measured: the disc’s mean colour in a spacecraft’s photograph: Cassini’s portrait PIA06193 for Saturn, Voyager 2’s PIA18182 for Uranus and PIA01492 for Neptune (NASA/JPL) |
| How strongly Saturn’s bands show | measured: the brightness contrast down the lit disc of Cassini’s portrait, 2.4 times that of Hubble’s 2026 profile; the profile’s is scaled to it, its hue left as Hubble’s (scaling each colour by its own made stripes of pink and green that no photograph shows) |
| Where clouds are stirred | measured: the wind by latitude. Saturn: Hubble 2018 to 2025 ([Zenodo 10.5281/zenodo.18362806](https://zenodo.org/records/18362806), CC BY 4.0). Uranus: Sromovsky et al. 2015’s ten-term fit (arXiv:1512.05009, table 5). Neptune: Sromovsky et al. 1993’s Voyager fit, as quoted by Fitzpatrick et al. 2014 (arXiv:1312.2676). Eddies are laid on the flanks of the jets, where the wind changes fastest with latitude |
| Saturn’s hexagon | measured place and shape (78° north, six sides); drawn as a six-sided bend of that band |
| A pole or a half never seen | made: the rows as far the other side of the equator. That is Uranus’s whole southern half, turned away from the Sun and Earth for decades |
| The eddies themselves, and the cloud texture they carry | made: a flow laid down from a seed (it is not solved for), through which each texel is traced back to where its cloud started; it takes that band’s colour and texture, so a band’s edge folds and draws out as cloud does |
| Bands thinner than the telescope’s rows | made: a field of latitude, carried the same way |
| Ovals, Neptune’s dark spot and its bright cloud | made, of the kinds each planet shows, placed by hand: no one of them is a storm that was there |
| Relief | made, and slight: these cloud tops lie under haze |

Saturn’s bands are where Hubble saw them in 2026, near the equinox, so there is no blue northern hemisphere as in Cassini’s 2004 portrait: that was a season.

## Neptune

The script makes a Neptune too, but it is not baked into the site: a flat blue with one dark spot and faint bright cloud, it did not beat the stand-in on the full disc. Hubble’s profile of it is nearly featureless, so what a visitor knows Neptune by (the streaks of bright methane cloud, the bands of deeper blue) has to be made, and is not yet made well. Its deep blue is the balance of Voyager’s PIA01492, which its caption says was made from two filters; Hubble’s own measurements make it paler, nearer Uranus.

## The flow

`eddies` builds a stream function on a 2,048 × 1,024 grid at twelve moments: a band of waves a few degrees wide on each flank of a jet (up to forty, strongest where the shear is), riding at that flank’s wind, with weak small eddies between. The flow is its curl, so it has no divergence: cloud is folded and drawn out, never piled up. Each output texel is stepped back through it 72 times. Only a small share of the wind’s difference between latitudes carries the cloud (`shear`); carried by all of it for the days this stands for, every cloud would be a hair-thin streak. Saturn is stirred gently and drawn out long; Neptune more.

## Verification

```sh
node scripts/giant-maps.mjs fetch <folder>
node scripts/giant-maps.mjs bake <folder>
npx vitest run scripts/lib/sphere-noise.test.mjs src/components/universe/solarMaps.test.js
```

The sources’ sizes and SHA-256 are in `scripts/data/giant-sources.json`. [The pictures](../superpowers/evidence/giant-planets/README.md) set each beside a spacecraft’s photograph.
