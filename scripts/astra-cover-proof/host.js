// The host page of scripts/astra-cover-proof.mjs: one load a set of Astra's
// switches, then any number of placed cameras on one world. It follows the
// judge's host (scripts/astra-judge/host.js) and adds what a lane's proof
// needs: a camera at any height over any site, and what a frame costs (its
// draw calls and triangles, and its time with the chip made to finish).
//   ?at=<address>[&materials=<a world's materials block, as JSON>]     window.proof.place({ site: [lon, lat], km, look, heading, time, quality })
import { renderer, assets } from './src/render.js';
import { catalogs, earth, all } from './src/catalog.js';
import { makeNav, startDate } from './src/nav.js';
import { lookup } from './src/expedition.js';
import { weatherClock } from './src/meteorology.js';
import { flightCamera } from './src/effects.js';
import { terrainHeight } from './src/terrain.js';
import * as T from 'three';

const q = new URLSearchParams(window.location.search);
const canvas = document.getElementById('host');
const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: true });
gl.setPixelRatio(1);
gl.setSize(window.innerWidth, window.innerHeight, false);
gl.toneMapping = T.NeutralToneMapping;
gl.info.autoReset = false;
const proof = (window.proof = { ready: false, errors: [], frames: 0, timing: null });
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const dir = (a, b) => new T.Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));
try {
  const tables = catalogs(assets);
  const view = await renderer(canvas, { gl, noEarth: true });
  const s = { o: earth, date: startDate, rate: 0, stars: 1.55, exposure: 0.84, quality: 1, dpr: 1, clouds: q.get('clouds') !== '0', fov: 43, speed: 1, offset: 0, labels: false, orbits: false, graphics: 'Ultra', motion: 'Still', saved: [], log: [], worlds: true, audio: false, hidden: true };
  const app = { state: s, canvas, view, all, sound: { chime() {}, update() {} } };
  const nav = (app.nav = makeNav(app));
  await tables;
  view.addPoints();
  await view.compile();
  const o = lookup(q.get('at'));
  if (!o) throw new Error(`no world at ${q.get('at')}`);
  // a world's own ground materials, for the subject that proves them
  if (q.get('materials')) o.materials = JSON.parse(q.get('materials'));
  // the star's azimuth in the body's frame at a date (viewDefault puts the camera 1.04 past it)
  const starAz = (date) => { s.date = date; nav.reset(o); return s.a - 1.04; };
  const az0 = starAz(startDate);
  const turn = Math.sign(wrap(starAz(startDate + 600000) - az0)) || 1;
  const rate = wrap(starAz(startDate + 600000) - az0) / 600000; // radians a millisecond
  s.date = startDate;
  await view.prepareGround((t) => (proof.stage = t));
  const height = (a, b) => terrainHeight(dir(a, b), o.k, o.seed, o.r, !!o.map, o.eq || o.temp || 0) * o.r;
  // hour angles: noon over the spot, the sun 6 degrees up rising and setting
  // (`low`: an afternoon sun about 25 degrees up, where relief reads and shade is still lit)
  const HOUR = { noon: 0, dawn: turn * 1.46, dusk: -turn * 1.46, low: -turn * 1.1, overcast: 0 };
  // the site is fixed on the ground: the date turns the planet under the star
  const dateFor = (a, ha) => {
    if (Math.abs(rate) < 1e-12) return startDate;
    let d = startDate;
    for (let k = 0; k < 3; k++) d += wrap(a - ha - starAz(d)) / rate;
    if (d < startDate) d += (2 * Math.PI) / Math.abs(rate);
    return d;
  };
  proof.place = (shot) => {
    s.quality = shot.quality ?? 1;
    s.graphics = s.quality < 0.6 ? 'Eco' : 'Ultra';
    const a = (shot.site[0] * Math.PI) / 180, b = (shot.site[1] * Math.PI) / 180;
    s.date = dateFor(a, HOUR[shot.time ?? 'noon']);
    nav.reset(o);
    const at = shot.orbit ? { a, b, h: shot.orbit * o.r } : { a, b, h: shot.km, look: shot.look ?? 0, heading: shot.heading ?? 0 };
    nav.reset(o, at);
    proof.spot = { a, b, land: height(a, b), km: at.h, date: s.date };
    return proof.spot;
  };
  // n frames timed with the chip made to finish each, and what one draws
  proof.time = (n) => new Promise((done) => { proof.timing = { left: n, ms: [], done }; });
  Object.assign(proof, { world: { id: o.id, name: o.name, k: o.k, r: o.r } });
  const raw = gl.getContext();
  let prev = 0;
  const frame = (t) => {
    const dt = Math.min(0.067, Math.max(0, (t - prev) * 0.001));
    prev = t;
    const f = nav.tick(dt);
    weatherClock(s, f);
    flightCamera(f, s);
    gl.info.reset();
    const timing = proof.timing;
    if (timing) raw.finish();
    const t0 = performance.now();
    view.draw(f);
    if (timing) {
      raw.finish();
      timing.ms.push(performance.now() - t0);
      if (--timing.left <= 0) {
        proof.timing = null;
        const ms = timing.ms.slice().sort((x, y) => x - y);
        timing.done({ median: ms[ms.length >> 1], worst: ms[ms.length - 1], best: ms[0], frames: ms.length, calls: gl.info.render.calls, triangles: gl.info.render.triangles, sward: globalThis.__ASTRA_SWARD__ ?? null });
      }
    }
    proof.frames++;
    proof.terrain = view.terrainReady;
    proof.ready = true;
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
} catch (e) {
  proof.errors.push(String(e?.stack ?? e));
  console.error(e);
}
