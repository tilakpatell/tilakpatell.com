# `proofs/Proofs/SolarView.lean`

`placeSun` in `src/components/universe/solarLimb.js` scales the Sun about the camera. The scale stays positive and at most one, leaves nearby geometry unchanged, keeps the entire photosphere inside the far plane and preserves its apparent angular radius (`scale_bounds`, `near_unchanged`, `far_clear`, `angular_radius`).

`position` in `src/components/universe/solarSystem.js` uses the current Earth-to-Sun distance as its unit. With the existing [system law](SystemLaw.md), Earth stays at its reference distance and the ordering of distances from the Sun is preserved at each instant (`earth_fixed`, `orbit_order`).
