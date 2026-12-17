// The judge's host for Astra: one page load a world, then any number of
// fixed cameras without reloading. The site's side makes the WebGLRenderer
// and lends it, as scripts/astra-host/host.js does; this page adds a time of
// day (the sun's hour angle at the spot), a quality (Astra's Eco or Ultra)
// and a call the driver makes per shot: window.judge.place(shot).
//   ?at=<address>&site=<lon>,<lat>   (a site in degrees: a biome site of Astra's own; else dry land is looked for)
//   ?named=<row id>                  (a named world of the named worlds' table: its base with its style and row over
//                                     it, as the site makes it, its row's `on` ignored)
import { renderer, assets } from './src/render.js';
import { catalogs, earth, all } from './src/catalog.js';
import { makeNav, startDate } from './src/nav.js';
import { lookup } from './src/expedition.js';
import { weatherClock } from './src/meteorology.js';
import { flightCamera } from './src/effects.js';
import { terrainHeight } from './src/terrain.js';
import * as T from 'three';

const q = new URLSearchParams(window.location.search);
// planet flight: begin (scripts/flight-island.mjs removes this block: with no flight, there are no named worlds to judge)
// a named world over this page's own copy of Astra, registered in its catalogue as the site registers it
async function namedWorld(id) {
  const [{ namedRow }, { namedOver }] = await Promise.all([import('/src/lib/land/flight/namedAstra.js'), import('/src/lib/land/flight/namedWorld.js')]);
  const row = namedRow(id);
  const base = row && lookup(row.base);
  if (!base || base.k === 7) return null;
  const world = namedOver(row, base);
  all.set(world.id, world);
  return world;
}
// planet flight: end
const canvas = document.getElementById('host');
const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: true });
gl.setPixelRatio(1);
gl.setSize(window.innerWidth, window.innerHeight, false);
gl.toneMapping = T.NeutralToneMapping;
const judge = (window.judge = { ready: false, errors: [], frames: 0 });
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
const dir = (a, b) => new T.Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));
try {
  const tables = catalogs(assets);
  const view = await renderer(canvas, { gl, noEarth: true });
  const s = { o: earth, date: startDate, rate: 0, stars: 1.55, exposure: 0.84, quality: 1, dpr: 1, clouds: true, fov: 43, speed: 1, offset: 0, labels: false, orbits: false, graphics: 'Ultra', motion: 'Still', saved: [], log: [], worlds: true, audio: false, hidden: true };
  const app = { state: s, canvas, view, all, sound: { chime() {}, update() {} } };
  const nav = (app.nav = makeNav(app));
  await tables;
  view.addPoints();
  await view.compile();
  const o = q.get('named') ? await namedWorld(q.get('named')) : lookup(q.get('at'));
  if (!o) throw new Error(`no world at ${q.get('named') ?? q.get('at')}`);
  const solid = [0, 1, 2, 6].includes(o.k);
  // the star's azimuth in the body's frame at a date (viewDefault puts the camera 1.04 past it)
  const starAz = (date) => { s.date = date; nav.reset(o); return s.a - 1.04; };
  const az0 = starAz(startDate);
  const turn = Math.sign(wrap(starAz(startDate + 600000) - az0)) || 1; // which way the star moves across the sky
  s.date = startDate;
  if (solid) await view.prepareGround((t) => (judge.stage = t));
  const height = (a, b) => (solid ? terrainHeight(dir(a, b), o.k, o.seed, o.r, !!o.map, o.eq || o.temp || 0) * o.r : 0);
  // dry land near (a, b), along a spiral; or the point itself on a sea or a giant
  const land = (a, b) => {
    for (let i = 0; i < 600 && solid; i++) {
      const x = a + 0.015 * Math.sqrt(i) * Math.cos(i * 2.4), y = b + 0.015 * Math.sqrt(i) * Math.sin(i * 2.4);
      const h = height(x, y);
      if (h > 0.02 && h < 3) return { a: x, b: y, land: h };
    }
    return { a, b, land: height(a, b) };
  };
  // The water's views (scripts/lib/judge-run.mjs's waterPlan): a shore near (a, b), along a spiral. A shore
  // is low land (0.5 to 12 m) whose ground reaches the sea within 600 m downhill (a wet world's height is held at 0 under it),
  // with open water past it; the spot returned is the waterline itself; `sea` is the
  // downhill bearing as nav.js's camera reads a heading (radians; forward = sin h along +a and cos h along −b: its
  // `north` is −(east × up)), so a camera on the beach looks
  // out to sea and one over the sea, turned round, looks back at the shore.
  // Heights are above the water as drawn: the tide (nav.js's `tides`, metres, read from the last frame drawn at this
  // date) moves a flat coast's waterline by kilometres (pelara-ocean at noon: −3.4 m, its flats bare for hundreds of metres).
  const coast = (a, b) => {
    const tide = s.last?.tide ?? 0;
    const height = (x, y) => (terrainHeight(dir(x, y), o.k, o.seed, o.r, !!o.map, o.eq || o.temp || 0, tide) * o.r) - tide / 1000;
    const e = 0.15 / o.r; // 150 m, in radians
    for (let i = 0; i < 6000 && solid; i++) {
      const x = a + 0.004 * Math.sqrt(i) * Math.cos(i * 2.4), y = b + 0.004 * Math.sqrt(i) * Math.sin(i * 2.4);
      const h = height(x, y);
      if (h < 0.0005 || h > 0.012) continue;
      const c = Math.max(0.05, Math.cos(y));
      const gx = (height(x + e / c, y) - height(x - e / c, y)) / (2 * e), gy = (height(x, y + e) - height(x, y - e)) / (2 * e);
      const g = Math.hypot(gx, gy);
      // a beach, not a tidal flat: at least 1 in 100, so the tide (which this height leaves out) moves the waterline tens of metres, not kilometres
      if (g < 0.01) continue;
      const ux = -gx / g, uy = -gy / g; // downhill, in (east, north)
      const at = (m) => height(x + (ux * m) / o.r / c, y + (uy * m) / o.r);
      // walk downhill in 10 m steps to the waterline, and keep it only if open water lies 100 and 300 m past it
      for (let m = 0.01; m <= 0.6; m += 0.01) {
        if (at(m) > 0) continue;
        if (at(m + 0.1) > 0 || at(m + 0.3) > 0) break;
        return { a: x + (ux * m) / o.r / c, b: y + (uy * m) / o.r, land: h, tide, sea: Math.atan2(ux, -uy), ux, uy, c };
      }
    }
    return null;
  };
  const offshore = (shore, km) => ({ a: shore.a + (shore.ux * km) / o.r / shore.c, b: shore.b + (shore.uy * km) / o.r });
  const site = q.get('site')?.split(',').map((v) => (Number(v) * Math.PI) / 180);
  // hour angles: noon over the spot, the sun 6 degrees up rising and setting, midnight
  const HOUR = { noon: 0, dawn: turn * 1.46, dusk: -turn * 1.46, night: Math.PI };
  // a site is fixed on the ground: the date turns the planet under the star. Else the spot is chosen by its hour angle.
  // the star's azimuth turns at the spin's rate: solve for the date, then correct twice for the orbit's drift
  const rate = wrap(starAz(startDate + 600000) - az0) / 600000; // radians a millisecond
  const dateFor = (ha) => {
    if (Math.abs(rate) < 1e-12) return { date: startDate, err: Math.abs(wrap(site[0] - az0 - ha)) }; // a locked world keeps its hours
    let d = startDate;
    for (let k = 0; k < 3; k++) {
      const miss = wrap(site[0] - ha - starAz(d));
      d += miss / rate;
    }
    if (d < startDate) d += (2 * Math.PI) / Math.abs(rate);
    return { date: d, err: Math.abs(wrap(site[0] - ha - starAz(d))) };
  };
  judge.place = (shot) => {
    s.quality = shot.quality === 'low' ? 0.22 : 1;
    s.graphics = shot.quality === 'low' ? 'Eco' : 'Ultra';
    const ha = HOUR[shot.time];
    let spot;
    if (site) { const d = dateFor(ha); s.date = d.date; nav.reset(o); spot = { a: site[0], b: site[1], land: height(site[0], site[1]), err: d.err }; }
    else { s.date = startDate; nav.reset(o); spot = land(az0 + ha, Number(q.get('lat') ?? 0.3)); }
    const az = s.a - 1.04;
    let at;
    const shore = ['coast-1km', 'sea-20m', 'beach'].includes(shot.view) ? coast(spot.a, spot.b) : null;
    if (shore) spot = { ...spot, shore: { a: shore.a, b: shore.b, land: shore.land, tide: shore.tide, sea: shore.sea } };
    if (shot.view === 'orbit') at = { a: spot.a, b: spot.b, h: (2.6 - 1) * o.r };
    // from the waterline: 1 km up, 2.5 km out to sea, looking down at the shore; 20 m up, 300 m out, looking at the swash;
    // on the beach 30 m up from the water, out to sea
    else if (shore && shot.view === 'coast-1km') at = { ...offshore(shore, 2.5), h: 1, look: -0.3, heading: shore.sea + Math.PI };
    else if (shore && shot.view === 'sea-20m') at = { ...offshore(shore, 0.3), h: 0.02, look: -0.1, heading: shore.sea + Math.PI };
    else if (shore && shot.view === 'beach') at = { ...offshore(shore, -0.03), h: 0.0017, look: -0.04, heading: shore.sea };
    else if (shot.view === 'high') at = { a: spot.a, b: spot.b, h: solid ? 60 : 300, look: -0.45, heading: shot.heading ?? 0 };
    else if (shot.view === 'low') at = { a: spot.a, b: spot.b, h: 2, look: -0.28, heading: shot.heading ?? 0 };
    else at = { a: spot.a, b: spot.b, h: 0.0017, look: 0.03, heading: shot.heading ?? 0 };
    nav.reset(o, at);
    judge.spot = { ...spot, hourAngle: wrap(spot.a - az), date: s.date, view: shot.view };
    return judge.spot;
  };
  Object.assign(judge, { world: { id: o.id, name: o.name, k: o.k, r: o.r, kind: o.kind, temp: o.temp, ocean: o.ocean, ice: o.ice, air: o.air } });
  let prev = 0;
  const frame = (t) => {
    const t0 = performance.now();
    const dt = Math.min(0.067, Math.max(0, (t - prev) * 0.001));
    prev = t;
    const f = nav.tick(dt);
    weatherClock(s, f);
    flightCamera(f, s);
    view.draw(f);
    judge.frameMs = Math.round(performance.now() - t0);
    judge.frames++;
    judge.terrain = view.terrainReady;
    judge.camera = { a: s.a, b: s.b, h: s.h, heading: s.heading, look: s.look, flying: !!s.flying, free: !!s.free, tide: s.last?.tide ?? null, water: s.last?.climate?.water ?? null, biome: s.last?.climate?.biomeId ?? null }; // as drawn
    judge.ready = true;
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
} catch (e) {
  judge.errors.push(String(e?.stack ?? e));
  console.error(e);
}
