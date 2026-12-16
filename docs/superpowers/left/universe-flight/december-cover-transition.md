# Keep the desert lit while Low loads its cover maps

At Pelara (latitude 0.3491, longitude −1.1519 radians, 1.8 m up), switch Ultra to Low. In the 480 × 270 software GL survey, the first dark frame averaged 18.26 out of 255 in greyscale, with 85.8% of the pixels below 20. Once Low’s twelve scans loaded, the same camera gave 93.60 against Ultra’s 93.07. See the [ground views](../../evidence/sheets-2026-12/ground.jpg).

Check when the cover array is exchanged in src/astra/render.js. Hold the previous complete set until the replacement can be sampled. Test a cold switch in both directions and check for the sudden loss of light during loading.
