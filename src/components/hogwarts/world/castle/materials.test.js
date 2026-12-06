import { describe, expect, it } from 'vitest';
import { createHouse } from '../../../../lib/three/houseNodes';
import { createCastleMaterials } from './materials';

const SHINY = ['slate', 'lead', 'iron', 'glass', 'ashlar', 'dressed', 'rubble'];

describe('the castle’s materials answer the light as themselves', () => {
  it('on mid and high: slate, lead, iron, glass and the (wet) stones ask the house for a sheen, the timber stays matte', () => {
    for (const tier of ['mid', 'high']) {
      const m = createCastleMaterials({ house: createHouse(), tier });
      for (const name of SHINY) {
        expect(m[name].isMeshPhongNodeMaterial, `${tier} ${name}`).toBe(true);
        expect(m[name].specularNode, name).toBeTruthy();
        expect(m[name].userData.house, name).toBeTruthy();
      }
      expect(m.timber.isMeshLambertNodeMaterial).toBe(true);
      m.dispose();
    }
  });

  it('on low every one is the house’s matte Lambert, as before', () => {
    const m = createCastleMaterials({ house: createHouse(), tier: 'low' });
    for (const name of [...SHINY, 'timber', 'pane']) {
      expect(m[name].isMeshLambertNodeMaterial, name).toBe(true);
      expect(m[name].isMeshPhongNodeMaterial, name).toBeFalsy();
    }
    m.dispose();
  });

  it('without a house too (a check’s castle): the same choice', () => {
    expect(createCastleMaterials({ tier: 'high' }).slate.isMeshPhongNodeMaterial).toBe(true);
    expect(createCastleMaterials({ tier: 'low' }).slate.isMeshLambertNodeMaterial).toBe(true);
  });

  it('filters subpixel window detail in the reflected glints and the light from within', () => {
    const usesFootprint = (node) => {
      const methods = new Set();
      node.traverse((part) => methods.add(part.method));
      return methods.has('fwidth');
    };
    const castle = createCastleMaterials({ tier: 'high' });
    expect(usesFootprint(castle.glass.emissiveNode)).toBe(true);
    expect(usesFootprint(castle.glass.specularNode)).toBe(true);
    castle.dispose();

    const low = createCastleMaterials({ tier: 'low' });
    expect(usesFootprint(low.glass.emissiveNode)).toBe(false);
    low.dispose();
  });

  it('dresses the battlements in the ashlar’s scan at a metre a repeat, the walls at two and a half', () => {
    const m = createCastleMaterials({ house: createHouse(), tier: 'high' });
    expect(m.dressed.userData.core.uCoreScale.value).toBeCloseTo(1, 6);
    expect(m.ashlar.userData.core.uCoreScale.value).toBeCloseTo(1 / 2.5, 6);
    m.dispose();
  });

  it('pools the gates’ lanterns’ light as well as the doors’, a face of a gate as one', async () => {
    const { POOLS } = await import('./materials');
    const { DOORS, LAMPS } = await import('./plan');
    const gates = DOORS.filter((d) => d.kind === 'gate' && !d.plain);
    expect(POOLS.length).toBe(LAMPS.filter((l) => l.pool).length + gates.length * 2);
    for (const g of gates) {
      const near = POOLS.filter((p) => Math.hypot(p.at[0] - g.at[0], p.at[2] - g.at[1]) < 4);
      expect(near.length).toBe(2);
    }
  });
});

