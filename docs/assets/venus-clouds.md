# Venus’s cloud deck: generated from measurements

From space Venus shows only its clouds; `venus-*.webp` in `public/textures/solar/` is the ground under them, Magellan’s radar ([the solar bodies](solar-bodies.md)). No global map of the cloud tops is published at the size the universe map needs under terms that allow it here, so [`scripts/venus-clouds.mjs`](../../scripts/venus-clouds.mjs) makes one at 8,192, with 4,096, 2,048 and 1,024 cuts of the same map for the other levels, by the method of [the giants](giant-planets.md): offline, no outside service, the same bytes from the same seed. [`solarMaps.js`](../../src/components/universe/solarMaps.js) names it as Venus’s `clouds` layer (`solarMap('venus', 'clouds', width)`).

## The sources, and why they are not inputs

| Source | Its terms | Used |
| --- | --- | --- |
| Akatsuki’s UVI and IR2 maps (JAXA; the UVI longitude–latitude maps, DOI 10.17597/isas.darts/vco-00016) | JAXA’s [site policy](https://global.jaxa.jp/policy.html): business use needs JAXA’s prior permission, and changes to a work’s meaning are not allowed; DARTS allows research, education and private use without asking | no: a public site that reworks the maps is outside what is allowed without asking |
| Mariner 10’s portrait, reprocessed in 2020 ([PIA23791](https://science.nasa.gov/photojournal/venus-from-mariner-10/), NASA/JPL-Caltech) | public domain (NASA) | as the judge: the colour and how faintly the markings show, from its natural-colour half |
| Mariner 10’s and Pioneer Venus’s ultraviolet frames | public domain (NASA) | none: frames and coarse maps, not a global map at size |

## What is measured, and what is made

| Part of the map | Where it comes from |
| --- | --- |
| The wind that carries the clouds | measured: the cloud tops’ superrotation, about 100 m/s westward, near solid-body to 50°, a jet at the polar collar’s edge, still at the pole (`VENUS.wind`) |
| The colour | measured: the lit disc of Mariner 10’s natural-colour half, a near-neutral cream (`cream`) |
| The ultraviolet pattern | made, of the kinds Mariner 10, Pioneer Venus, Venus Express and Akatsuki show (`absorber`): the dark Y lying on its side across the equator, head at 70° east, arms opening west to 42°; dark low latitudes; the bright polar collars at 55° to 70° and the darker caps inside them; mottled cells at low latitudes; streaks that swing once round the planet and so spiral toward the poles |
| How faintly it shows in visible light | matched to Mariner 10’s natural-colour half: what absorbs ultraviolet takes a share off each colour, blue most (`tint`: red 0.11, green 0.31, blue 0.58 where darkest), so it goes peach; white bands and greyer lanes at mid and high latitudes |
| How it is folded | made: the giants’ eddy flow (`eddies` from `giant-maps.mjs`), each texel traced back 64 steps |

The deck is near flat, so it has no normal map. The thick haze over the limb is not in the map, which holds one colour a texel whatever the angle: a scene draws it as an atmosphere. The preview draws one with `&haze=0.8`, pale blue-grey, lit as the deck is, thickest where the line of sight grazes it.

## Verification

```sh
node scripts/venus-clouds.mjs bake [--width 8192]
npx vitest run src/components/universe/solarMaps.test.js
```

[The pictures](../superpowers/evidence/venus-clouds/README.md) set it beside Mariner 10’s frame and the stand-in.
