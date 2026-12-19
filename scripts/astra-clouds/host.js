// The cloud lane's host for Astra: one page load a world and a site, then
// any number of cameras without reloading. The site's side makes the
// WebGLRenderer and lends it, as scripts/astra-judge/host.js does; this page
// places a camera by its height, its pitch, the sun's hour angle at the site
// and a compass heading, and says where the sun stands there so a view can
// face it. No interface is drawn: the canvas is the picture.
//   ?at=<address>&site=<lon>,<lat>   (degrees)
//   window.shots.place({ h, look, sun | sunUp, heading, level, precip }) → { hour, sunAzimuth, sunAltitude, ... }
//   (sun: its hour angle at the site in radians; sunUp: its height over the horizon in degrees;
//   precip: { rate, snow, far, farSnow }, what falls there, for a weather view; fog: { perKm, depth, cover };
//   squall: { along, across, power }, a squall line there; lightning: { power, along }, a flash in it)
import { renderer, assets } from './src/render.js';
import { catalogs, earth, all } from './src/catalog.js';
import { makeNav, startDate } from './src/nav.js';
import { lookup } from './src/expedition.js';
import { weatherClock } from './src/meteorology.js';
import { flightCamera } from './src/effects.js';
import * as T from 'three';

const q = new URLSearchParams(window.location.search);
const canvas = document.getElementById('host');
const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, preserveDrawingBuffer: true });
gl.setPixelRatio(1);
gl.setSize(window.innerWidth, window.innerHeight, false);
gl.toneMapping = T.NeutralToneMapping;
const shots = (window.shots = { ready: false, errors: [], frames: 0 });
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
try {
  const tables = catalogs(assets);
  const view = await renderer(canvas, { gl, noEarth: true });
  const s = { o: earth, date: startDate, rate: 0, stars: 1.55, exposure: 0.84, quality: 1, dpr: 1, clouds: true, fov: 43, speed: 1, offset: 0, labels: false, orbits: false, graphics: 'Ultra', motion: 'Still', saved: [], log: [], worlds: true, audio: false, hidden: true };
  const app = { state: s, canvas, view, all, sound: { chime() {}, update() {} } };
  const nav = (app.nav = makeNav(app));
  await tables;
  view.addPoints();
  await view.compile();
  const o = lookup(q.get('at'));
  if (!o) throw new Error(`no world at ${q.get('at')}`);
  const solid = [0, 1, 2, 6].includes(o.k);
  const site = (q.get('site') ?? '0,0').split(',').map((v) => (Number(v) * Math.PI) / 180);
  // the star's azimuth in the body's frame at a date (viewDefault puts the camera 1.04 past it)
  const starAz = (date) => { s.date = date; nav.reset(o); return s.a - 1.04; };
  const az0 = starAz(startDate);
  const rate = wrap(starAz(startDate + 600000) - az0) / 600000; // radians a millisecond
  // the date the sun stands at an hour angle over the site: the spin's rate, corrected for the orbit's drift
  const dateFor = (ha) => {
    if (Math.abs(rate) < 1e-12) return startDate; // a locked world keeps its hours
    const turn = Math.sign(rate);
    let d = startDate;
    for (let k = 0; k < 3; k++) d += wrap(site[0] - turn * ha - starAz(d)) / rate;
    if (d < startDate) d += (2 * Math.PI) / Math.abs(rate);
    return d;
  };
  s.date = startDate;
  if (solid) await view.prepareGround((t) => (shots.stage = t));
  // the camera placed, and where the sun stands over the site in the camera's own compass (north 0, east a quarter turn)
  const put = (shot, hour) => {
    s.date = dateFor(hour);
    const h = shot.h === 'orbit' ? 1.6 * o.r : shot.h;
    nav.reset(o, shot.h === 'orbit' ? { a: site[0], b: site[1], h } : { a: site[0], b: site[1], h, look: shot.look ?? 0, heading: shot.heading ?? 0 });
    const f = nav.tick(0);
    const back = f.local.clone().transpose();
    const up = new T.Vector3(Math.cos(site[1]) * Math.cos(site[0]), Math.sin(site[1]), Math.cos(site[1]) * Math.sin(site[0])).applyMatrix3(back);
    const east = new T.Vector3(Math.cos(site[0] + Math.PI / 2), 0, Math.sin(site[0] + Math.PI / 2)).applyMatrix3(back).normalize();
    const north = east.clone().cross(up).negate().normalize();
    return { date: s.date, hour, sunAzimuth: Math.atan2(f.light.dot(east), f.light.dot(north)), sunAltitude: Math.asin(Math.max(-1, Math.min(1, f.light.dot(up)))), h, look: s.look, heading: s.heading };
  };
  shots.place = (shot) => {
    s.quality = shot.level === 'low' ? 0.22 : 1;
    s.graphics = shot.level === 'low' ? 'Eco' : 'Ultra';
    shots.precip = shot.precip ?? null;
    shots.fog = shot.fog ?? null;
    shots.squall = shot.squall ?? null;
    shots.lightning = shot.lightning ?? null;
    let hour = shot.sun ?? 0;
    // a view that names the sun's height (degrees): the hour that puts it there, halving between noon and midnight
    if (shot.sunUp !== undefined) {
      let lo = 0, hi = Math.PI;
      for (let i = 0; i < 28; i++) {
        const mid = (lo + hi) / 2;
        if ((put(shot, mid).sunAltitude * 180) / Math.PI > shot.sunUp) lo = mid;
        else hi = mid;
      }
      hour = (lo + hi) / 2;
    }
    shots.spot = put(shot, hour);
    return shots.spot;
  };
  Object.assign(shots, { world: { id: o.id, name: o.name, k: o.k, r: o.r, kind: o.kind, air: o.air } });
  let prev = 0;
  const frame = (t) => {
    const t0 = performance.now();
    const dt = Math.min(0.067, Math.max(0, (t - prev) * 0.001));
    prev = t;
    const f = nav.tick(dt);
    if (shots.precip) f.precip = shots.precip; // a view's own weather, as a host with a forecast gives it (src/astra/precip.js)
    if (shots.fog) f.fog = shots.fog; // a view's own fog, likewise (src/astra/fog.js: { perKm, depth, cover })
    if (shots.squall) f.squall = shots.squall; // a view's own squall line (src/astra/squall.js: { along, across, power })
    if (shots.lightning) f.lightning = shots.lightning; // a view's own flash (src/astra/bolt.js: { power, along })
    weatherClock(s, f);
    flightCamera(f, s);
    view.draw(f);
    shots.frameMs = Math.round(performance.now() - t0);
    shots.frames++;
    shots.terrain = view.terrainReady;
    shots.ready = true;
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
} catch (e) {
  shots.errors.push(String(e?.stack ?? e));
  console.error(e);
}
