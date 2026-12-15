THE OWNER'S REFERENCE STATION: its source, as published by his own session
========================================================================
What this is: the complete source of the hangar and station the owner built in a separate session ("3D hangar and space station browser app") and holds up as the quality bar for every place on the site. Copied on 14 December 2026 from that session's private artifact, version 1797283378-3c62: index.html and ten modules under js/. Each file carries a .txt suffix here so the site's lint, tests and size measures do not read it as site code; drop the suffix to run it.
What it contains: a hangar, a promenade, four project bays, an observation deck and an exterior that wraps the real rooms; walk mode, 18 interactions, an orbit camera outside.
 index.html      the page, its interface and import map (three.js r170 from a CDN, WebGL 2 only)
 js/main.js      the renderer, the post chain (MSAA half-float, GTAO, bloom, ACES output, grade), quality presets, the loop
 js/kit.js       the builder, materials, zones, and the shader patches (one onBeforeCompile: box-projected environment maps, the planar floor reflection, a detail-normal layer)
 js/tex.js, tex2.js  procedural PBR texture painters, deterministic, drawn on canvas at load
 js/world.js     the rooms
 js/exterior.js  the outside
 js/dress.js     dressing
 js/exhibits.js  the exhibits
 js/interact.js  interactions
 js/data.js      all the portfolio content
Not here: its ship model (a Meshy GLB held as an artifact asset); the site has its own ships.
Its author's own notes: metres, Y up; tested only on a software renderer, no real-GPU numbers; the custom pieces go through onBeforeCompile and so have no node (WebGPU/TSL) twin yet.
See also, beside this folder: reference-01.jpeg to reference-15.jpeg (its pictures), BRIEF.txt (the brief for lanes building to this bar), and ../studies-partial/hangar-gap.json (a reading of this code, a reading of the site's own hangars, and a diagnosis of the gap).
