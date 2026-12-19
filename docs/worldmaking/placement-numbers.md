# Placement: every number, and where it came from

Part of [placement](placement.md). Every value in `scripts/houdini/world/recipes/tatooine/placement.json` is one of three kinds, and this page says which:

- **measured**: counted on a photograph or read from a paper, with the source;
- **derived**: worked out from other numbers by a formula, given here;
- **chosen**: a judgement, with the reason. A chosen number is a debt: it stands until a photograph or a paper replaces it.

For another planet, keep the formulas and replace the measured numbers with that planet's; the chosen ones are where to look first when a frame looks wrong.

## Fallen rock (`rockfall`)

**Which ground is a face** (chosen). A cell is a face, a place blocks fall from, when its slope is over the bed's own standing angle (`standsAtDeg` in the land's `meta.json`) plus `overStandDeg` (10 degrees), and never under `faceSlopeDeg` (55 degrees) for any bed. A soft bed that stands at 40 degrees sheds at 50; hard caprock only where it is cliff. The first rule (55 degrees for all) dropped nothing from the gypsum marl, which never stands that steep.

**How far apart the joints are** (measured, a paper). Joint spacing grows with the thickness of the bed it cuts, and levels off:

    s = 4.51 t / (6.76 + t)        (s and t in metres; Moenkopi sandstone, doi 10.1016/j.jrmge.2022.11.003)

`jointA` 4.51 and `jointB` 6.76 are the paper's fit. t is the bed's thickness from `meta.json` (topM - bottomM), but no thicker than `layerMaxM` (2 m, chosen): a 10 m unit breaks along its internal partings, not as one layer. Without the cap the medians came out 2.3 to 5.5 m; with it, s = 1.03 m for every hard bed.

**How big the blocks are** (measured, a paper; the shape chosen). The median middle axis of talus blocks is about 1.4 times the joint spacing (`blockOverSpacing`; esurf-9-1073-2021). Sizes are drawn from a Weibull curve of shape `weibullShape` (1.6, chosen to give a long tail of big blocks without many giants) with that median:

    lambda = median / (ln 2)^(1/k)
    D = lambda (-ln U)^(1/k)       (U uniform in 0..1, k the shape)

So a hard bed gives a median of 1.4 x 1.03 = 1.44 m. The land lane's `block` map, the size of fallen blocks it expects on talus, reads about 1.2 to 1.7 m there: they agree. `fragmentShare` (0.5, chosen) of blocks break on landing into pieces with a power-law size (exponent `b` 1.8, from `dmin` 0.05 m up to the block). Beds softer than `hardMin` (0.5) give only chips up to `softMaxM` (0.3 m), power law again. The largest block allowed is `dmax` (8 m).

**How far a block runs** (the method from papers; the numbers partly chosen). Each block falls from a face cell, rolls downhill and stops where its energy line meets the ground. The energy line starts at the height it fell from and drops at the reach angle phi:

    tan(phi) = tan(phiDeg) x (D / phiRefM)^(-phiSizeExp) x exp(N(0, phiSpread))

`phiDeg` 32 degrees at `phiRefM` 0.3 m, so bigger blocks have a lower phi and run farther (`phiSizeExp` 0.1): the big ones end outermost, as on every real apron. `phiSpread` 0.08 keeps two blocks of one size from stopping at one place. The path follows the slope with `momentum` 0.85 and a sideways kick of `wander` 0.1 each `stepM` (0.5 m), on the land blurred over `pathSmoothM` (2 m), for at most `maxRunM` (250 m). A block that climbs back up ground steeper than `reposeDeg` (36 degrees) stops at its foot.

**Landing** (chosen). A block that comes off ground steeper than the face limit onto gentler ground loses most of its height energy on the impact: it keeps

    keep = impactKeep x exp(N(0, impactSpread)) x (D / phiRefM)^impactSizeExp

of it (`impactKeep` 0.3, `impactSpread` 0.4, `impactSizeExp` 0.15), and its energy line starts again from there. Without this, blocks sailed over the talus benches to the valley floor.

