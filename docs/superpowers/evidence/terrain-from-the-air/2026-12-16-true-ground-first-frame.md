# Terrain from the air: `true-ground`'s first frame

Astra's `true-ground` switch (pull request #3077) drawn old against new, in software GL (SwiftShader) in this container on 16 December 2026, so that the shader is known to compile, link and draw. Remade by `SIZE=480x270 ONLY=from-30m FRAMES=8 node scripts/astra-cover-proof.mjs true-ground` (Kora, `u1:mw:0:6`, an ice world; 30 m over its ground, looking 0.08 rad down; Ultra). Old: the flight's set with `relief`, `dunes` and `cover` (the ground's version 9). New: the same with `true-ground`. The measure the switch answers is this folder's README (pull request #3055).

| side | settled | frame median / worst (software GL) | draw calls | triangles |
| --- | --- | --- | --- | --- |
| old | yes | 1.3 / 1.5 | 24 | 47,670 |
| new | yes | 1.8 / 3.1 | 24 | 47,670 |

- The new program compiles and draws on the first try; no extra draw call or triangle (the switch is in the march, not in geometry).
- The near ground moves to the world's own height: the marks on the ice, which the old frame painted on the plane through the eye's foot, stand where the world puts them.
- The ice world still reads as a white sheet with painted dark veins in both frames: that paint is the base shading's (`trLand`'s ice block), which `landforms` (#3032) takes out. This switch fixes where the ground is, not what it is painted with.
- Software GL's frame times say only that the new march costs more; the real cost is owed on a graphics chip: the pass at 30 to 300 m over hills, Ultra and Low, old against new, which the lane's #2900 comment asks for as a PICTURE REQUEST.
