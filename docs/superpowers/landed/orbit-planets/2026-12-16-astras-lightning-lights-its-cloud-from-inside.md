# Astra's lightning lights its cloud from inside

**Astra's lightning lights its cloud from inside** (2026-12-16, `claude/astra-lightning-glow`, on `claude/astra-storm-front`). The air lane's fifth natural event of the air. When a flash happens is the weather's (`v.flash`); how it lights the storm is the air's.

- **`src/astra/bolt.js`** (tested in `src/astra/tests/bolt.mjs`). A flash's channel stands in the storm, from the cloud's base (1.2 km) to 7 km in its body.
  - Its light reaches each cloud and rain sample round it as from a line source.
  - It falls with the square of the distance, and inside the cloud over the 3 km a cloud carries a flash's light before it leaks out. Seen from space, a flash lights a spot about as wide as the cloud is deep (Thomason and Krider 1982).
  - At its peak a return stroke radiates about 10^10 W in visible light (Guo and Krider 1982), about the sun's irradiance 1 km from it: 0.64 of it at 1 km, 0.12 at 2, under 1 % past 5.
  - The light is bluish white.
- **Where the stroke stands.** If the weather places one (`lightning: { at, top, power }` on the frame), it stands there.
  - Otherwise Astra puts it in the storm round the place, 4 to 18 km off: on a squall line's band where one is given, and a new spot each flash.
  - A host may give only `{ power }` (and `{ along }` on a line).
- **`src/astra/air.js`**: the cloud block and the rain take the light at their own sample, with the isotropic phase.
- **`src/astra/cloudpass.js`**: while a stroke stands in the march, the film's full-frame wash keeps a quarter of its brightening, for the ground's flash light. The cloud's own glow is the march's.
- **Shown.** `scripts/lib/cloud-shots.mjs`'s `storm-night-dark` and `storm-night-flash`: the squall line by night from the tundra, 15 km off, between flashes and at a flash straight ahead in it.
- **Cost.** Without a flash, one uniform test a cloud and rain sample. During one, a clamp, a length and an exponential.
