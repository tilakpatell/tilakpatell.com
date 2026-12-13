# The home stations finished as film models, in code: before and after

The pictures and numbers for [the decision](../../../decisions/2026-12-13-the-home-stations-stay-built-in-code-finished-as-models.md). Software GL (SwiftShader), high, 1440 × 900, `node scripts/universe-check.mjs --quality high --size 1440x900 --frames 3 --poses arrival,overview,station,station-experience,station-projects,station-resume,station-contact,station-terminal`. The before is `main` at 85047d9ba; the after is `claude/home-stations-models` with that `main` merged. Left is before, right is after. Each station is parked at as the autopilot parks (`poses.js`’s `station` and `HOME_STATION_POSES`); the wheel turns and the tiles go round, so the two sides are not the same instant.

## Home’s hub, close

![Home’s hub, before and after](home-hub-close.webp)

Before, smooth grey plastic, six-sided rods and rings. After, plates of many sizes with seams that catch the light, hatches and louvres, darker where the spokes and the collar meet the hub (the baked occlusion), the rods and rings round.

## Home, Experience, the Projects yard

![Home, Experience and Projects, before and after](home-experience-projects.webp)

Experience’s modules and truss and the yard’s frames and half-built hull wear the plating; Experience’s company tiles are in Archivo on dark glass with a thin lit edge.

## The Résumé, Contact, the Terminal

![the Résumé, Contact and the Terminal, before and after](resume-contact-terminal.webp)

Contact’s dish back and yoke are plated. The Résumé’s pose is its hologram, built as before; its dais and the Terminal’s plinth are mostly out of frame, and the Terminal’s dark slab changes least.

## From the opening view

![the home stations from the arrival’s view, before and after](opening-view.webp)

A station is about forty pixels across here: the change is slight.

## Numbers

Each station’s own meshes and triangles, counted in the page (its bay left out):

| station | meshes | triangles |
| --- | --- | --- |
| Home | 7 → 7 | 15,914 → 34,074 |
| Experience | 13 → 19 | 9,770 → 12,658 |
| Projects | 17 → 21 | 16,510 → 25,174 |
| the Résumé | 11 → 11 | 11,860 → 22,308 |
| Contact | 10 → 10 | 13,870 → 20,466 |
| the Terminal | 7 → 7 | 5,760 → 6,328 |
| all six | 65 → 75 | 73,684 → 121,008 |

The ten meshes more are the tiles’ lit edges, drawn only while a station’s tiles show. The whole frame (`renderer.info`, which counts the sky probe’s face a frame too, so a station’s triangles count about twice, and traffic and rocks that move from run to run):

| pose | calls | triangles |
| --- | --- | --- |
| `arrival` | 134 → 127 | 371,588 → 470,030 |
| `overview` | 124 → 119 | 360,920 → 460,972 |
| `station` | 81 → 77 | 187,028 → 288,665 |
| `station-experience` | 85 → 84 | 168,226 → 218,504 |
| `station-projects` | 72 → 70 | 135,702 → 184,130 |
| `station-resume` | 68 → 62 | 129,312 → 180,752 |
| `station-contact` | 67 → 61 | 130,018 → 189,794 |
| `station-terminal` | 80 → 74 | 152,092 → 213,156 |

The frame’s calls fell by about six at every pose though the stations’ meshes rose; the before was served from a second checkout without the webfonts, and the fall is not the stations’. No frame time here is a real chip’s: owed on one, `scripts/perf-probe.mjs`.

The plating downloaded: 157.5 KB before; 241.2 KB on high and ultra, 115.8 KB on mid and low (the `-sm` set). The occlusion bake, in a worker after each station is built: 88,896 corners for Home, about 1.5 s in software GL; the Projects yard, 56,916 corners through a lattice of girders, 4.7 s while the page waited and up to 24 s while it drew a near pose beside it (the worker shares the container’s few cores). Its parts are drawn open until it is done. Landing at Home still runs in, seals, lifts and puts you inside (about 90 s in software GL), with no page error.
