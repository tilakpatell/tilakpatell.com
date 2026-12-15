// The Space Cruiser in 3D for the flight down the Rick and Morty page
// (./CruiserFlight.jsx): the detailed cruiser with Rick at
// the wheel and Morty beside him, both sat in their seats (Meshy's seated
// clip) under the glass dome on a small see-through canvas that the page moves
// about. Here it only turns: pose() points the nose the way it's flying
// (swinging round through facing you as it swoops from one side to the
// other), dips it as it drops, banks it and rolls it into a portal. The
// crew sit on their animators (base 'sit'): Rick takes a pull on his flask
// now and then over the wheel, and Morty throws his hands up when it dives.
// Loaded only where 3D is on; null if anything won't start.

// (The cruiser itself is ./cruiser3dCore.js's; here it's built with the
// GLSL looks and drawn on a canvas of its own, and ./cruiser3dNodes.js
// builds it in nodes.)

import * as THREE from 'three';
import { createMeshyCast } from './portal/meshyCast';
import { inkHull } from '../../lib/three/ink';
import { dress } from './wardrobe/wear';
import { pixelRatio } from '../../lib/device';
import { precompile, quiet, releaseContext } from '../../lib/three/renderer';
import { cruiserPlasma } from './cruiserPlasma';
import { CANS, TALL, SPAN, buildCruiserWith } from './cruiser3dCore';
import { glassDome } from './cruiserGlass';

export { CANS, CREW, GLASS, TALL, crewLife } from './cruiser3dCore';
export { glassDome };

// The hull's light when it's drawn big (cruiser3dCore's `fine`): three steps
// of it and not the cast's one, so a white saucer has a form under a
// coloured sun. Its own copy of the hull's paint takes them (glassDome's).
let steps = null;
function fineLight(paint) {
  if (!('gradientMap' in paint)) return;
  if (!steps) {
    steps = new THREE.DataTexture(new Uint8Array([132, 132, 132, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    steps.minFilter = steps.magFilter = THREE.NearestFilter;
    steps.generateMipmaps = false;
    steps.needsUpdate = true;
  }
  paint.gradientMap = steps;
  paint.needsUpdate = true;
}

export const buildCruiser = buildCruiserWith({ createMeshyCast, inkHull, glassDome, dress, fineLight });

export async function createCruiser3D(canvas) {
  let renderer;
  try {
    renderer = quiet(new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const aspect = (canvas.clientHeight || 190) / (canvas.clientWidth || 260);
  const camera = new THREE.OrthographicCamera(-SPAN, SPAN, SPAN * aspect, -SPAN * aspect, 0.1, 60);
  // a little above it, so you see into the cockpit
  camera.position.set(0, 3.6, 12);
  camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x8a94a8, 2.1));
  const sun = new THREE.DirectionalLight(0xfff6e8, 2.3);
  sun.position.set(-4, 9, 7);
  scene.add(sun);

  const cruiser = await buildCruiser();
  if (!cruiser) {
    renderer.dispose();
    return null;
  }
  const ship = cruiser.group;
  const bells = CANS.map(([x, y, z]) => [x, y - TALL / 2, z]);
  const jets = cruiserPlasma(ship, bells, 3.54 / 8.532, -1, undefined, { light: true });
  let previous = 0;
  let lean = 0;
  let dive = 0; // (pose's v, for the crew)
  scene.add(ship);

  const fit = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(pixelRatio(2)); // lib/device: lower on a phone or a weak device
    renderer.setSize(w, h, false);
    const a = h / w;
    camera.top = SPAN * a;
    camera.bottom = -SPAN * a;
    camera.updateProjectionMatrix();
  };
  fit();
  // its shaders linked in the background before its first frame (the flat
  // drawing flies meanwhile), so drawing it doesn't stop the page
  await precompile(renderer, scene, camera);

  return {
    // h: how much it's heading right (-1 left … 1 right), v: down (0 … 1),
    // bank and roll in radians
    pose({ h = 1, v = 0, bank = 0, roll = 0 }) {
      dive = v;
      lean = bank; // (how steeply it's going down: Morty's nerves)
      // the nose's angle from screen-right round towards you: always a little
      // towards you, so you see who's flying
      const a = 0.4 + ((1 - h) / 2) * (Math.PI - 0.8);
      ship.rotation.set(v * 0.26, Math.PI / 2 - a, bank + roll);
    },
    render(t) {
      cruiser.update(t, { dive, bank: lean });
      jets.update(t - previous, .7 + .3 * dive, 0, 1);
      previous = t;
      renderer.render(scene, camera);
    },
    fit,
    dispose() {
      jets.dispose();
      cruiser.dispose();
      renderer.dispose();
      releaseContext(renderer); // (lib/three/renderer: once nothing is compiling)
    },
  };
}
