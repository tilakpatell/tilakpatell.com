import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createKit } from './herokit';

const tris = (mesh) => mesh.geometry.attributes.position.count / 3;

describe('the party’s kit', () => {
  it('strings beads in one draw, rounder the more detail there is', () => {
    const points = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(2, 0, 0)];
    const round = createKit();
    const plain = createKit({ bead: 0 });
    const a = round.beads(points, ['#ffb000']);
    const b = plain.beads(points, ['#ffb000']);
    expect(a.count).toBe(3);
    expect(b.count).toBe(3);
    expect(tris(a)).toBe(80);
    expect(tris(b)).toBe(20);
    round.dispose();
    plain.dispose();
  });
});

describe('the low strings up close', () => {
  it('rounds out a low string near the eye, and only that one', () => {
    const kit = createKit({ bead: 0 });
    const nearBy = kit.beads([new THREE.Vector3(0, 2.4, 0), new THREE.Vector3(1, 2.4, 0)], ['#ff8a00']);
    const far = kit.beads([new THREE.Vector3(0, 2.4, 40), new THREE.Vector3(1, 2.4, 40)], ['#ff8a00']);
    kit.near(new THREE.Vector3(0.5, 1.6, 1.4));
    expect(tris(nearBy)).toBe(80);
    expect(tris(far)).toBe(20);
    // walked away from, it's the low bead again
    kit.near(new THREE.Vector3(0.5, 1.6, 20));
    expect(tris(nearBy)).toBe(20);
    kit.dispose();
  });

  it('leaves a full-detail kit as it is', () => {
    const kit = createKit();
    const s = kit.beads([new THREE.Vector3(0, 0, 0)], ['#ff8a00']);
    kit.near(new THREE.Vector3(0, 0, 0));
    expect(tris(s)).toBe(80);
    kit.dispose();
  });
});
