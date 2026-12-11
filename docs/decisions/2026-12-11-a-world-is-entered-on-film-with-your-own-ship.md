# A world is entered on film, your own ship drawn live over it, while the world builds behind

## Context

The owner asked (2026-12-10) for “themed loading screens instead of basic ones or more natural cutscenes of the ships going in … It would load in the background like if we crash then the animation would show the ship crashing really hard into the planet and smooth from the universe and fly would show fly and in the background it would load the world while the animation is going. It would be flawless and flow without lag etc and would be unique to each world”. Asked, they chose choices at key moments, Hogwarts first, the full scene every visit, and the middle way between a film and drawing everything live ([the design](../superpowers/specs/2026-12-10-entry-cutscenes-design.md)).

Before it, the way down whited out into a sheet of the cloud’s colour, held until the world drew ([the way down](2026-12-10-the-way-down-goes-on-into-the-world.md)). Hogwarts took 12.8 s in software GL on `low`, most of it behind its own parchment loader. A world’s build runs on the main thread, so anything else drawn there meanwhile stutters.

Three ways were weighed:
- A film alone. It cannot show the visitor’s ship, its paint and parts.
- Everything drawn live on the page. It stutters with the build.
- Everything drawn live in a worker. The whole world would have to be built twice.

Phase 0 measured the middle way in this container (the design, “Phase 0’s findings”):
- three.js runs in a worker, and the map’s ship draws there once `lib/canvas.js` stands in for `document`.
- H.264 decodes at 218 frames a second at 1080p.
- Frames copied out of the decoder (`VideoFrame.copyTo`) keep the worker’s frame times while the page uploads 4096² pictures. A `VideoFrameTexture` does not.

## Decision

A world with an entry cutscene is entered on film. Its scenery is rendered ahead of time from the world’s own engine (`scripts/cutscene-film.mjs`) and decoded in a Web Worker. The visitor’s own ship is drawn live over it in the same worker, by the universe’s own ship code (`universe/shipDress.js`), on an `OffscreenCanvas` the page hands over.

The scene’s clock (`lib/cutscene/clock.js`, proved in `proofs/Proofs/Cutscene.lean`) plays:
1. a first clip;
2. a choice;
3. the branch it picks;
4. a hold, looped while the world builds under it;
5. an outro that ends on the world’s first frame, then dissolves into it.

Hogwarts’ dive is the first. A scene plays only where the browser can play one (`cutscene/can.js`), where the world gate would not ask first, without reduced motion, and with a ship. Anywhere else, the way cover comes as before.

## Consequences

- The wait becomes the scene. The world’s page and module are fetched at the press (`lib/pageAhead.js`), and the first clip as the ship turns to the world, so the page is up under the scene within the dive.
- The ship in the film is the visitor’s own: its kind, build, paint, parts and crew, as the map flies it.
- A world must open on the frame its outro ends on, and wait for the scene’s word where its opening moves (Hogwarts’ `cue`, and its arrival held still).
- The films are committed under `public/films/cutscenes/` until the bucket’s keys are here, and `WORLD_MB` counts them. Hogwarts’ six clips are about 6 MB at 1080p, with 720p copies, and a visit plays four of them.
- Each world needs its own shots, script and films. Rendering a world’s films takes about an hour in software GL.
- The worker and the world still share the browser’s graphics process. While held, Hogwarts’ settle and warm-up go a frame in two.
- Phones never see one: they use the Classic site.

## Revisit when

- A supported browser cannot decode H.264 through WebCodecs: give the films a VP9 or AV1 copy.
- A reading on a real chip or a supported tablet shows the worker’s frames dropping while the world builds.
- The films move to the bucket.
- A world builds faster than its film runs, so the hold never plays and the scene is only in the way: Skip then shows from the start.
