import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./portalSpillModelLoad', () => ({
  loadModelThing: (kind) => {
    const root = new THREE.Group();
    root.name = `model:${kind}`;
    return Promise.resolve({ root });
  },
}));

const { createPortalSpill } = await import('./portalSpill');
const { COUCH_METRES, MODEL_THINGS } = await import('./portalSpillModels');
const { SPILL } = await import('./portalSpillPlan');

const AT = [-3000, 40, 900];
const R = 55;

describe('the rift throws its nine models', () => {
  it('as models of their own, beside the built things, at their real size', async () => {
    const parent = new THREE.Group();
    const spill = createPortalSpill(parent, { at: AT, r: R, make: () => ({ group: new THREE.Group() }) });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(AT[0] + 300, AT[1], AT[2] + 400);
    camera.lookAt(...AT);
    camera.updateMatrixWorld(true);
    const held = spill.group.getObjectByName('portal-spill-models');
    expect(spill.throwOut('crystal')).toBe(true);
    spill.update(0, camera);
    await Promise.resolve();
    await Promise.resolve();
    spill.update(0.0, camera); // (the model is there now)
    spill.update(4, camera);
    const shown = held.children.filter((h) => h.visible);
    expect(shown.length).toBeGreaterThan(0);
    const one = shown.find((h) => h.children[0]?.name === 'model:crystal');
    expect(one).toBeTruthy();
    // (fully grown, a palm's size beside a couch of the average size the built ones are thrown at)
    const couch = ((SPILL.thing.size[0] + SPILL.thing.size[1]) / 2) * R;
    expect(one.scale.x).toBeLessThanOrEqual((couch * MODEL_THINGS.crystal.metres * 1.31) / COUCH_METRES);
    expect(one.scale.x).toBeGreaterThan((couch * MODEL_THINGS.crystal.metres * 0.5) / COUCH_METRES);
    spill.dispose();
  });
});
