import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { fill } from './scenes';

// a merged static of n triangles, solid, in a land's group
function landWith(n) {
  const frame = new THREE.Group();
  const pos = new Float32Array(n * 9).map((_, i) => i % 7);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
  mesh.userData.solid = true;
  frame.add(mesh);
  return frame;
}

describe('the solid grid’s fill', () => {
  it('stops for the frame by the clock, not by a count, and fills every triangle in the end', () => {
    const frame = landWith(5000);
    let added = 0;
    const grid = { add: () => void added++ };
    // (a clock that moves a millisecond each look: two looks a slice at 2 ms)
    let t = 0;
    const job = fill(frame, frame, grid, { ms: 2, now: () => (t += 1) });
    let slices = 0;
    while (!job.next().done) slices++;
    expect(added).toBe(5000);
    // (5,000 triangles looked at every 512: about one slice each two looks)
    expect(slices).toBeGreaterThan(2);
    expect(slices).toBeLessThan(10);
  });

  it('runs through in one slice when the clock says there is time', () => {
    const frame = landWith(3000);
    let added = 0;
    const job = fill(frame, frame, { add: () => void added++ }, { ms: 2, now: () => 0 });
    expect(job.next().done).toBe(true);
    expect(added).toBe(3000);
  });
});
