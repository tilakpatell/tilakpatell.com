# W5 sparse orbital atmosphere diagnostic

The exact W5 frame 1 orbital draw supplies 19 raw pixels for 21 requested impact ratios across the sunward and shadowed sides. The diagnostic reads only their EXR ZIP chunks and uses the pinned camera, scene lights and display response. The published v003 terrain bounds bracket analytic datum endpoints near the limb.

The diagnostic measures 550 nm centre transmission of 0.77578 with ozone and 0.79576 without it. Daylight attenuation and spectral single scattering flatten the centre-to-terminator contrast in the sampled display. Twilight scatter on the representative shadow-side interior ray starts above 20 km, and four rays that are fully eclipsed by the planet for both solar discs have zero in-scatter.

Evidence and reproducible inputs are in the master `renders/2026-12-18-fx-W001/air-v003/w5-radial-v002.json`, with the adjacent memory receipt and independent checks under `audit/`. Fourteen focused sparse-reader, transport and geometry checks passed. A new full-frame atmosphere comparison remains open.