**The outer limit** (measured, a paper). No block lies below a line falling `shadowMinDeg` (22 degrees) from the top of the apron (Evans and Hungr 1993; Wieczorek and others, USGS OFR 99-578: shadow angles of 22 to 30 degrees for the outermost blocks). A block that would run past it stops on it. On the mouth apron the 5th percentile of the shadow angle for blocks more than 5 m out is 27 degrees.

## Settling (`settle`)

All chosen, as a rigid-body solve wants them. Stones of `simMinM` (0.3 m) and over are dropped `dropM` (4 cm) above where they were laid, turned by `tiltSdDeg` (10 degrees), and solved by Bullet for `frames` (72, three seconds) at `substeps` (10), density `densityKgM3` (2,300 kg/m3, sandstone), friction 0.8, bounce 0.05, sleeping after `sleepS` (0.5 s) still. The ground they collide with is sampled every `groundCellM` (0.25 m).

## Into the ground (`embed`)

Chosen, to be checked against close photographs. A stone whose lowest point is within `touchM` (6 cm) of the ground sinks by a share of its height that depends on what it lies on: sand 0.35 (where sand is `sandFullM`, 0.3 m, deep or more), gravel 0.18, soil 0.15, talus 0.10, bare rock 0.02, blended by the land's masks, each stone spread log-normally by `spread` 0.35. The contact map's collar reaches `collar` (0.35) of the radius past the stone; its lee tail is `tail` (3) stone heights long; cells are `contactCellM` (5 cm).

## Desert pavement (`pavement`)

**The count** (measured). Counted with `photocount.py` on `refs/ground/DesertPavementMojave2010.jpg` (public domain, Wilson44691), the scale from the boot in it (about 11 cm wide, so 0.0117 cm a pixel, good to some 15%):

| b axis over | stones a square metre |
| --- | --- |
| 8 mm | 1,383 |
| 1 cm | 680 |
| 1.5 cm | 216 |
| 2 cm | 77 |
| 4 cm | 8 |

The largest is 6.4 cm. A log-normal fit gives `d50` 4.9 mm and `sigma` 0.63 (the recipe: 0.005 and 0.65). Stones are instanced from `dmin` (15 mm) at `perM2AboveMin` (216) a square metre, up to `dmax` (8 cm). Below 15 mm the gravel is the surfaces lane's.

**Lying flat** (chosen). Tilt `tiltSdDeg` 2.5 degrees. Each stone is sunk until its top stands `topAboveM` (6 mm, spread `topSdM` 3 mm) above the ground, held between `sinkMin` (0.2) and `sinkMax` (0.7) of its height. `nest` 0.85 of a stone's width must be free for it to lie (rounded edges pass each other); `slideTries` 6; a 1 cm grid (`cellM`).

## Loose stone on open ground (`scatter`)

**The model** (measured, papers). Rock cover on desert surfaces follows Golombek and Rapp (1997): the share of ground covered by stones of diameter D and over is

    F(D) = k exp(-q D),     q = 1.79 + 0.152 / k

with k the total cover. The number of stones a square metre with diameters between D and D + dD is

    n(D) dD = k q exp(-q D) / (pi D^2 / 4) dD

`scatter.py` integrates this over the sizes it lays (`np.trapezoid`) to get the count, and draws sizes by inverting it. k runs from `kFan` (0.05) on an alluvial fan to `kRubble` (0.40) on rubble, blended by the land's masks (the check of the plan, from the same papers).

**The distance rule** (agreed with the surfaces lane and the manager). Within `nearM` (40 m, horizontally) of any stage camera, stones from `nearDmin` (15 mm) up; beyond, from `farDmin` (20 cm) up, to `dmaxM` (2 m). Everything smaller is the surface's texture and displacement. Stones on sand are buried `sandBury` (0.5) of their height; tilt `tiltSdDeg` 12 degrees.

## Plants (`plants`)

**The count** (measured). On `refs/walk/Sidi-Bouhlel-1.jpg` (a gravel fan in Tunisia): the camera's EXIF gives a 10.797 mm lens on a 6.17 mm sensor, so a focal length of 2,800 pixels at full width. Projecting each image row to the ground from that and the camera's height gives 28 shrubs on 135 m2 of fan: `perM2` 0.21. Their crowns measure 20 to 40 cm: `crownD50` 0.3 m, `crownSigma` 0.35.

