# Houdini space: the first nebula family

The design is [`../../specs/2026-12-16-houdini-space-design.md`](../../specs/2026-12-16-houdini-space-design.md).

- **`2026-12-16-before-after.jpg`.** On the left is today's nursery, the Cradle, close on Ultra (`../deep-space/nebula-cradle-close-ultra.jpg`, `main` before this lane). On the right is the pillar family, seed 1, natural colour. The left is fine turbulence everywhere. The right is the form Houdini adds: dust columns dark against the glow, with rims lit on the side facing the star.
- **`2026-12-16-pillars-{1,2,3}.jpg`.** Three seeds of the family, each in natural colour (Hα red, [O III] teal) and in Hubble's SHO palette. The seeds give two, three and four pillars, with their own leans, heights and globules.
- **`2026-12-16-pillars-1-meta.json`.** The seed's layout, the atlas scales and the Houdini version.

**How they were made:**

```
hython scripts/houdini/space/nebula_bake.py --seed <1|2|3> --res 256 --out <dir>
```

Houdini 22.0.508 cooked the network at 256³ in 4.3 to 5.8 s on the M3 Pro. Each preview is the 256³ atlas read back from its 8 bits and marched offline along −z, with emission and dust absorption (`nebula_lib.march`), then enlarged ×2. Behind the cloud is a glowing far wall. These are not frames from the site: the march does not read the bricks yet (the hook is with the deep-space lane on #3001).

**References:** Hubble's Pillars of Creation, M16 (ESA/Hubble heic1501a), and Webb's NIRCam view (ESA/Webb weic2216a). Two things are still short of them: the finer detail at the scale of the globules, and rims sharper and brighter against darker bodies.
