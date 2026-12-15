# Astra's lava: the switch off and on

2026-12-15, branch `claude/astra-lava`. Vey (`u1:mw:0:0`, a tidally locked lava world, its night side), software GL (SwiftShader) at 1280 × 720, Astra's renderer on a host's (`scripts/astra-hosted-orbit.mjs`), Astra's pictures from its repository at c34ad4b. `none` is every switch off (the baseline, a9405ee); `lava` is `--elevate lava`. `low` is Astra's Eco (quality 0.22), `high` its Ultra (1).

- **Ground** (`ground-*.jpg`): 150 m over Vey's shield vent @0:89's flow field, at -101.05357°, -0.31653°, heading -1.34 rad, pitched -0.105 rad.

  `node scripts/astra-hosted-orbit.mjs --astra <Astra checkout> --at u1:mw:0:0 --ground --lon -101.05357 --lat -0.31653 --km 0.15 --look -0.105 --heading -1.34 --no-thing --quality 0.22 [--elevate lava] --out lab/lava --name ground-<e>-<level> --wait 20000`
- **Orbit** (`orbit-*.jpg`): over -101°, 0° at 1.5 radii.

  `node scripts/astra-hosted-orbit.mjs --astra <Astra checkout> --at u1:mw:0:0 --lon -101 --lat 0 --off 1.5 --no-thing --quality 0.22 [--elevate lava] --out lab/lava --name orbit-<e>-<level> --wait 15000`

What it shows. On the ground, the baseline draws no flow at all; with the switch on, the shield vent's active channel runs downhill on the traced route, pools in hollows, older flows lie beside it, and the rock beside the channel takes its light. From orbit, the baseline's glowing crack web across solid ground goes, and only the molten lowlands and their shores glow on the night side, at Planck temperatures. Low and High are the same picture: the switch reads no quality level. Every run: no page error, frames drawn, the renderer given back as it was lent.

Not shown: the flows themselves from orbit (bound only under 300 km), and a real chip's frame time.
