// A host for Astra's renderer: the site's side makes the WebGLRenderer and
// hands it over; Astra's orbit program draws a literal Astra address from a
// free camera; then the host draws a thing of its own into the same frame.
//   ?at=u1:mw:0:2&round=0.45&up=0.12&off=2.6&fov=43&thing=1
import * as T from 'three';
import { renderer, assets } from './src/render.js';
import { catalogs, earth, all } from './src/catalog.js';
import { makeNav, startDate } from './src/nav.js';
import { lookup } from './src/expedition.js';
import { weatherClock } from './src/meteorology.js';
import { flightCamera } from './src/effects.js';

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
  const s = { o: earth, date: startDate, rate: 0, stars: 1.55, exposure: 0.84, quality: 1, dpr: 1, clouds: true, fov: num('fov', 43), speed: 1, offset: 0, labels: false, orbits: false, graphics: 'Ultra', motion: 'Still', saved: [], log: [], worlds: true, audio: false, hidden: true };
  const app = { state: s, canvas, view, all, sound: { chime() {}, update() {} } };
  const nav = (app.nav = makeNav(app));
  await tables;
  view.addPoints();
  await view.compile();
  const o = lookup(q.get('at') ?? 'u1:mw:0:2');
  nav.reset(o);
  const lightAz = s.a - 1.04; // (viewDefault: the star's azimuth in the body's frame, plus 1.04)
  nav.reset(o, { a: lightAz - num('round', 1.04), b: num('up', 0.265), h: (num('off', 3.53) - 1) * o.r });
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
