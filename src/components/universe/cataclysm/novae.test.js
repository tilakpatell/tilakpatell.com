import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

// (no canvas here: the soft dot and the pictures stood in for)
vi.mock('./glow', () => ({ spotTexture: () => new THREE.Texture() }));
vi.mock('../../../lib/three/textures', () => ({ loadTexture: () => Promise.resolve(new THREE.Texture()), variant: (url) => url }));

const { createNovae } = await import('./novae');

const camera = () => {
  const c = new THREE.PerspectiveCamera(60, 1.6, 1, 1e6);
  c.position.set(0, 0, 3000);
  c.updateMatrixWorld();
  return c;
};
const sun = (o) => ({ id: 'S', mode: 'gone', at: [0, 0, 0], r: 100, colour: '#ffb070', super: false, goneAt: 0, blast: null, ...o });
const shown = (parent, name) => parent.children.filter((g) => g.name === name && g.visible);

describe('a star blown, drawn', () => {
  it('flashes and runs its shell out to where the physics has the front', () => {
    const parent = new THREE.Group();
    const novae = createNovae(parent);
    novae.blow({ id: 'S', at: [0, 0, 0], r: 100, colour: '#ffb070' });
    const blast = { reach: 4000, speed: 900, age: 1 };
    expect(novae.update(0.1, camera(), [sun({ blast })], 1)).toBe(true);
    const [g] = shown(parent, 'cataclysm-nova');
    const shell = g.children.find((c) => c.isMesh && c.material.isShaderMaterial);
    expect(shell.visible).toBe(true);
    expect(shell.scale.x).toBeCloseTo(900);
  });

  it('leaves a remnant where it was, swelling, as often as the frame walks the list', async () => {
    const parent = new THREE.Group();
    const novae = createNovae(parent);
    const list = [sun({ goneAt: 0 })];
    novae.update(0.1, camera(), list, 1);
    await new Promise((r) => setTimeout(r, 0)); // (the picture in)
    novae.update(0.1, camera(), list, 2);
    const [rem] = shown(parent, 'cataclysm-remnant');
    expect(rem).toBeTruthy();
    const small = rem.children[0].scale.x;
    novae.update(0.1, camera(), list, 20);
    expect(rem.children[0].scale.x).toBeGreaterThan(small);
    // (a star still burning leaves none)
    novae.update(0.1, camera(), [sun({ mode: 'on' })], 21);
    expect(shown(parent, 'cataclysm-remnant')).toHaveLength(0);
    novae.dispose();
  });
});
