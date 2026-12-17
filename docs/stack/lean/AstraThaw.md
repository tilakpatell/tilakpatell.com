# `proofs/Proofs/AstraThaw.lean`

where Astra’s snow thaws first (`src/astra/surface/thaw.js`’s `thawShare` and its GLSL twin `twThaw`). What is left of the snow, `d · deep − stone · (scan − ½) − bump · max 0 sun · (1 − d)`, is cut against a ground noise by a smoothstep; no snow is none and a full pack covers everything. The share lies in [0, 1] (`share_mem`); a deeper pack never covers less (`mono_depth`); a higher spot of the scan never holds more, so the melt opens round stones first (`anti_scan`); and a bump facing the sun more never holds more (`anti_sun`). <!-- astra -->
