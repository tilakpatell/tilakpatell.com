# `proofs/Proofs/AstraFog.lean`

Astra's fog on the ground (`src/astra/fog.js`'s `fogMean` and `fogDiffuse`, and their twins in `fogGLSL`, behind the `clouds` switch). These are proved:
- **A step's share of the layer.** The profile's integral never falls and over a step rises by no more than the profile at its lower end times the step (`whole_step`). So a step's share, `fogMean`, lies between 0 and the profile at the step's denser end, and within `[0, 1]` (`mean_bounds`).
- **The two-stream's closed forms solve its equations** for a layer that absorbs nothing: `N' = Q e^(−t/μ)` and `S' = −2γN + (γ₄ − γ₃) Q e^(−t/μ)` (`net_solves`, `sum_solves`).
- **The ground's boundary.** The flux up at the top that `fogDiffuse` solves for meets it: up = albedo × (diffuse down + the sun's beam) (`ground_holds`).
- **The limits.**
  - Over a white ground, all of the sky's flux and the sun's beam come back (`white_returns_all`).
  - With no fog, only the ground's own reflection comes back (`clear_returns_ground`).
  - The denominator is positive for a ground no whiter than white (`den_pos`).

<!-- astra clouds -->
