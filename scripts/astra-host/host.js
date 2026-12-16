// A host for Astra's renderer: the site's side makes the WebGLRenderer and
// hands it over; Astra's orbit program draws a literal Astra address from a
// free camera; then the host draws a thing of its own into the same frame.
//   ?at=u1:mw:0:2&round=0.45&up=0.12&off=2.6&fov=43&thing=1 (&ground=1&km=&look=&heading=&lon=&lat=; &clouds=0 for a clear sky, to see the ground; &quality=0.22&graphics=Eco for Astra's Eco, 1 and Ultra by default; &elevate=lava, read by src/elevate.js)
import * as T from 'three';
import { renderer, assets } from './src/render.js';
import { catalogs, earth, all } from './src/catalog.js';
import { makeNav, startDate } from './src/nav.js';
import { lookup } from './src/expedition.js';
import { weatherClock } from './src/meteorology.js';
import { flightCamera } from './src/effects.js';
import { terrainHeight } from './src/terrain.js';
import { volcanoesNear } from './src/volcano.js';
import { ventFlows } from './src/lavaflow.js';
import { Vector3 } from 'three';

const q = new URLSearchParams(window.location.search);
const num = (k, d) => (q.has(k) ? Number(q.get(k)) : d);
const canvas = document.getElementById('host');
// the host's renderer, made as the site's runtime makes its own (src/runtime/webgl.js): not Astra's settings
const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
gl.setPixelRatio(1);
gl.setSize(window.innerWidth, window.innerHeight, false);
gl.toneMapping = T.NeutralToneMapping;
const hosted = (window.hosted = { ready: false, errors: [], frames: 0 });
try {
  const tables = catalogs(assets);
  const view = await renderer(canvas, { gl, noEarth: true, beforeResolve: () => hosted.hook++ });
  hosted.hook = 0;
  const s = { o: earth, date: startDate, rate: 0, stars: 1.55, exposure: 0.84, quality: num('quality', 1), dpr: 1, clouds: num('clouds', 1) !== 0, fov: num('fov', 43), speed: 1, offset: 0, labels: false, orbits: false, graphics: q.get('graphics') ?? 'Ultra', motion: 'Still', saved: [], log: [], worlds: true, audio: false, hidden: true };
  const app = { state: s, canvas, view, all, sound: { chime() {}, update() {} } };
  const nav = (app.nav = makeNav(app));
  await tables;
  view.addPoints();
  await view.compile();
  const o = lookup(q.get('at') ?? 'u1:mw:0:2');
  nav.reset(o);
  const lightAz = s.a - 1.04; // (viewDefault: the star's azimuth in the body's frame, plus 1.04)
  let at = { a: lightAz - num('round', 1.04), b: num('up', 0.265), h: (num('off', 3.53) - 1) * o.r };
  // ?lon=&lat= (degrees) without ground: the orbit camera over that longitude and latitude
  if (q.has('lon') && !q.has('ground')) Object.assign(at, { a: (num('lon', 0) * Math.PI) / 180, b: (num('lat', 0) * Math.PI) / 180 });
  if (q.has('ground')) {
    // the ground program, as Astra's own page prepares it once it is in orbit; then a spot of dry
    // land near the camera's sub-point, looked for along a spiral, and the camera `km` over it
    await view.prepareGround((title) => (hosted.stage = title));
    const dir = (a, b) => new Vector3(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a));
    let best = null;
    // ?lon=&lat= (degrees) stand the camera over that very spot instead
    if (q.has('lon')) best = { a: (num('lon', 0) * Math.PI) / 180, b: (num('lat', 0) * Math.PI) / 180, land: null };
    // ?flow=day|night: beside an active lava flow (the `lava` elevation's
    // traced flows, src/lavaflow.js) on the star's side or the far side:
    // the vent nearest the sub-star (or anti-star) point whose flow runs
    // 60 points or more, `along` of the way down it, `side` metres off its
    // centre line, facing down the flow turned `turn` radians
    if (q.has('flow') && !best) {
      const az = lightAz + (q.get('flow') === 'night' ? Math.PI : 0);
      const vents = volcanoesNear(o, dir(az, 0), 4000);
      for (const v of vents) {
        const f = ventFlows(o, v)[0];
        const open = f.nodes.filter((n) => !n.pool && !n.tube);
        if (open.length < 60) continue;
        const n = open[Math.floor(open.length * num('along', 0.35))];
        const up = new Vector3(n.p.x, n.p.y, n.p.z).normalize(), d = new Vector3(n.dir.x, n.dir.y, n.dir.z);
        const right = d.clone().cross(up).normalize();
        const p = up.clone().addScaledVector(right, (num('side', 1.5) * n.w) / (o.r * 1000)).normalize();
        const east = new Vector3(-Math.sin(Math.atan2(p.z, p.x)), 0, Math.cos(Math.atan2(p.z, p.x)));
        const north = up.clone().cross(east).normalize();
        best = { a: Math.atan2(p.z, p.x), b: Math.asin(p.y), land: null, vent: v.id, width: n.w, T: n.T };
        q.set('heading', String(Math.atan2(d.dot(east), d.dot(north)) + num('turn', 0)));
        break;
      }
    }
    for (let i = 0; i < 400 && !best; i++) {
      const a = at.a + 0.02 * Math.sqrt(i) * Math.cos(i * 2.4), b = at.b + 0.02 * Math.sqrt(i) * Math.sin(i * 2.4);
      const h = terrainHeight(dir(a, b), o.k, o.seed, o.r, !!o.map, o.eq || o.temp || 0) * o.r;
      if (h > 0.03 && h < 1.2) best = { a, b, land: h };
    }
    hosted.land = best;
    at = { a: best?.a ?? at.a, b: best?.b ?? at.b, h: num('km', 2), look: num('look', 0), heading: num('heading', 0) };
  }
  nav.reset(o, at);
  Object.assign(hosted, { state: s, world: { id: o.id, name: o.name, k: o.k, r: o.r, kind: o.kind } });
  // the host's own thing, drawn after Astra into the same frame: proof the renderer came back as it was lent
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
  cam.position.set(0, 0, 6);
  const thing = new T.Mesh(new T.TorusKnotGeometry(0.5, 0.17, 128, 24), new T.MeshStandardMaterial({ color: 0xd8dde6, metalness: 0.9, roughness: 0.3 }));
  thing.position.set(-2.6, -1.2, 0);
  scene.add(thing, new T.DirectionalLight(0xffffff, 3), new T.AmbientLight(0x8899bb, 0.6));
  scene.children[1].position.set(-3, 2, 4);
  let prev = 0;
  const frame = (t) => {
    const dt = Math.min(0.067, Math.max(0, (t - prev) * 0.001));
    prev = t;
    const f = nav.tick(dt);
    weatherClock(s, f);
    flightCamera(f, s);
    view.draw(f);
    hosted.after = { toneMapping: gl.toneMapping, autoClear: gl.autoClear, target: gl.getRenderTarget() === null };
    if (num('thing', 1)) {
      thing.rotation.set(0.6, t * 0.0002, 0);
      gl.autoClear = false;
      gl.clearDepth();
      gl.render(scene, cam);
      gl.autoClear = true;
    }
    hosted.frames++;
    hosted.ready = true;
    window.requestAnimationFrame(frame);
  };
  window.requestAnimationFrame(frame);
} catch (e) {
  hosted.errors.push(String(e?.stack ?? e));
  console.error(e);
}