**Where** (chosen). Plants draw at `overDraw` (2.5) times the wanted count and are thinned, biggest first, so no two stand closer than `spacingCrowns` (2.5) crown widths: their roots compete. Density rises by `wetGain` (2) where water lingers, read from the land's flow (dry under `flowDry` 0.15, wet over `flowWet` 0.45) and from hollows (`hollowDepthM` 0.4 m below the land blurred over `hollowM` 6 m), and crowns grow by `wetCrownGain` (0.8) there. They are cut by `pavementCut` (0.9) on pavement, kept off moving sand over `sandMoving` (0.6) and slopes over `maxSlopeDeg` (40 degrees), and `ledgeShare` (0.15) of the density survives on ledges. On the tile's dry fan the result is 0.20 a square metre against the photograph's 0.21.

**Its sand** (chosen). Each shrub traps a mound reaching `moundReach` (0.6) of its crown's radius past its edge, `moundHeightOverCrown` (0.3) of the crown high, with a tail `moundTail` (4) mound heights long down the land's wind.

## The vaporator's site (`sites.vaporator`)

`heightM` 2.7 m is the height of the props as filmed, from `planet/sizes.json` v3 (3.5 m is the Databank's upper limit, which v2 used). The rest is chosen: a footing of `footingM` (1.2 m); flat ground (slope under `maxSlopeDeg`, 3 degrees, on the land blurred over `flatM`, 4 m); pavement of `pavementMin` (0.5) or more, as an old terrace has; out of the washes (`flow` under `flowMax`, 0.25); seen by `walk` and `over`; `distanceM` (60 m, with `distanceSlackM` 40) from `walk`, so it reads at its true size. The track heads `toward` the Lars homestead: from the canyon mouth (3750, 3300) to (3000, -3600) in `planet/places.json`, nearly due south. Its cost on a `trackCellM` (2 m) grid is 1 + (slope / `trackSlopeDeg`)^2, slopes over `trackMaxSlopeDeg` (25 degrees) shut, a wash crossing `washCost` (4) more, for `trackLengthM` (300 m).

## Washes (`wash`)

The method is from the literature (cluster bedforms, Brayshaw 1984; bars on the inside of bends; imbrication, stones' tops leaning upstream). **The numbers are chosen, not yet measured**: they want a photograph of a dry wash, counted as the pavement was. The channel is `widthM` 9 m wide, `depthM` 0.7 m deep, with `bankM` 1.8 m banks when `--carve` cuts it.

| what | numbers |
| --- | --- |
| keystones | every `spacingM` 7 m on average (gamma, shape 1.6), within `across` 0.25 of the half-width of the thalweg; power law (`b` 2.2) from 0.35 to 1.3 m |
| their clusters | 1 to 3 stoss stones of 0.3 to 0.65 of the keystone, scattered 35 degrees either side of upstream, dipping 18 degrees; 3 to 9 lee stones of 0.05 to 0.2 of it, over 3 keystone heights downstream; the scour, 1.5 heights upstream, cleared of 0.85 of its gravel |
| jams | where the curvature passes 0.035 a metre, 6 to 14 boulders of 0.3 to 1.1 m on the outer bank, dipping 25 degrees |
| bars | inside bends from half of 0.012 a metre; log-normal, d50 7 cm, sigma 0.55, 2.5 to 35 cm, cover 0.6, dipping 15 degrees; fining 0.8 down the bend |
| inner bend | d50 2.5 cm, sigma 0.4, 1.2 to 8 cm, cover 0.45, the bank's side of the bar |
| bed | d50 3.5 cm, sigma 0.6, 1.5 to 20 cm, cover 0.2 in sheets of 0.55 cover, 2 to 7 m long, 0.15 to 0.45 as wide as long, fining 0.6; lone stones 1.6 times coarser at 0.02 cover; all fading over the first and last 12 m |

Stones of `simMinM` (0.25 m) and over in a wash are settled by Bullet.
