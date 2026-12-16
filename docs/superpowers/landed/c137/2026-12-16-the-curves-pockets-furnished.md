# The Curve's pockets furnished

**The Curve's ten pockets each have a furnishing of their own** (2026-12-16, `claude/pocket-furnish`; the models in #2914). The owner's landmarks and people in each pocket stay as he made them. Beside them stands one everyday thing, an original design made on Meshy (text to 3D, meshy-7.5, 4k geometry and PBR) and cut to the site's four levels by `scripts/gen3d/web.mjs --ultra`.

- **The ten** (`src/components/universe/landings/landings.js`, each pocket's `models` and `things`): a sandstone trough in Gazorpazorp, a carved garden bench on Planet Squanch, a seed basket on a stand in Bird World, a steel workbench in Gear World, an ore cart on rail on Pluto, a gantry ladder by the rocket on Snake Planet, a marble bench in Nuptia 4, a sun lounger and parasol at the Resort, a rusted mailbox in Earth C-137 and a farm cart on the Purge Planet. Each is placed clear of what was there.
- **The cut the device wants** (`landings/models.js`'s `cutOf`, tested): a url under `/models/gen3d/` is loaded as `lib/three/gen3d.js`'s `gen3dUrl` gives it (`.ultra`, `.hq`, the mid or `.lo`). `landings.js` stays pure data and names the mid cut.
- **Not yet seen on a graphics chip.** Two colours drifted from the asks: the lounger and parasol came out white, not teal, and the gantry plain grey, not white with red bands.

Tests: `landings/models.test.js` (`cutOf`), and `landings/landings.test.js`, which holds each new model's file to being there.
