import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createHoleDraw } from './holeDraw';
import { holeOf } from './holes';
import { TRACE } from '../universe/shared/holes';

const fakePost = () => {
  const asked = [];
  return { asked, hole: (o) => (asked.push(o), Boolean(o)) };
};
const cameraAt = (p, look) => {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 12000);
  c.position.set(...p);
  c.lookAt(...look);
  c.updateMatrixWorld();
  return c;
};

describe('a galaxy black hole drawn', () => {
  const maw = holeOf('maw');

  it('is the map’s drawing at its size, where it hangs, its disk turned as its pull goes round', () => {
    const scene = new THREE.Scene();
    const draw = createHoleDraw(scene, { post: fakePost() });
    draw.set(maw);
    const g = scene.getObjectByName('hole-maw');
    expect(g.position.toArray()).toEqual(maw.at);
    let meshes = 0;
    g.traverse((o) => o.isMesh && meshes++);
    expect(meshes).toBe(4); // (the shadow, the plate, the disk, the jets: blackHole.js)
    const tilt = g.children.find((c) => c.isGroup);
    const n = new THREE.Vector3(0, 1, 0).applyEuler(tilt.rotation);
    expect(n.toArray().map((v, i) => v - maw.axis[i]).every((d) => Math.abs(d) < 1e-9)).toBe(true);
    draw.set(null);
    expect(scene.getObjectByName('hole-maw')).toBeUndefined();
  });

  it('is traced close in, its meshes giving way, and left to them far off', () => {
    const scene = new THREE.Scene();
    const post = fakePost();
    const draw = createHoleDraw(scene, { post });
    draw.set(maw);
    const [x, y, z] = maw.at;
    // far off, past TRACE.far shadows: the meshes alone
    expect(draw.frame(cameraAt([x + maw.r * (TRACE.far + 5), y, z], maw.at), 1)).toBe(0);
    expect(post.asked.at(-1)).toBeNull();
    // close in, looking at it: the trace has it, and the shadow's sphere is gone
    expect(draw.frame(cameraAt([x + maw.r * 20, y, z], maw.at), 1)).toBe(1);
    const o = post.asked.at(-1);
    expect(o.r).toBe(maw.r);
    expect(o.n.toArray()).toEqual(maw.axis);
    let shadow = null;
    scene.getObjectByName('hole-maw').traverse((m) => m.isMesh && m.geometry.type === 'SphereGeometry' && (shadow = m));
    expect(shadow.material.visible).toBe(false);
    draw.frame(cameraAt([x + maw.r * (TRACE.far + 5), y, z], maw.at), 1);
    expect(shadow.material.visible).toBe(true);
    // hidden behind a jump's tunnel, or with motion reduced: none
    expect(draw.frame(cameraAt([x + maw.r * 20, y, z], maw.at), 1, { shown: false })).toBe(0);
    expect(scene.getObjectByName('hole-maw').visible).toBe(false);
    expect(draw.frame(cameraAt([x + maw.r * 20, y, z], maw.at), 1, { reduced: true })).toBe(0);
    draw.dispose();
    expect(post.asked.at(-1)).toBeNull();
  });
});
