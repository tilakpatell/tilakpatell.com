# Survey flight, 2026-12-05

The captures use Chromium’s SwiftShader WebGL renderer. The reference is `eef5be23` on `main`. The desktop flew at the mid tier with one device pixel per CSS pixel. The touch run used the low tier, a 390 × 844 viewport and the repository’s `?universe=on` phone opt-in.

## Flight checks

- At the generated asteroid `E:1,0:w4244`, the camera faced the same rock from the same coordinates on each revision. The rock rotates on the shared clock. Its mesh uses one draw and 1,280 triangles. The reference is on the left. [Rock approach](rock-approach.webp)
- A fresh low-tier phone visit to that asteroid originally compiled its `MeshStandardMaterial` during gameplay. Repeating the approach after warming the lattice pools drew one coloured instance with 3,840 indices and zero in-frame shader compilations. The guard logged two off-frame launch compilations.
- On desktop, **Z** returned Cavia and **Set course** started its jump. A touch on **Scan sector** reported progress for sector `E:1,0`. The 202 × 44 px **Set course** button passed a hit test at its centre and a tap started travel to Deselu (`E:1,0:256`). [Touch survey](touch-survey.webp)
- At 960 × 600, a manual approach raised **BRAKE** at about 1.6 seconds to contact. The warning cleared on a safe pass. During a slide, the velocity marker appeared 123 px to the right of the nose. [Braking approach](braking.webp)
- The Sun’s limb was rendered at the same camera position on both revisions. The left panel shows the reference and the right panel shows the updated corona. [Solar limb](solar-limb.webp)

## Frame cost

The home belt uses at most four instanced draws and about 343 KiB of additional CPU storage at the desktop tier to skip off-screen rock instances. The WebGL counters below are whole frames, including post-processing. The belt camera and the planets’ clock were held. The rocks continued to rotate on the scene clock. The belt check uses `node scripts/universe-check.mjs --quality mid --poses belt --level 2 --at 1800000000 --frames 5` at 1280 × 720. On the branch the same pose and quality settings were applied after the rock approach. The rock check parks 4.6 rock radii along +Z from `[61745.40625, -4847.9814453125, 4418.67578125]`, at 1024 × 640. Traffic and generated sectors can change other geometry in an unheld frame.

| View | Draw calls before | Draw calls after | Triangles before | Triangles after |
| --- | ---: | ---: | ---: | ---: |
| Home belt | 47 | 45 | 424,508 | 204,307 |
| Generated rock | 37 | 34 | 53,170 | 47,305 |

The median of five software-rendered belt frames was 1,270 ms on the reference and 1,058 ms on the branch. Other jobs shared the CPU during these samples. Both captures use an internal scene scale of 0.72. The reference is on the left. [Home belt](home-belt.webp)

`node scripts/flight-proximity-perf.mjs [checkout]` measures the CPU time of the flight’s proximity checks. The fixture loads 27 sectors containing 6,854 systems and 26,465 planets. Each run measures 150 updates after 30 warm-ups. In two runs on this shared CPU, periodic checks fell from a median of 10.68–22.20 ms to 0.30–0.31 ms. Ordinary checks fell from 1.37–1.63 ms to 0.09 ms. These timings cover the proximity query alone. Device frame rates need a hardware GPU and a real phone.
