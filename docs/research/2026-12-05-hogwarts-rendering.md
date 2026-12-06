# Hogwarts from the lake and the courtyard

How can the castle look convincing from a moving boat and from a few metres away, within the existing browser renderer’s budget?

## Give landmarks recognisable shapes

The Hogwarts Legacy team describes players recognising the castle and then noticing unfamiliar spaces as they wander. From the Black Lake, the Astronomy Tower can serve that purpose through its outline. At closer range, open arches let the player see sky between the piers. Gloucester Cathedral’s cloister shows how window tracery can carry through an arcade and give it a consistent rhythm. These are references for shaping original geometry. [Avalanche interview](https://www.harrypotter.com/features/hogwarts-legacy-interviews-with-the-experts) · [Historic England’s guide to Gothic architecture](https://heritagecalling.com/2022/05/05/what-is-gothic-architecture/)

Two browser projects use procedural geometry for this kind of space. Rotten Souls assembles an open pointed arcade from a kit and scales rendering by device. NAVIS models its vaults as curved surfaces and draws the intricate rose window to a texture. For Hogwarts, spend silhouette triangles on the gallery openings, curved tower roofs and cloister arches. Put the fine lead lines in the window material, where the pixel footprint can control how much survives at a distance. [Rotten Souls](https://github.com/igorjohn/rotten-souls) · [NAVIS](https://github.com/winchxyz/navis)

## Keep surface detail steady in motion

In the exterior castle shader, a slate, a stone block and a diamond of stained glass each have a procedural colour variation. A fragment can sample a different cell on every frame when several cells fit inside one pixel. Calculate derivatives on the continuous coordinates before choosing a cell. Use the resulting footprint to blend colour and glints toward their averages, reduce the tilt of the glass normals and integrate the width of the lead lines across a pixel. The intentional candle animation keeps its own clock. [GPU Gems on filtering procedural patterns](https://developer.nvidia.com/gpugems/gpugems/part-iv-image-processing/chapter-24-high-quality-filtering)

The lake has a different source of movement. Three.js’s Reflector stores a matrix mapping a surface position into the reflected camera’s image. For a lake that reuses a reflection across frames, sample with the matrix from the frame that produced the texture. The castle then stays aligned with its reflection as the player pans between captures. Ripples can still perturb that lookup. [Three.js Reflector source](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/objects/Reflector.js)
