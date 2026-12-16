// The old side of scripts/planet-engine-proof.mjs: Astra's own frame, its
// marched ground, from the cover proof's very cameras (scripts/astra-cover-
// proof/host.js's `place`: a site, a height, a look and a heading, noon over
// the site). The new side, the engine on the node renderer, is ./engine.js,
// from the same cameras (docs/superpowers/specs/2026-12-16-astra-planet-
// engine-design.md).
//
//   ?at=<address>&side=old&elevate=<Astra's switches, comma list>
//   window.proof.place({ site: [lon, lat], km | orbit, look, heading, time })
//   window.proof.time(n) → { median, worst, best (wall ms to a one-pixel read), gpuMedian (a timer query's ms, or
//     null), frames, calls, triangles }
//   window.proof.settled() → true (Astra's own readiness is window.proof.terrain)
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
const proof = (window.proof = { ready: false, errors: [], frames: 0, timing: null, side: 'old' });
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
  const starAz = (date) => { s.date = date; nav.reset(o); return s.a - 1.04; };
  const az0 = starAz(startDate);
  const turn = Math.sign(wrap(starAz(startDate + 600000) - az0)) || 1;
  const rate = wrap(starAz(startDate + 600000) - az0) / 600000;
  s.date = startDate;
  await view.prepareGround((t) => (proof.stage = t));
  const height = (a, b) => terrainHeight(dir(a, b), o.k, o.seed, o.r, !!o.map, o.eq || o.temp || 0) * o.r;
  const HOUR = { noon: 0, dawn: turn * 1.46, dusk: -turn * 1.46 };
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
  proof.settled = () => true;
  proof.time = (n) => new Promise((done) => { proof.timing = { left: n, ms: [], gpu: [], done }; });
  Object.assign(proof, { world: { id: o.id, name: o.name, k: o.k, r: o.r } });
  const raw = gl.getContext();
  // a frame's cost on the chip: a timer query round Astra's draw,
  // where the browser gives one; and the wall time to a one-pixel read, which cannot return before
  // the chip has finished the frame (gl.finish() on ANGLE's D3D11 returns at once: the cover proof's
  // 0.1 to 0.4 ms for a whole 4K frame on the 5090 is the CPU's submit, not the frame)
  const timer = raw.getExtension('EXT_disjoint_timer_query_webgl2');
  const queries = [];
  const pixel = new Uint8Array(4);
  const drain = (timing) => {
    while (queries.length && raw.getQueryParameter(queries[0], raw.QUERY_RESULT_AVAILABLE)) {
      const qy = queries.shift();
      if (!raw.getParameter(timer.GPU_DISJOINT_EXT)) timing.gpu.push(raw.getQueryParameter(qy, raw.QUERY_RESULT) / 1e6);
      raw.deleteQuery(qy);
    }
  };
  const med = (a) => { const x = a.slice().sort((p, r) => p - r); return x.length ? x[x.length >> 1] : null; };
  let prev = 0;
  const frame = (t) => {
    const dt = Math.min(0.067, Math.max(0, (t - prev) * 0.001));
    prev = t;
    const f = nav.tick(dt);
    weatherClock(s, f);
    flightCamera(f, s);
    gl.info.reset();
    const timing = proof.timing;
    let qy = null;
    if (timing) { raw.readPixels(0, 0, 1, 1, raw.RGBA, raw.UNSIGNED_BYTE, pixel); if (timer) { qy = raw.createQuery(); raw.beginQuery(timer.TIME_ELAPSED_EXT, qy); } }
    const t0 = performance.now();
    view.draw(f);
    if (timing) {
      if (qy) { raw.endQuery(timer.TIME_ELAPSED_EXT); queries.push(qy); }
      raw.readPixels(0, 0, 1, 1, raw.RGBA, raw.UNSIGNED_BYTE, pixel);
      timing.ms.push(performance.now() - t0);
      drain(timing);
      if (--timing.left <= 0) {
        proof.timing = null;
        const ms = timing.ms.slice().sort((x, y) => x - y);
        // the last queries are read a few frames on
        const finish = () => {
          drain(timing);
          if (queries.length && timing.waits-- > 0) { window.requestAnimationFrame(finish); return; }
          timing.done({ median: ms[ms.length >> 1], worst: ms[ms.length - 1], best: ms[0], frames: ms.length, gpuMedian: med(timing.gpu), gpuFrames: timing.gpu.length, timer: !!timer, calls: gl.info.render.calls, triangles: gl.info.render.triangles });
        };
        timing.waits = 30;
        finish();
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
