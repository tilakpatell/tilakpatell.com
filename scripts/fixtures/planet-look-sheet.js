/* global window, document */
// The page scripts/planet-look-sheet.mjs drives: one body at a time, built
// from a planet's look as the universe builds it (galaxy/bodies.js), lit from
// the upper left and drawn once. window.__LOOKS__.show(row, moon) draws it.
import * as THREE from 'three';
import { buildBody } from '../../src/components/galaxy/bodies.js';
import { planetLook } from '../../src/lib/space/planetLook.js';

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

window.__LOOKS__ = {
  ready: true,
  show(row, moon = false) {
    if (body) {
      scene.remove(body.group);
      body.dispose?.();
    }
    const r = moon ? 6 : 40;
    body = buildBody(planetLook(row), { r, tier: 'high', small: moon });
    scene.add(body.group);
    // (the disc and its air filling the frame: the air's shell reaches past the radius)
    camera.position.set(0, 0, (r * 1.18) / Math.tan((15 * Math.PI) / 180));
    camera.lookAt(0, 0, 0);
    body.setSuns?.([sun]);
    body.setDetail?.(1);
    body.update(12.3, camera, 0);
    renderer.render(scene, camera);
    return true;
  },
};
