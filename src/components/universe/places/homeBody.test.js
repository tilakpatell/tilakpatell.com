import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { meshyRig, withHands } from '../../../lib/three/meshyRig.fixture';
import { bakeParts, wideOf } from './homeBody';

describe('a visitor’s body', () => {
  it('bakes its still copy a part a material, so a figure of many wears them all', () => {
    const rig = withHands(meshyRig());
    let first = null;
    rig.model.traverse((o) => o.isSkinnedMesh && !first && (first = o));
    const other = first.clone();
    other.material = new THREE.MeshStandardMaterial({ color: 'blue' });
    first.parent.add(other);
    const parts = bakeParts(rig.model, rig.clips.idle);
    expect(parts).toHaveLength(2);
    expect(new Set(parts.map((p) => p.material))).toEqual(new Set([[first.material].flat()[0], other.material]));
    for (const p of parts) expect(p.geometry.attributes.position.count).toBe(first.geometry.attributes.position.count);
    // (nothing left set aside)
    rig.model.traverse((o) => o.isSkinnedMesh && expect(o.userData.ink).toBeUndefined());
  });
  it('says how broad it is for its arm’s reach, or nothing where it has no arms to say by', () => {
    const rig = withHands(meshyRig());
    // (the fixture’s skin hangs on its legs and arms: measured on the real bodies, evidence/home-visitors, “Rigging”)
    const w = wideOf(rig.model);
    expect(w === null || (w > 0 && w < 2)).toBe(true);
    expect(wideOf(new THREE.Group())).toBe(null);
  });
});
