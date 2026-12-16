import { describe, expect, it } from 'vitest';
import { SKIN_MATERIAL, SKIN_ROUGHNESS, skinFinish } from './walrus';

const body = (...names) => {
  const meshes = names.map((name) => ({ isMesh: true, material: { name, metalness: 0, roughness: 1, metalnessMap: { packed: true }, roughnessMap: { packed: true }, userData: {} } }));
  return { meshes, traverse: (fn) => meshes.forEach(fn) };
};

describe('a 2017 body’s skin', () => {
  it('names the game’s head material and none of its cloth, armour or headgear', () => {
    expect(SKIN_MATERIAL.test('mat_head')).toBe(true);
    for (const name of ['M_Torso_05', 'm_gloves_03', 'SP_ImperialOfficer_Hat_mat_hat', 'm_headgear_12', 'M_Headgear_05', 'm_helmet', 'm_head', 'M_Grievous_01_Head']) expect(SKIN_MATERIAL.test(name), name).toBe(false);
  });
  it('gives the head a skin’s finish in place of its empty packed channels, once', () => {
    const b = body('mat_head', 'M_Torso_05');
    expect(skinFinish(b)).toBe(1);
    const [head, torso] = b.meshes.map((m) => m.material);
    expect(head).toMatchObject({ metalness: 0, metalnessMap: null, roughness: SKIN_ROUGHNESS, roughnessMap: null });
    // (a mirror is what it was: a skin is neither that nor chalk)
    expect(SKIN_ROUGHNESS).toBeGreaterThan(0.4);
    expect(SKIN_ROUGHNESS).toBeLessThan(0.75);
    expect(torso.roughnessMap).toEqual({ packed: true });
    expect(torso.roughness).toBe(1);
    // the material is shared by every copy of the body: a second copy changes nothing more
    expect(skinFinish(b)).toBe(0);
  });
  it('takes a body with no head, a mesh with several materials, and nothing at all', () => {
    expect(skinFinish(body('m_body', 'lambert1'))).toBe(0);
    const many = { traverse: (fn) => fn({ isMesh: true, material: [{ name: 'mat_head', userData: {} }, { name: 'mat_eyes', userData: {} }] }) };
    expect(skinFinish(many)).toBe(1);
    expect(skinFinish(null)).toBe(0);
  });
});
