# Improve the ships a Meshy remake did not beat

These old files were kept because the Meshy remakes were no better: the Executor, the core ship, the Hammerhead, the Munificent, the Sentinel, the Fang and the Hound's Tooth. The Interdictor was also kept; its re-texture smeared and lost its domes.

- **Executor:** its geometry at 4K blurs a 19 km hull. Lay tiling hull plates over the old mesh instead, as the Destroyer's plate layer and the big station's layered material (#2878) do.
- **Hammerhead:** Meshy made the bow plate about half the reference's height three times, once with a Sketchfab model as a guide. That guide was CaptainJamesKirk's "Hammerhead Corvette" (uid `8ca35cee5f614c289a1ff069556fef98`, CC BY).
- **Gauntlet and Punishing One:** no clean reference picture has been found yet.

What failed, so it is not repeated:
- Re-texturing a mesh Meshy did not make smears.
- Two references of one side make Meshy mirror an asymmetric ship. Adding the old file's top and rear renders fixed the Twilight.
- References from different models of one ship fight each other.
