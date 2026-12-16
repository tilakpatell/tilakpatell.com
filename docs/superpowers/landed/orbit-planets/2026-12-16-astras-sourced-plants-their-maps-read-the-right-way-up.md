# Astra's sourced plants: their maps read the right way up

**Astra's sourced plants: their maps read the right way up** (2026-12-16, `claude/astra-sourced-maps-upright`). A fix to the red oak in Astra's stands (#2926) and the black spruce (#2939).

- **The fault.** `src/astra/sourced.js` loaded each species' maps with three's `TextureLoader`, which flips a picture top to bottom by default. A glTF's UVs read a picture from its top-left corner, which is why three's own glTF loader turns that off. So every sourced leaf, needle and bark map was read upside down: the bark ran the wrong way, and a leaf card showed the part of the map below its own.
- **Measured** on the packed files, by the alpha under each leaf triangle's centre, at the oak's `forest-3` middle level: read the glTF way, 100% of the 16,480 triangles of `leaf-01c` land on leaf; read flipped, as the site drew them, 75.4%. So about a quarter of every oak crown's leaves were mostly the gaps between leaves.
- **The fix.** The loader sets `flipY` off on every map it reads.
- **Held by** `src/astra/tests/sourced.mjs`: every sourced species' leaf triangles land on its leaf map read the glTF way up (over 95%, and more than read flipped), and the loader reads maps that way.
- **Not seen** in a frame yet. The pictures waiting for the oak and the spruce (the lane's comment on #2900) show it.
