// Astra's renderer on the flight's own WebGLRenderer, for a hosted planet
// (docs/superpowers/specs/2026-12-14-astra-draws-the-site-plays-design.md,
// parts 2 and 4). Astra's renderer is the site's own code (src/astra:
// docs/stack/astra.md); its pictures are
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
//   warmAstra({ renderer, tier, kind }) → { progress(), stage(), parallel() }: Astra begun before a planet is asked for
//   createHostedAstra({ renderer, spec, tier }) → {
//     ready → a promise: Astra's ground program made and a first frame of the planet drawn,
//     progress() → 0…1, stage() → what it is doing (Astra's own words), failed() → an error or null,
//     loaded() → Astra made, its ground program ready and this planet's world stood up (a frame can be drawn),
//     drawn() → whether a frame of this planet has been drawn, parallel() → whether the browser compiles
//     Astra's programs while the page runs on (./progress.js),
//     draw({ camera, at, ground, time, aspect }, hook) → the frame Astra drew from, or null before it can
//       (camera: the site's three camera; at: the floating origin; ground: metres over the datum under it;
//       hook(gl, v): the host's things, drawn before Astra's resolve),
//     light → the star's direction as a chart vector where the camera last was, or null,
//     air → Astra's aerial-perspective volume (src/astra/airvolume.js), or null before Astra is made,
//     dispose() }

// (first: Astra's switches are set before any of its modules is evaluated)
import '../../../../lib/space/astraSwitches.js';
import { Vector3 } from 'three';
import { chartOf } from '../../../../lib/land/flight/sphere';
import { passes, things } from '../../../../lib/three/gpuWork';
import { assetsOf } from './assets';
import { chartLight, hostedFrame, morningOf } from './frame';
import { levelOf } from './levels';
import { BEAT, ahead, nudge } from './progress';

// Whether Astra scatters its own rocks on a world: not on a named one, whose rocks, debris and spires are the
// owner's clutter, carried whole and drawn by the flight (lib/land/flight/namedSpec.js), so its ground has one
// scatter and it is his; unless its row names Astra's stones for it (cover.stones, src/astra/stones.js), as
// Gazorpazorp's does. A generated world's are Astra's alone (its spec carries no clutter: hosted.js)
export const astraScatters = (world) => !world?.named || Boolean(world.cover?.stones);

const BASE = `${import.meta.env?.BASE_URL ?? '/'}astra/explorer/`;
const kept = new WeakMap(); // renderer → its Astra, made once

// the switches a level names that Astra does not have on (`clouds` is Astra's own to put down)
export const switchesMissing = (asked, on) => asked.filter((name) => name !== 'clouds' && !on.includes(name));

// Astra's modules, in the order its own page loads them: the assets' names and the level's switches set first
async function loadAstra(renderer, tier, stage, kind) {
  const manifest = await fetch(`${BASE}manifest.json`).then((r) => {
    if (!r.ok) throw new Error(`Astra's pictures are not listed (${r.status})`);
    return r.json();
  });
  window.ASSETS = assetsOf(manifest, BASE);
  const [elevate, render, catalog, expedition, generate, tides, meteorology] = await Promise.all([
    import('../../../../astra/elevate.js'),
    import('../../../../astra/render.js'),
    import('../../../../astra/catalog.js'),
    import('../../../../astra/expedition.js'),
    import('../../../../astra/generate.js'),
    import('../../../../astra/tides.js'),
    import('../../../../astra/meteorology.js'),
  ]);
  // (the level's switches were set before Astra's first module loaded: lib/space/astraSwitches.js. One that
  // did not arrive would draw another picture than the level names, so it stops the load and says so; `clouds`
  // alone may be put down by Astra itself, on a device without half-float targets: src/astra/cloudgate.js)
  const missing = switchesMissing(levelOf(tier).elevate, elevate.elevations());
  if (missing.length) throw new Error(`Astra did not take the switches ${missing.join(', ')}`);
  let hook = null;
  const view = await render.renderer(renderer.domElement, { gl: renderer, noEarth: true, air: true, scatter: astraScatters, beforeResolve: (gl, v) => hook?.(gl, v) });
  // (with Astra's 'variants' on, its programs are built for this world's kind and this level: render.js's variant)
  view.variant({ kind, quality: levelOf(tier).quality });
  // (where the browser compiles in parallel, the page runs on while a program compiles: ./progress.js)
  stage.parallel = Boolean(renderer.extensions?.has?.('KHR_parallel_shader_compile'));
  const at = (text, share) => Object.assign(stage, { text, share: ahead(stage.share, share) });
  let ceiling = 0.2;
  const beat = setInterval(() => (stage.share = nudge(stage.share, ceiling)), BEAT);
  await (async () => {
    await catalog.catalogs(render.assets);
    view.addPoints();
    at('Compiling the planet', 0.2);
    ceiling = 0.44;
    await view.compile((t) => at(t, 0.3));
    at('Preparing the ground', 0.45);
    ceiling = 0.9;
    let n = 0;
    await view.prepareGround((t) => at(t, Math.min(0.9, 0.45 + 0.03 * ++n)));
    at('Drawing the first frame', 0.92);
  })().finally(() => clearInterval(beat));
  // (with Astra's 'host-depth' on, it writes its depth between the planes the frame gives: src/astra/depthplanes.js)
  const depth = elevate.elevated('host-depth');
  return { view, stage, setHook: (h) => (hook = h), catalog, expedition, generate, tides, meteorology, depth };
}

