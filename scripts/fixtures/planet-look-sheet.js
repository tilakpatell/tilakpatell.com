/* global window, document */
// The page scripts/planet-look-sheet.mjs drives: one body at a time, built
// from a planet's look as the universe builds it (galaxy/bodies.js), lit from
// the upper left and drawn once. window.__LOOKS__.show(row, moon, { tier, night, canon }) draws
// it: at a tier, lit from behind for its night side, `near` radii out, or a galaxy world's own
// look by name (canon); with `ring` ({ inner, outer } in radii, band: 1 a ring's, 0 a belt's dust,
// seed), its ring as expanse/scene/near.js lays one, in the giant's bands' colours; `aim`: a
// close-up's view of a giant's pole or its chain of ovals; `orbit` (a width: 256, 512, 1024), the
// planet's own orbit map baked here at that width (lib/land/flight/orbitMap.js, as its worker
// bakes it) and worn as the universe wears it, faded all the way in before the picture.
import * as THREE from 'three';
import { LOOKS, buildBody } from '../../src/components/galaxy/bodies.js';
import { bakeOrbitMap } from '../../src/lib/land/flight/orbitMap.js';
import { planetSpecOf } from '../../src/lib/land/flight/planetSpec.js';
import { planetLook } from '../../src/lib/space/planetLook.js';
import { createRingMaterial } from '../../src/components/expanse/scene/ringLook.js';

const W = window.innerWidth;
const H = window.innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.setPixelRatio(1);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 10000);
const sun = { dir: new THREE.Vector3(-0.55, 0.45, 0.7).normalize(), color: new THREE.Color(1.25, 1.2, 1.1) };
let body = null;
let halo = null;

window.__LOOKS__ = {
  ready: true,
  show(row, moon = false, { tier = 'high', night = false, canon = null, near = 0, ring = null, tilt = 0, aim = null, orbit = 0 } = {}) {
    if (body) {
      scene.remove(body.group);
      body.dispose?.();
    }
    if (halo) {
      scene.remove(halo);
      halo.geometry.dispose();
      halo.material.dispose();
      halo = null;
    }
    const r = moon ? 6 : 40;
    const look = canon ? LOOKS[canon] : planetLook(row);
    const spec = orbit && row ? planetSpecOf(row.id, { expanse: [row] }) : null;
    const map = spec ? bakeOrbitMap(spec, { width: orbit, height: orbit / 2 }) : null;
    body = buildBody(look, { r, tier, small: moon, ...(map ? { orbit: { map: Promise.resolve(map), glow: look.family === 'lava' } } : {}) });
    // (tilted toward the camera by `tilt` radians, its north pole in view; or aimed at a giant's own:
    // `pole`, tilted further; `chain`, turned and tilted so its ovals face the camera)
    body.group.rotation.x = tilt;
    if (aim === 'pole') body.group.rotation.x = 0.95;
    if (aim === 'chain' && look.family === 'gas') {
      const chains = (look.p.pack ?? 0) % 10;
      const sl = look.p.stormLat;
      const cl = sl + (sl > 0 ? -0.35 : 0.35);
      const lon = look.p.stormLon + 1.4 + Math.max(0, chains - 1) * 0.275;
      body.group.rotation.set(Math.max(-0.7, Math.min(0.7, cl)), lon - Math.PI / 2, 0);
    }
    scene.add(body.group);
    if (ring) {
      const colours = look.family === 'gas' ? [look.pal.band2, look.pal.band4] : [look.swatch, look.pal.rock ?? look.swatch];
      const mat = createRingMaterial({ colours, inner: ring.inner * r, outer: ring.outer * r, radius: r, seed: ring.seed ?? 0.37, band: ring.band ?? 1 });
      mat.uniforms.uSun.value.copy(sun.dir);
      halo = new THREE.Mesh(new THREE.RingGeometry(ring.inner * r, ring.outer * r, 96, 1), mat);
      // (tilted toward the camera, as a ringed world is seen from a little above its plane)
      halo.rotation.x = -1.2 + tilt;
      scene.add(halo);
    }
    // (the disc and its air filling the frame: the air's shell reaches past the radius)
    // (or `near` radii from its middle, looking at the ground under the camera's line of sight)
    const span = ring ? Math.max(1.18, ring.outer * 1.05) : 1.18;
    camera.position.set(0, 0, near > 0 ? r * near : (r * span) / Math.tan((15 * Math.PI) / 180));
    camera.lookAt(0, 0, 0);
    // (from behind and a little aside: most of the disc its night side, the terminator in view)
    body.setSuns?.([night ? { dir: new THREE.Vector3(0.85, 0.2, -0.5).normalize(), color: sun.color } : sun]);
    body.setDetail?.(1);
    body.update(12.3, camera, 0);
    // (an orbit map in, faded all the way: the frame's step a tenth of a second at a time)
    if (map) return Promise.resolve().then(() => {
      for (let i = 0; i < 20 && body.orbitIn() < 1; i++) body.update(12.3, camera, 0.1);
      renderer.render(scene, camera);
      return true;
    });
    renderer.render(scene, camera);
    return true;
  },
};
