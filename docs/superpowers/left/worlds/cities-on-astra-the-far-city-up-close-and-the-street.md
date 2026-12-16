# Cities on Astra: what is left after the far city

Five things remain after #3102.

1. The city inside Astra’s march, behind a switch `city`. The call site was proposed to the Astra coordinator on 16 Dec: after `intersectTerrain` in `src/astra/shader.js`, with Astra’s own air over it. It runs on a test world first, then on Coruscant’s row with the Atlas worlds lane, drawn beside #2988 from the same pose.
2. The far city at 60 km reads as square tiles. Kinds differ in tone and each district’s inner variety is under a pixel there; it needs ground detail that holds at that scale.
3. From orbit by day, the shot’s own air veils the city. Astra’s air will draw it there.
4. The street kit: its buildings landed on #3194 (sixteen Sketchfab models). Still to do:
   - **Inside Astra.** The host rasterises the kit's G-buffer before Astra's pass; the coordinator was asked on 16 Dec.
   - **Lighter maps for Low and Mid** (1K WebP beside the native ones).
   - **More towers.** Three of the six have only 1K to 2K maps.
   - **Street furniture:** lamp posts, poles, signals.
   - **Scanned materials for the street's ground**, which is the march's plain grey up close. Poly Haven's CC0 library answers from this container (109 brick sets, up to 8K).
5. A compact table encoding. A lot is 64 bytes now, so 25 districts would be about 50 MB of texture.
