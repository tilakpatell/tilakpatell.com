# Shade keeps its form: the shadow colour tints the light a shaded point still takes

## Context

The owner, 2026-12-13: “audit everything in the site to understand how we can change this from looking like a … web game in the 2010s to making it like really good on the web and high def.” The audit ([the note](../research/2026-12-13-high-definition-audit.md), “The short answer”, first of five) found the largest single cause of the flat look in the house look itself: `src/lib/three/house.js` and its node twin replaced a shaded point with its albedo times the shadow colour. Inside shade a normal map, an occlusion map, the sky’s light from one side more than another and every highlight were thrown away, so a scanned world read as painted wherever the sun was not (Hogwarts’ trunks and lawn), and a painted one lost the little relief its grain gave it. `house.material()` was Lambert only.

That flat shade was chosen ([the house look’s design](../superpowers/specs/2026-10-07-house-look-design.md), 2026-10-07; kept by [the house style](2026-12-06-the-house-style.md)) for three things: shade as a colour and never grey, fog that takes the sky’s colour, and one look across worlds. Those still hold; the flat was the means, not the end.

## Decision

1. **The shadow colour tints the light, not the albedo alone.** In shade the house now draws the light three worked out for the point (the hemisphere’s, the probe’s or the environment’s diffuse, after its normal map and its occlusion; a highlight) times a tint, the shadow colour over the light the sky alone gives an open face (`light()` measures it: the sky light and ambient over π, and an HDR environment’s mean radiance). An open face in shade looks as it did; a face turned from the sky, a crease, a corner the occlusion darkens or a normal map’s relief now reads, still in the shade’s hue. The tinted light is held under `LOOK.formCap` (2) times the flat shade, so a glint cannot blow a shadow out.
2. **One number between the two.** `LOOK.form` mixes the flat shade (0) and the formed one (1); a world can ask for the flat one with `house.set({ form: 0 })`. The default is 1. A world that gives `light()` no sky light has nothing to measure shade’s light against and keeps the flat shade, as does a material `lib/three/light/finish.js` has taught, whose shade has its own form already (the probe’s tint by its normal, multi-bounce occlusion).
3. **A standard variant.** `house.material({ standard: true | { roughness, metalness } })` is a `MeshStandardMaterial` in the look (rough 0.6, not metal, unless it says), for a surface that should take a highlight; without `standard` every caller gets the same Lambert and program as before.
4. **Proved and twinned.** The blend is stated over the reals in `proofs/Proofs/HouseForm.lean`: the GLSL’s way of writing it is the blend, no form is the old flat shade, an open face is unchanged, more light is never darker, and deep in shade two points the light reaches differently stay apart. The node twin writes the same blend; the twins’ tests hold their uniforms to the same values.

This revises the design’s “shade is a colour: `mix(light, albedo × shadowColour, shade(k))`”: shade is still a colour, now laid over the light rather than in place of it.

## Consequences

Every world on the house look changes where it is in shade. The cost is a multiply, a `min` and a `mix` a fragment, and two uniforms. `scripts/gpu-parity.mjs`’s pictures of main move on purpose. Worlds that set `uLookRef` by hand after `light()` (the Shire inside Bag End, the Road’s floor) keep the sky light `light()` last measured. A world whose scene has an environment it does not hand to `houseOn` takes that environment’s light in shade without it in the measure, so its shade is lighter than before: give it `env`, or `set({ form })` lower.

## Revisit when

The owner names a world whose shade should stay painted flat, or a world whose shade reads too light or too busy beside its sunlit ground; or frame times on a real chip (`scripts/perf-probe.mjs`) show the shade’s few instructions.
