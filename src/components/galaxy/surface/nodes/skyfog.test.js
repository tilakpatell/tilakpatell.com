import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { skyMaterial } from './sky';
import { createSkyFog } from './skyfog';
import { SITE as BESPIN } from '../sites/bespin';

// the uniforms the GLSL original (../skyfog.js) had when it was deleted
// (2026-12-05)
const NAMES = ['uSfBelow', 'uSfBelowK', 'uSfHalo', 'uSfHaze', 'uSfHazeK', 'uSfHorizon', 'uSfMix', 'uSfSunColor', 'uSfSunDir', 'uSfSunSize', 'uSfZenith'];

describe('the sky’s fog as nodes', () => {
  it('the same uniforms, the dome’s own shared', () => {
    const sky = skyMaterial(BESPIN);
    const f = createSkyFog(sky);
    expect(Object.keys(f.uniforms).sort()).toEqual(NAMES);
    expect(f.uniforms.uSfZenith).toBe(sky.uniforms.uZenith);
    expect(f.uniforms.uSfSunDir).toBe(sky.uniforms.uSunDir);
    f.look({ halo: '#553311', below: 0.7 });
    expect(f.uniforms.uSfHalo.value.getHex()).toBe(0x553311);
    expect(f.uniforms.uSfBelowK.value).toBe(0.7);
    f.indoors(true);
    expect(f.uniforms.uSfMix.value).toBe(0);
  });

  it('patches what takes fog once, swaps a classic material for its twin, leaves the rest', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    const lit = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const noFog = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ fog: false }));
    scene.add(lit, noFog);
    f.scene(scene);
    expect(lit.material.isNodeMaterial).toBe(true);
    expect(lit.material.userData.skyFog).toBe(true);
    expect(lit.material.customProgramCacheKey()).toContain('skyfog');
    expect(noFog.material.userData.skyFog).toBeFalsy();
    const m = lit.material;
    f.scene(scene);
    expect(lit.material).toBe(m);
  });

  // (the scene went over its whole graph every frame to find what had come in since: watch notes each thing as it is
  // added, and flush, before the frame, fogs those alone)
  const box = (material = new THREE.MeshStandardMaterial()) => new THREE.Mesh(new THREE.BoxGeometry(), material);
  const fogged = (o) => o.material.isNodeMaterial === true && o.material.userData.skyFog === true;
  const listeners = (o) => Object.values(o._listeners ?? {}).flat().length;

  it('watch fogs what is there, and flush each thing added since, however deep', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    const things = new THREE.Group();
    const there = box();
    things.add(there);
    scene.add(things);
    f.watch(scene);
    expect(fogged(there)).toBe(true);
    // straight into the scene; into a group that was there
    const late = box();
    scene.add(late);
    const deep = box();
    things.add(deep);
    f.flush();
    expect(fogged(late)).toBe(true);
    expect(fogged(deep)).toBe(true);
    // into a group that came later, made whole or filled afterwards, in the same frame or a later one
    const ship = new THREE.Group();
    ship.add(box());
    things.add(ship);
    const part = box();
    ship.add(part);
    f.flush();
    expect(fogged(ship.children[0])).toBe(true);
    expect(fogged(part)).toBe(true);
    const later = box();
    ship.add(later);
    f.flush();
    expect(fogged(later)).toBe(true);
    // in a hand: onto a bone of a figure that was there
    const bone = new THREE.Bone();
    const figure = new THREE.Group();
    figure.add(bone);
    scene.add(figure);
    f.flush();
    const saber = box();
    bone.add(saber);
    f.flush();
    expect(fogged(saber)).toBe(true);
  });

  it('a thing is fogged as it stands when the frame comes, dressed after it was put in', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    f.watch(scene);
    const material = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const a = box(material);
    scene.add(a);
    // (what put it in goes on dressing the material it made: the twin is made of that, at the frame)
    expect(a.material).toBe(material);
    material.color.set('#336699');
    material.fog = true;
    f.flush();
    expect(fogged(a)).toBe(true);
    expect(a.material.color.getHexString()).toBe('336699');
  });

  it('flush with nothing new goes over nothing', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    const a = box();
    scene.add(a);
    f.watch(scene);
    let walked = 0;
    const traverse = scene.traverse.bind(scene);
    scene.traverse = (fn) => ((walked += 1), traverse(fn));
    for (let i = 0; i < 10; i++) f.flush();
    expect(walked).toBe(0);
  });

  it('watch takes a thing once: a material it has fogged is the one kept', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    f.watch(scene);
    const a = box();
    scene.add(a);
    f.flush();
    const m = a.material;
    scene.remove(a);
    scene.add(a);
    f.flush();
    f.scene(scene);
    expect(a.material).toBe(m);
  });

  it('a thing taken out of the world is let go, and taken afresh when it is back', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    const cell = new THREE.Group();
    const inner = new THREE.Group();
    cell.add(inner);
    scene.add(cell);
    f.watch(scene);
    expect(listeners(inner)).toBeGreaterThan(0);
    scene.remove(cell);
    expect(listeners(cell)).toBe(0);
    expect(listeners(inner)).toBe(0);
    const away = box();
    inner.add(away);
    f.flush();
    expect(away.material.isNodeMaterial).toBeFalsy();
    scene.add(cell);
    f.flush();
    expect(fogged(away)).toBe(true);
    const back = box();
    inner.add(back);
    f.flush();
    expect(fogged(back)).toBe(true);
  });

  it('one put in and taken out before the frame is left alone', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    f.watch(scene);
    const bolt = new THREE.Group();
    bolt.add(box());
    scene.add(bolt);
    scene.remove(bolt);
    f.flush();
    expect(bolt.children[0].material.isNodeMaterial).toBeFalsy();
    expect(listeners(bolt)).toBe(0);
  });

  it('dispose stops the watch: what is added after is left as it came', () => {
    const f = createSkyFog(skyMaterial(BESPIN));
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    scene.add(group);
    f.watch(scene);
    const before = box();
    scene.add(before);
    f.dispose();
    const a = box();
    const b = box();
    scene.add(a);
    group.add(b);
    f.flush();
    for (const o of [before, a, b]) expect(o.material.isNodeMaterial).toBeFalsy();
    expect(listeners(scene)).toBe(0);
    expect(listeners(group)).toBe(0);
  });
});
