# `proofs/Proofs/DistantSky.lean`

`skyRadius` in `src/lib/space/apparent.js` sets the radius of a disc as the ship approaches. The radius starts at the distant scale and reaches the body’s full radius (`radius_far`, `radius_near`). It stays between those limits (`radius_bounds`). Increasing the near share can only increase or preserve the radius and area (`radius_mono`, `area_mono`). With the smooth transition from one to two approach distances, the disc never grows as the ship moves away (`radius_anti`).
