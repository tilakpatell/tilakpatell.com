# Astra entry and fighter launch

Checked on 2026-12-15 in Chromium with software WebGL.

## Approach by touch

On the Universe map at 768 × 1024, fly the Star Destroyer to Danenor (`E:1,0:256:0`). At the hold the two 127 × 44 buttons sit clear of the touch controls. Both centres hit their own button. Standalone input checks also exercised both choices on a 600 × 960 portrait and a 1024 × 768 landscape screen.

![The two landing choices above the tablet flight controls](offer.png)

## Camera and launch

The isolated camera check ran the map's landing scene against a lit test sphere. The three frames show the hull at 1.5, 5.8 and 13.8 seconds on approach. The last frame holds while the surface loads. These are framing checks. The test sphere has no generated terrain.

![The wide approach](wide.jpg)
![Pass through cloud](cloud.jpg)
![Camera at the final hold](site.jpg)

The launch check ran the flight's camera and actual ship models over a flat test surface. At 1.6 seconds the fighter is visible between the walls of the ventral bay. The exit is 110 m forward of the hull centre. The former offset put the fighter inside the reactor dome.

![Fighter descending out of the model's open bay](launch.png)

## 4K film and stills

Both WebP frames are 3840 × 2160. The [orbital shot](orbit-4k.webp) uses the full Star Destroyer mesh with its 8192-pixel colour map, directional shadows and a curved horizon shaded from the site's Earth and cloud textures. The [bay shot](hangar-4k.webp) stages the in-game fighter launch pose with an independent camera, HDR environment and four-sample antialiasing. The stills are 496,066 and 895,452 bytes respectively. The models and their credits are in [the fleet directory](../../../../public/models/imperial/README.md).

[Watch the three-second orbital camera move](orbit-4k.mp4). The camera pulls back from the hull. The offline render uses the 770,887 triangles of the instanced ship, with light baked from the orbital shot and a separate sky. FFprobe reports 72 silent H.264 frames at 3840 × 2160 and 24 fps in 907,995 bytes. These staged shots show the source assets and framing. They do not measure gameplay frame rate.

For an in-game film, run the development server and use `OUT=/tmp/astra-film node scripts/descent-film.mjs --4k --ship destroyer --capital hover`. Use `--capital setdown` to request the full landing, or omit the two ship options for the standard descent. The script checks the drawing buffer, all three entry shots, the first Astra draw on generated planets and the actual arrival mode. A setdown that becomes a hover stops the export. A successful take writes full-size PNGs and a silent H.264 film in a new folder per take. It requires Chromium and FFmpeg.

## Hull and lighting

I blocked the Destroyer request in Chromium during both a Low hover and a High setdown. Neither exposed a temporary wedge, carrier or fighter. Releasing the request mounted 46,967 instances in each case, plus the fighter on hover. High kept the 8192-pixel colour texture. Both loaded the normal and roughness maps. Both models have 103,659 vertices with a greyscale colour attribute on their main hull. The material keeps that shading. The source has no separate occlusion texture.

The [Imperial II master](../../../../public/models/imperial/star-destroyer.glb) is the file in #2442, Git blob `ac9189b8f658d2a37b9e03b81d9a443460cd40e2`. The refit in #2689 supplies a lookup. It ships no replacement hull.

## Interiors rendered by the tour

The [flight line in the hangar](deck-4k.webp) and [command walk on the bridge](bridge-4k.webp) are frames straight from `src/runtime/imperial/tour.js`. In Chromium on SwiftShader, Ultra rendered both at 3840 × 2160 with four samples per pixel and zero WebGL errors. The viewport was 1280 × 720 CSS pixels. Each capture saved the WebGL drawing buffer directly. The software renderer took 67 seconds for the hangar and 52 seconds for the bridge including PNG encoding.
