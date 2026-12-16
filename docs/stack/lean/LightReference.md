# `proofs/Proofs/LightReference.lean`

The light bench’s rules (`src/lib/light/`). In `physics.js`, a star’s disc drawn at `discOf`’s radiance, E / (π sin²θ), puts exactly E on a face square to it; `f0OfIor` gives a dielectric of index at least one a reflectance in [0, 1); `planetIrradiance` never gives more than the planet’s albedo’s share of the sun while the ship is outside the planet; `penumbraWidth` grows with the gap. In `bsdf.js`, Schlick’s Fresnel stays between F0 and one. In `tolerance.js`, `offBy` measures twice and half as equally far from right.
