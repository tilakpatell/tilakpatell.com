// The fog the sky's own colour (../skyfog.js) on the node renderer: three's
// fog factor for the scene's FogExp2, its colour mixed toward the dome's
// along the view ray by uSfMix, as a fog hook (lib/three/hookNodes' onFog)
// on each material that takes fog. The uniforms are the dome's own nodes
// (./sky.js's), shared, and its own under the GLSL's names.
//
//   createSkyFog(sky) → { uniforms, patch(material), scene(root), watch(root), flush(), look({ halo, below }), indoors(on), dispose() }
//   skyFogColour(uniforms, dir) → the sky's colour that way (SKY_FOG's)
//
// `sky` is the node sky ({ uniforms } from ./sky.js's skyMaterial). A
// classic material met by scene(root) is swapped on its object for its
// node twin. scene(root) goes over the whole of root, bones and all: once
// for a thing put in the world, never once a frame. watch(root) does it
// once and then notes each thing as it is added anywhere under root (three
// says so to the parent: Object3D's `childadded`); flush(), before a frame
// is drawn, fogs what has come since the last, and nothing else: so a ship
// that flies over or a blade drawn is fogged in the sky's colour before its
// first frame, as when every frame went over the whole graph to find it,
// and whatever put it in has finished dressing it first (a twin is made
// from the material as it stands). A thing taken out is let go. A material
// put on an object already there says nothing: the scene's sweep, now and
// then, is for those. dispose() ends the watch (a model kept by a pool
// outlives the world it stood in).

import * as THREE from 'three';
import { abs, dot, exp, max, mix, pow, select, smoothstep, uniform } from 'three/tsl';
import { asNode, onFog, viewRay } from '../../../../lib/three/hookNodes';
import { rev } from './common';
import { MAX_SUNS } from './sky';

export function skyFogColour(u, dir) {
  const el = dir.y;
  let c = mix(u.uSfHorizon, u.uSfZenith, pow(smoothstep(0, 0.75, el), 0.6));
  c = mix(c, u.uSfBelow.mul(u.uSfBelowK), rev(0, -0.12, el));
  c = mix(c, u.uSfHaze, exp(abs(el).mul(-9)).mul(u.uSfHazeK));
  for (let i = 0; i < MAX_SUNS; i++) {
    // (a sun that isn't there adds nothing: its size's z is 0)
    const size = u.uSfSunSize.nodes[i];
    c = c.add(u.uSfSunColor.nodes[i].mul(pow(max(dot(dir, u.uSfSunDir.nodes[i]), 0), 12)).mul(0.32).mul(size.y).mul(select(size.z.greaterThan(0), 1, 0)));
  }
  // (the world's look: a halo round its sun, the house's)
  return c.add(u.uSfHalo.mul(pow(max(dot(dir, u.uSfSunDir.nodes[0]), 0), 6)));
}

export function createSkyFog(sky) {
  const u = sky.uniforms;
  const uniforms = {
    uSfZenith: u.uZenith,
    uSfHorizon: u.uHorizon,
    uSfBelow: u.uBelow,
    uSfHaze: u.uHaze,
    uSfHazeK: u.uHazeK,
    uSfSunDir: u.uSunDir,
    uSfSunColor: u.uSunColor,
    uSfSunSize: u.uSunSize,
    uSfMix: uniform(1),
    uSfHalo: uniform(new THREE.Color(0, 0, 0)),
    uSfBelowK: uniform(1),
  };
  const patch = (material) => {
    if (!material || material.userData.skyFog || !material.fog || !material.isNodeMaterial) return material;
    material.userData.skyFog = true;
    onFog(material, (fogColor) => mix(fogColor, skyFogColour(uniforms, viewRay()), uniforms.uSfMix), 'skyfog');
    return material;
  };
  const twin = (m) => (m && !m.isNodeMaterial && !m.isShaderMaterial ? asNode(m) : m);
  const fog = (o) => {
    if (!o.material) return;
    if (Array.isArray(o.material)) o.material = o.material.map((m) => patch(twin(m)));
    else o.material = patch(twin(o.material));
  };
  // (what is watched: everything under a watched root, each told of its own
  // children coming and going; a thing taken out of the world is let go
  // with all under it, so a cell streamed out or a bolt put back in its
  // pool is held by nothing here, and is taken afresh if it comes back)
  const hooked = new WeakSet();
  const roots = [];
  let came = []; // what has been added since the last flush
  const added = (e) => came.push(e.child);
  const removed = (e) => drop(e.child);
  function take(root) {
    root.traverse((o) => {
      fog(o);
      if (hooked.has(o)) return;
      hooked.add(o);
      o.addEventListener('childadded', added);
      o.addEventListener('childremoved', removed);
    });
  }
  function drop(root) {
    root.traverse((o) => {
      if (!hooked.delete(o)) return;
      o.removeEventListener('childadded', added);
      o.removeEventListener('childremoved', removed);
    });
  }
  // (still in the world: one added and taken out again before the frame is not)
  const inWorld = (o) => {
    for (let p = o.parent; p; p = p.parent) if (roots.includes(p)) return true;
    return false;
  };
  return {
    uniforms,
    patch,
    scene(root) {
      root.traverse(fog);
    },
    watch(root) {
      roots.push(root);
      take(root);
    },
    flush() {
      if (!came.length) return;
      const now = came;
      came = [];
      for (const o of now) if (inWorld(o)) take(o);
    },
    look({ halo = null, below = null } = {}) {
      if (halo != null) uniforms.uSfHalo.value.set(halo);
      if (below != null) uniforms.uSfBelowK.value = below;
    },
    indoors(on) {
      uniforms.uSfMix.value = on ? 0 : 1;
    },
    dispose() {
      for (const root of roots) drop(root);
      roots.length = 0;
      came = [];
    },
  };
}
