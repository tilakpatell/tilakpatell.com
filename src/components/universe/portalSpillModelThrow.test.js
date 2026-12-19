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
const { MODEL_THINGS } = await import('./portalSpillModels');
const { METRE } = await import('./foot');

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
    // (grown, its real size: the pop at most 1.3 times it)
    expect(one.scale.x).toBeLessThanOrEqual(MODEL_THINGS.crystal.metres * METRE * 1.31);
    expect(one.scale.x).toBeGreaterThan(MODEL_THINGS.crystal.metres * METRE * 0.5);
    spill.dispose();
  });

  it('calls optional prepare on cloned GLBs before showing them', async () => {
    const parent = new THREE.Group();
    let finish;
    const prepare = vi.fn(() => new Promise((r) => (finish = r)));
    const spill = createPortalSpill(parent, { at: AT, r: R, make: () => ({ group: new THREE.Group() }), prepare });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(AT[0] + 300, AT[1], AT[2] + 400);
    camera.lookAt(...AT);
    camera.updateMatrixWorld(true);
    const held = spill.group.getObjectByName('portal-spill-models');
    spill.throwOut('crystal');
    spill.update(0, camera);
    await Promise.resolve();
    await Promise.resolve();
    spill.update(4, camera);
    expect(prepare).toHaveBeenCalledOnce();
    expect(held.children.some((h) => h.visible && h.children[0]?.name === 'model:crystal')).toBe(false);
    finish();
    await Promise.resolve();
    await Promise.resolve();
    spill.update(4, camera);
    expect(held.children.some((h) => h.visible && h.children[0]?.name === 'model:crystal')).toBe(true);
    spill.dispose();
  });
});
