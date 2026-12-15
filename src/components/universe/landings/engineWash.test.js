import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DUST_COUNT, LIGHT_REACH, createEngineWash, washAt } from './engineWash';
import { METRE } from '../foot';

describe('what the engines do to the ground, by its physics', () => {
  it('lights the ground as a point source does: brighter as it comes down, by 1 / d² past half its length, out to 3.5 heights', () => {
    const at = (height) => washAt({ metres: 12.5, height, heat: 1, drive: 'ion' });
    expect(at(10).light.peak).toBeCloseTo(at(20).light.peak * 4, 9);
    expect(at(2).light.peak).toBeGreaterThan(at(10).light.peak);
    expect(at(0).light.peak).toBeLessThanOrEqual(3); // (never past three times the hull's own)
    expect(at(10).light.reach).toBeCloseTo(10 * LIGHT_REACH, 9);
    expect(LIGHT_REACH).toBeGreaterThan(3.4);
    expect(LIGHT_REACH).toBeLessThan(3.6);
    expect(washAt({ height: 5, heat: 0 }).light.peak).toBe(0); // (engines off, no light)
  });

  it('blows dust only within a few lengths, a rocket’s from furthest, and further in air than in vacuum', () => {
    const dust = (o) => washAt({ metres: 12.5, heat: 1, ...o }).dust;
    expect(dust({ height: 200, drive: 'ion' }).rate).toBe(0);
    expect(dust({ height: 5, drive: 'ion' }).rate).toBeGreaterThan(dust({ height: 20, drive: 'ion' }).rate);
    expect(dust({ height: 50, drive: 'rocket' }).rate).toBeGreaterThan(dust({ height: 50, drive: 'ion' }).rate);
    expect(dust({ height: 25, drive: 'ion', air: 1 }).rate).toBeGreaterThan(dust({ height: 25, drive: 'ion', air: 0 }).rate);
  });

  it('in vacuum the dust never billows, rises or slows; in air it does all three', () => {
    const vac = washAt({ height: 3, heat: 1, air: 0 }).dust;
    const air = washAt({ height: 3, heat: 1, air: 1 }).dust;
    expect([vac.billow, vac.rise, vac.drag]).toEqual([0, 0, 0]);
    expect(air.billow).toBeGreaterThan(0);
    expect(air.rise).toBeGreaterThan(0);
    expect(air.drag).toBeGreaterThan(0);
  });

  it('chars the ground close under the jet, a rocket’s far more than an ion drive’s, and not from high up', () => {
    const rate = (o) => washAt({ metres: 12.5, heat: 1, ...o }).scorch.rate;
    expect(rate({ height: 1, drive: 'rocket' })).toBeGreaterThan(rate({ height: 1, drive: 'ion' }) * 3);
    expect(rate({ height: 30, drive: 'rocket' })).toBe(0);
  });
});

describe('the engines’ wash on a landing', () => {
  const landing = (level, kind = 'rv', air = 1) => {
    const root = new THREE.Group();
    const wash = createEngineWash({ level });
    root.add(wash.group);
    const R = 40;
    wash.begin({ n: [0, 1, 0], R, centre: new THREE.Vector3(), tint: [0.6, 0.5, 0.4], air, kind });
    const ship = new THREE.Vector3(0, R, 0);
    const down = (metres) => ship.set(0, R + metres * METRE, 0);
    return { wash, down, ship };
  };

  it('draws on every level, never none, more motes the stronger the level', () => {
    for (const level of ['low', 'mid', 'high', 'ultra']) {
      expect(DUST_COUNT[level], level).toBeGreaterThan(0);
      const { wash, down } = landing(level);
      for (let i = 0; i < 60; i++) wash.update(1 / 30, { ship: down(3), height: 3 * METRE, heat: 1 });
      const info = wash.info();
      expect(info.light, level).toBeGreaterThan(0);
      expect(info.dust, level).toBeGreaterThan(0);
      expect(info.scorch, level).toBeGreaterThan(0);
      expect(wash.group.scale.x, level).toBeCloseTo(METRE, 12); // (at true scale: its parts in metres)
      wash.dispose();
    }
    expect(DUST_COUNT.low).toBeLessThan(DUST_COUNT.ultra);
  });

  it('spools its heat at the drive’s own pace, and keeps the scorch once the engines are off', () => {
    const { wash, down } = landing('high');
    wash.update(1 / 30, { ship: down(2), height: 2 * METRE, heat: 1 });
    expect(wash.info().heat).toBeLessThan(0.5); // (not at once)
    for (let i = 0; i < 90; i++) wash.update(1 / 30, { ship: down(2), height: 2 * METRE, heat: 1 });
    expect(wash.info().heat).toBeGreaterThan(0.95);
    const scorched = wash.info().scorch;
    for (let i = 0; i < 300; i++) wash.update(1 / 30, { ship: down(2), height: 2 * METRE, heat: 0 });
    expect(wash.info().heat).toBeLessThan(0.01);
    expect(wash.info().light).toBeLessThan(0.01);
    expect(wash.info().scorch).toBe(scorched);
    wash.end();
    expect(wash.group.visible).toBe(false);
    wash.dispose();
  });

  it('kicks up nothing from high above the ground', () => {
    const { wash, down } = landing('ultra', 'xwing');
    for (let i = 0; i < 60; i++) wash.update(1 / 30, { ship: down(400), height: 400 * METRE, heat: 1 });
    expect(wash.info().dust).toBe(0);
    expect(wash.info().scorch).toBe(0);
    wash.dispose();
  });
});
