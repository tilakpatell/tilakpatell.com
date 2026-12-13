# The Experience station’s models

The hall of roles (`docs/architecture/universe-home.md`, “Experience: the hall of roles”) stands a model on each thing a visitor stops at. What the repository already had is used first: the home stations’ own Meshy pieces (`scripts/meshy-home.mjs`: the dish, the rack, the cabinet, the case, the lectern, the sofa) and the galaxy’s astromech, by its address. The thirteen below were made by others and fetched ahead by `scripts/home-experience-models.mjs` on 2026-12-13, into `public/models/universe/home/experience/`: eight of Poly Haven’s at 1K and five from Sketchfab, downloaded with the owner’s token. The script refuses any licence but CC0 and CC BY. Nothing is asked of either service at run time.

Each is saved in three cuts: `<name>hq.glb` (high and ultra: the triangles below, 1,024 px colour and 512 px other maps), `<name>.glb` (mid: the same triangles, 512 and 256 px) and `<name>lo.glb` (low: three-fifths the triangles, 256 px). 3.44 MB the thirteen on high, 1.88 MB on mid, 1.25 MB on low; `index.json` beside them has each cut’s triangles and bytes.

| name | what it is in the hall | the model | its maker | licence | triangles, as it came → the cut | kB: high / mid / low |
| --- | --- | --- | --- | --- | --- | --- |
| `radio` | the receiver in the radar alcove | [vintage_radio_transceiver](https://polyhaven.com/a/vintage_radio_transceiver) | Mateusz Sadek | CC0 1.0 (public domain) | 42,350 → 8,991 | 551 / 256 / 195 |
| `binder` | a binder of radar documents | [binder_notebook](https://polyhaven.com/a/binder_notebook) | DaDrood | CC0 1.0 (public domain) | 18,077 → 2,467 | 119 / 62 / 39 |
| `desk` | the analyst’s desk | [metal_office_desk](https://polyhaven.com/a/metal_office_desk) | Ulan Cabanilla | CC0 1.0 (public domain) | 6,898 → 5,000 | 116 / 70 / 49 |
| `medbox` | a medical device’s case | [medical_box](https://polyhaven.com/a/medical_box) | Ulan Cabanilla | CC0 1.0 (public domain) | 3,718 → 3,000 | 178 / 80 / 48 |
| `ecg` | the patient monitor under review | [ECG Monitor](https://sketchfab.com/3d-models/ecg-monitor-47e72cd57f45414aa82e41342b299b5b) | demagdev | CC BY 4.0 | 14,520 → 9,000 | 136 / 113 / 81 |
| `spectrometer` | the spectrometer on the optical bench | [An optical spectrometer](https://sketchfab.com/3d-models/an-optical-spectrometer-1cb673f9f1044907a6261e4bb8a63464) | Virtual Museums of Małopolska | CC0 1.0 (public domain) | 12,094 → 8,998 | 267 / 164 / 111 |
| `scope` | the oscilloscope on the optical bench | [Oscilloscope U1602B](https://sketchfab.com/3d-models/oscilloscope-u1602b-ad4ed966c87e43c0b2358577d2ba9f73) | Tatyana Volkova | CC BY 4.0 | 3,997 → 3,997 | 163 / 91 / 53 |
| `microscope` | the inspection microscope | [industrial_microscope](https://polyhaven.com/a/industrial_microscope) | Lukas Walzer | CC0 1.0 (public domain) | 16,598 → 8,000 | 232 / 147 / 101 |
| `headphones` | the headphones on the listening stand | [Headphones Free Model by Oscar Creative](https://sketchfab.com/3d-models/headphones-free-model-by-oscar-creative-db92168ca39541939d0110e64a37f92e) | OSCAR CREATIVO | CC BY 4.0 | 58,208 → 9,996 | 284 / 164 / 118 |
| `boombox` | the speaker under test | [boombox](https://polyhaven.com/a/boombox) | Thomas Paul Mouilleron | CC0 1.0 (public domain) | 10,168 → 8,030 | 339 / 174 / 99 |
| `engine` | the turbine engine on its stand | [Turbo schaft engine Ivchenko AL-20](https://sketchfab.com/3d-models/turbo-schaft-engine-ivchenko-al-20-8a417cb6d9244451921e973fa469b43f) | 3dhdscan | CC BY 4.0 | 119,845 → 13,997 | 732 / 370 / 232 |
| `instrument` | a flight instrument in the instrument room | [vintage_spacecraft_instrument](https://polyhaven.com/a/vintage_spacecraft_instrument) | Michał Wiśniewski | CC0 1.0 (public domain) | 13,279 → 6,998 | 236 / 138 / 90 |
| `toolchest` | the tool chest in the instrument room | [metal_tool_chest](https://polyhaven.com/a/metal_tool_chest) | Yann Kervran, John Hutcheson | CC0 1.0 (public domain) | 13,360 → 6,000 | 169 / 100 / 69 |

The credits are in `public/games/credits.json` under `home-experience/<name>`. The four CC BY models (the monitor, the oscilloscope, the headphones and the engine) must keep theirs: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) asks for the maker’s name, the licence and a note of what was changed, which each entry’s `name` says (welded, simplified, meshopt-compressed). [Poly Haven’s licence](https://polyhaven.com/license) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

## The matched set, made on Meshy

Part two (2026-12-13) made one set of six in one look for the daises, a piece a role, on the owner’s Meshy account by `scripts/meshy-home-experience.mjs` (a concept image from words, then a textured model; its task ids in `scripts/meshy-home-experience-tasks.json`), and each took the place of a found piece or a station piece: the radar (SRC, where the station’s dish stood), the desk (Empowerreg, where `desk` stood), the spectrometer (Pendar, where `spectrometer` stood), the headphones (Bose, where `headphones` stood), the engine (RTX, where `engine` stood) and the rack (AWS, where the station’s rack stood; made twice, since its first concept stood its door open into the aisle between the rows). They are saved beside the found ones as `m-<piece>hq.glb` (2,048 px maps), `m-<piece>.glb` (1,024) and `m-<piece>lo.glb` (512, three-fifths the triangles), credited in `public/games/credits.json` as `meshy/universe/home/experience/<piece>`: Meshy paid-plan output, owned by the site owner. 252 credits: 6 an image, 30 a model, the rack twice. The balance read 8,026 before and 7,408 after, other stations drawing on it at the same time.

| piece | triangles (mid) | kB: high / mid / low |
| --- | --- | --- |
| `m-radar` | 7,864 | 1,152 / 418 / 215 |
| `m-desk` | 3,536 | 475 / 191 / 111 |
| `m-spectrometer` | 6,000 | 883 / 285 / 130 |
| `m-headphones` | 6,000 | 696 / 265 / 123 |
| `m-engine` | 9,000 | 1,010 / 425 / 202 |
| `m-rack` | 4,996 | 717 / 247 / 120 |

The found `desk`, `spectrometer`, `headphones` and `engine` are kept in the repository and in the credits, no longer drawn, so a cut can be put back by its name in `home/experience/dioramas.js`.
