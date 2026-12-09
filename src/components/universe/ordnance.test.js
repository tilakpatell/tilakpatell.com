import { describe, expect, it } from 'vitest';
import { ROUND_FORMS, powerShot, shotLook } from './shotLooks';
import { ORDNANCE_FORMS, createOrdnance } from './ordnance';

const draws = (o) => {
  let n = 0;
  o.traverseVisible((x) => {
    if (x.isMesh || x.isSprite) n += 1;
  });
  return n;
};

describe('the heavy rounds’ bodies', () => {
  it('makes every round form shotLooks.js names', () => {
    expect([...ORDNANCE_FORMS].sort()).toEqual([...ROUND_FORMS].sort());
  });
  it('each crew’s rack as itself, in a handful of draws', () => {
    const kit = createOrdnance();
    const parts = (b) => b.children.map((c) => c.name);
    const of = (kind) => kit.body(shotLook(kind, 'heavy'));
    expect(parts(of('xwing'))).toEqual(['core', 'halo', 'flare', 'tail']);
    expect(parts(of('falcon'))).toEqual(['body', 'flame', 'halo']);
    expect(parts(of('cruiser'))).toEqual(['spin', 'swirl', 'tail']);
    expect(parts(of('rv'))).toEqual(['spin', 'glint', 'halo', 'tail']);
    for (const kind of ['xwing', 'falcon', 'cruiser', 'rv']) expect(draws(of(kind)), kind).toBeLessThanOrEqual(4);
    kit.dispose();
  });
  it('a look’s size scales the whole body (Walt’s Say my name is the crystal, big)', () => {
    const kit = createOrdnance();
    const big = kit.body(powerShot('heisenberg'));
    expect(big.name).toBe('round:crystal');
    expect(big.scale.x).toBe(powerShot('heisenberg').size);
    expect(kit.body(shotLook('rv', 'heavy')).scale.x).toBe(1);
    kit.dispose();
  });
  it('shares a colour’s materials between rounds, and the lit parts are plain standard ones (no shader of its own)', () => {
    const kit = createOrdnance();
    const a = kit.body(shotLook('falcon', 'heavy'));
    const b = kit.body(shotLook('falcon', 'heavy'));
    expect(a.getObjectByName('flame').material).toBe(b.getObjectByName('flame').material);
    expect(a.getObjectByName('body').material.type).toBe('MeshStandardMaterial');
    const kinds = new Set();
    for (const form of ORDNANCE_FORMS) kit.body({ form, colour: '#ffffff' }).traverse((o) => o.material && kinds.add(o.material.type));
    expect([...kinds].sort()).toEqual(['MeshBasicMaterial', 'MeshStandardMaterial', 'SpriteMaterial']);
    kit.dispose();
  });
  it('the grenade turns end over end and the crystal tumbles as they fly; the missile’s flame flickers', () => {
    const kit = createOrdnance();
    const g = kit.body(shotLook('cruiser', 'heavy'));
    const c = kit.body(shotLook('rv', 'heavy'));
    const m = kit.body(shotLook('falcon', 'heavy'));
    const flames = new Set();
    for (let i = 0; i < 6; i++) {
      kit.step(0.05);
      for (const b of [g, c, m]) kit.animate(b, 0.05);
      flames.add(m.getObjectByName('flame').scale.z.toFixed(3));
    }
    expect(g.getObjectByName('spin').rotation.x).toBeCloseTo(9 * 0.3, 6);
    expect(c.getObjectByName('spin').rotation.y).toBeGreaterThan(0.5);
    expect(flames.size).toBeGreaterThan(1);
    kit.dispose();
  });
  it('its halos are pictures worked out here (no canvas, nothing from a page)', () => {
    const kit = createOrdnance();
    const tex = kit.body(shotLook('xwing', 'heavy')).getObjectByName('flare').material.map;
    expect(tex.isDataTexture).toBe(true);
    const { data, width } = tex.image;
    const alpha = (x, y) => data[(y * width + x) * 4 + 3];
    // (bright in its middle and along its spikes, dark between them at the edge)
    expect(alpha(width / 2, width / 2)).toBeGreaterThan(200);
    expect(alpha(width - 8, width / 2)).toBeGreaterThan(alpha(width - 12, width - 12));
    kit.dispose();
  });
});

describe('the bodies’ numbers', () => {
  it('every colour in every body is a number (a NaN in one glow spreads over the whole picture in the bloom)', () => {
    const kit = createOrdnance();
    for (const form of ORDNANCE_FORMS)
      kit.body({ form, colour: '#ffb347' }).traverse((o) => {
        for (const name of ['position', 'color']) {
          const a = o.geometry?.attributes?.[name];
          if (a) expect(Array.from(a.array).every(Number.isFinite), `${form} ${o.name} ${name}`).toBe(true);
        }
      });
    kit.dispose();
  });
});
