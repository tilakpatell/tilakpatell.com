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
