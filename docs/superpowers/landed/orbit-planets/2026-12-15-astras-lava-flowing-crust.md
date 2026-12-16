# Astra's flowing lava: crust that moves, glows at its rims and stands in relief

**Astra's flowing lava** (2026-12-15, `claude/astra-lava-flowing`, after #2750). Under the `lava` switch, from the owner's review: "when flowing it looks flat". Shading and motion only: the flows, their routes and the lava families are as they were.

- **Relief that reaches the picture.** A traced flow's surface normals (the 4096² melt textures' ropy wrinkles) were turned into the world along the vent chart's axes, which are scaled and are zero away from a vent: the whole surface of a traced flow was lit as flat. They are now turned along the raster's own frame (`uBasins[1..2]`), where the skin lies.
- **Plates as slabs.** `lavaPlateField` (`src/astra/lavashade.js`) gives each plate its distance to the seam, that distance's gradient and a number of its own. Plates stand 3 to 10 cm proud of the seams (thicker as the crust ages), each tilted a little its own way, with the wrinkles on top; the relief fades as plates fall under a pixel.
- **Plug and shear.** A Bingham channel's profile (Lipman and Banks 1987, Kīlauea): rafts ride rigid down the middle at the surface speed, and the speed falls to nothing across the margins' shear zones, where plates stretch into lanes. The shear is a two-phase cycle crossfaded so the strain never runs away (a few plates' slip a cycle); in the plug both phases are the same picture.
- **Rims glow, middles are dark.** New crust forms at the opening seams and spreads from them, so a plate is youngest at its rim: its surface temperature runs from the seam's wall (seconds old) to the plate's middle (the channel's crust age, `lavaCrustAge`) as the square of the way in, through `lavaCrustT`. Unresolved, the plate gives its mean radiance weighted by area, not the radiance of a mean temperature.
- **Grazing looks.** A pixel's footprint is now the geometric mean of its length along the view and its width across, so cracks lying across the view stay resolved a few metres off instead of melting into an orange sheet.
- **Glass.** Young crust is glassy (roughness 0.42), dulling to 0.72 over an hour; each plate's tone varies by a quarter either way.

Seen in software-GL frames of `scripts/astra-lava-shots.mjs` (top, close and eye level, Vey at night); the GPU set is the owner's to judge.