// Astra's renderer, programs and ground program begun on a renderer before any planet is asked for: the map
// calls it as the visitor nears a generated planet, so the descent finds it made or under way. → { progress,
// stage, parallel } (as a hosted planet's)
export function warmAstra({ renderer, tier, kind }) {
  const entry = keep(renderer, tier, kind);
  return { progress: () => entry.stage.share, stage: () => entry.stage.text, parallel: () => Boolean(entry.stage.parallel) };
}

function keep(renderer, tier, kind) {
  if (!kept.has(renderer)) {
    const stage = { text: 'Starting', share: 0.05, parallel: false };
    const made = loadAstra(renderer, tier, stage, kind);
    kept.set(renderer, { stage, made });
    // A speculative warm has no consumer yet. A failed fetch must be
    // retryable on the next approach, even on the same WebGL renderer.
    made.catch(() => {
      if (kept.get(renderer)?.made === made) kept.delete(renderer);
    });
  }
  return kept.get(renderer);
}

export function createHostedAstra({ renderer, spec, tier }) {
  const chart = chartOf(spec.round.at, spec.round.radius);
  const level = levelOf(tier);
  let astra = null, o = null, failure = null, frames = 0, day0 = 0, light = null, made = false;
  let done, disposed = false;
  const ready = new Promise((resolve, reject) => (done = { resolve, reject }));
  ready.catch(() => {});
  const weather = { rate: 1, motion: 'Still', reduced: false };
  const entry = keep(renderer, tier, spec.astra?.k);
  entry.made
    .then(async (a) => {
      if (disposed) return;
      // (a planet of another kind than the one Astra was built for: its own variant, compiled before it is drawn)
      if (a.view.variant({ kind: spec.astra?.k, quality: level.quality })) {
        a.stage.text = 'Preparing the ground';
        await a.view.compile();
        await a.view.prepareGround((t) => (a.stage.text = t));
      }
      if (disposed) return;
      astra = a;
      // (the world itself: Astra's own at the spec's address, lib/space/world.js)
      o = a.expedition.lookup(spec.address);
      if (!o) throw new Error(`Astra has no world at ${spec.address}`);
      // (the visit comes down in the morning: the day of the planet's turn the star stands 0.7 up over the spot)
      const site = spec.round.arrival ? chart.toDir(...spec.round.arrival) : spec.round.at;
      day0 = morningOf(o, site, { frame: a.catalog.frame, update: (d) => a.generate.updateGenerated(o.star || o, d), light: () => lightOf(o) });
      made = true;
    })
    .catch((e) => {
      failure = e;
      done.reject(e);
    });

  return {
    ready,
    progress: () => (frames ? 1 : astra && o ? ahead(entry.stage.share, 0.95) : entry.stage.share),
    // (whether the browser compiles Astra's programs while the page runs on: ./progress.js)
    parallel: () => Boolean(entry.stage.parallel),
    stage: () => (frames ? 'Drawn' : entry.stage.text),
    failed: () => failure,
    loaded: () => made,
    drawn: () => frames > 0,
    // Astra's aerial-perspective volume, for the site's things to wear its air (../aerial.js's volumeOf)
    get air() {
      return astra?.view.air ?? null;
    },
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
        // (the site's camera's planes, m: Astra writes its depth between them, and the hook keeps it: ./hook.js)
        ...(astra.depth ? { depth: [camera.near, camera.far] } : {}),
      };
      astra.meteorology.weatherClock(weather, v);
      light = chartLight(chart, x, z, toward, basis);
      // (Astra's own passes are drawn outside the frame guard, the site's things in the hook inside it:
      // lib/three/gpuWork's passes and things)
      astra.setHook(hook ? (gl, f) => things(() => hook(gl, f)) : null);
      try {
        passes(() => astra.view.draw(v));
      } finally {
        astra.setHook(null);
      }
      if (!frames++) done.resolve();
      return v;
    },
    dispose() {
      // (Astra stays made on the renderer, for the next hosted planet; this planet's world is let go)
      disposed = true;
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

