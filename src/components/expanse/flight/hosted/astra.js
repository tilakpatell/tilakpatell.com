// Astra's renderer on the flight's own WebGLRenderer, for a hosted planet
// (docs/superpowers/specs/2026-12-14-astra-draws-the-site-plays-design.md,
// parts 2 and 4). Astra's source is the vendored copy (vendor/astra/src, at
// its pin, with the one host patch: docs/stack/astra.md); its pictures are
// the site's own files, by name (./assets.js). Nothing is fetched from
// anywhere but the site.
//
// One Astra a renderer: its programs, its catalogues and its ground program
// are made once and kept for every hosted planet flown on that renderer
// (Astra has no way to free them). Loading starts the moment the world is
// made, which is the moment the visitor commits to the planet: the universe
// builds the flight behind its dive (decisions/2026-12-14-a-generated-planet-
// is-come-down-onto-in-one-shot.md), so the wait is flown through in cloud,
// never stood behind a cover after.
//
// Each frame Astra draws the planet, sky, air, weather and water from the
// site's camera (./frame.js); in the hook before its edge resolve the host
// draws its own things into the same frame, against depth that holds
// Astra's hills (the flight's leaves, drawn to depth alone, are made from
// Astra's own height: lib/land/flight/hosted.js).
//
//   createHostedAstra({ renderer, spec, tier }) → {
//     ready → a promise: Astra's ground program made and a first frame of the planet drawn,
//     progress() → 0…1, stage() → what it is doing (Astra's own words), failed() → an error or null,
//     loaded() → Astra made, its ground program ready and this planet's world stood up (a frame can be drawn),
//     drawn() → whether a frame of this planet has been drawn,
//     draw({ camera, at, ground, time, aspect }, hook) → the frame Astra drew from, or null before it can
//       (camera: the site's three camera; at: the floating origin; ground: metres over the datum under it;
//       hook(gl, v): the host's things, drawn before Astra's resolve),
//     light → the star's direction as a chart vector where the camera last was, or null,
//     dispose() }

import { Vector3 } from 'three';
import { chartOf } from '../../../../lib/land/flight/sphere';
import { assetsOf } from './assets';
import { chartLight, hostedFrame, morningOf } from './frame';
import { levelOf } from './levels';
import { baseOf, worldOf } from './world';

const BASE = `${import.meta.env?.BASE_URL ?? '/'}astra/explorer/`;
const kept = new WeakMap(); // renderer → its Astra, made once

// Astra's modules, in the order its own page loads them: the assets' names and the level's switches set first
async function loadAstra(renderer, tier, stage) {
  globalThis.__ASTRA_ELEVATE__ = [...levelOf(tier).elevate];
  const manifest = await fetch(`${BASE}manifest.json`).then((r) => {
    if (!r.ok) throw new Error(`Astra's pictures are not listed (${r.status})`);
    return r.json();
  });
  window.ASSETS = assetsOf(manifest, BASE);
  const [render, catalog, expedition, generate, tides, meteorology] = await Promise.all([
    import('../../../../../vendor/astra/src/render.js'),
    import('../../../../../vendor/astra/src/catalog.js'),
    import('../../../../../vendor/astra/src/expedition.js'),
    import('../../../../../vendor/astra/src/generate.js'),
    import('../../../../../vendor/astra/src/tides.js'),
    import('../../../../../vendor/astra/src/meteorology.js'),
  ]);
  let hook = null;
  const view = await render.renderer(renderer.domElement, { gl: renderer, noEarth: true, beforeResolve: (gl, v) => hook?.(gl, v) });
  const at = (text, share) => Object.assign(stage, { text, share });
  const loading = (async () => {
    await catalog.catalogs(render.assets);
    view.addPoints();
    at('Compiling the planet', 0.2);
    await view.compile((t) => at(t, 0.3));
    at('Preparing the ground', 0.45);
    let n = 0;
    await view.prepareGround((t) => at(t, Math.min(0.9, 0.45 + 0.03 * ++n)));
    at('Drawing the first frame', 0.92);
  })();
  return { view, stage, loading, setHook: (h) => (hook = h), catalog, expedition, generate, tides, meteorology };
}

export function createHostedAstra({ renderer, spec, tier }) {
  const chart = chartOf(spec.round.at, spec.round.radius);
  const level = levelOf(tier);
  let astra = null, o = null, failure = null, frames = 0, day0 = 0, light = null, made = false;
  let done;
  const ready = new Promise((resolve, reject) => (done = { resolve, reject }));
  ready.catch(() => {});
  const weather = { rate: 1, motion: 'Still', reduced: false };
  if (!kept.has(renderer)) {
    const stage = { text: 'Starting', share: 0.05 };
    kept.set(renderer, { stage, made: loadAstra(renderer, tier, stage) });
  }
  const entry = kept.get(renderer);
  entry.made
    .then(async (a) => {
      await a.loading;
      astra = a;
      o = worldOf(spec.astra, baseOf(spec.astra.k, a.expedition.lookup), spec.name ?? 'hosted');
      // (the visit comes down in the morning: the day of the planet's turn the star stands 0.7 up over the spot)
      day0 = morningOf(o, spec.round.at, { frame: a.catalog.frame, update: (d) => a.generate.updateGenerated(o.star || o, d), light: () => lightOf(o) });
      made = true;
    })
    .catch((e) => {
      failure = e;
      done.reject(e);
    });

  return {
    ready,
    progress: () => (frames ? 1 : astra && o ? 0.95 : entry.stage.share),
    stage: () => (frames ? 'Drawn' : entry.stage.text),
    failed: () => failure,
    loaded: () => made,
    drawn: () => frames > 0,
    get light() {
      return light;
    },
    draw({ camera, at, ground, time, aspect }, hook) {
      if (!astra || !o || failure) return null;
      const day = day0 + time / 86400;
      astra.generate.updateGenerated(o.star || o, day);
      const basis = astra.catalog.frame(o, day);
      const toward = lightOf(o);
      const e = camera.matrixWorld.elements;
      const x = camera.position.x + at[0], y = camera.position.y + at[1], z = camera.position.z + at[2];
      const cam = { at: [x, y, z], right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]], back: [e[8], e[9], e[10]] };
      const f = hostedFrame({ chart, cam, fov: camera.fov, aspect, ground, o, basis, light: toward });
      const water = astra.tides.tides(o, new Vector3(...f.n), f.local, toward);
      const size = renderer.getDrawingBufferSize(new Vector3());
      const v = {
        w: size.x, h: size.y, dt: 0, water, tide: water.level, dayNumber: day, time, obj: o,
        pos: f.pos, eye: f.eye, local: f.local, view: f.view, light: toward, scale: f.scale, shift: 0,
        clearance: f.clearance, quality: level.quality, starPower: 1.55, clouds: true, dpr: 1, exposure: 0.84,
        craft: false, thrust: 0, bank: 0, day: f.day,
      };
      astra.meteorology.weatherClock(weather, v);
      light = chartLight(chart, x, z, toward, basis);
      astra.setHook(hook);
      try {
        astra.view.draw(v);
      } finally {
        astra.setHook(null);
      }
      if (!frames++) done.resolve();
      return v;
    },
    dispose() {
      // (Astra stays made on the renderer, for the next hosted planet; this planet's world is let go)
      o = null;
      astra = null;
    },
  };
}

// (nav.js's lightVector for a generated world: toward its star)
function lightOf(o) {
  if (o.generated && o.star) return o.localPos.clone().normalize().negate();
  return o.pos.clone().normalize().negate();
}

