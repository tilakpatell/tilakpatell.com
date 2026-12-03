import { describe, expect, it } from 'vitest';
import { bodyAsset, bodyKind, whoOf, withWardrobe } from './wearBodies';
import * as core from './wearCore';
import { BODIES } from './looks';

describe('the wardrobe’s bodies, with nothing put on', () => {
  it('names a look’s body as the cast’s kind and its model’s file', () => {
    expect(bodyKind({ body: 'tinyrick' })).toBe('wd:tinyrick');
    expect(bodyAsset({ body: 'tinyrick' })).toBe('tinyrick');
    // (a body the wardrobe doesn't know: its own name, as it always was)
    expect(bodyAsset({ body: 'nobody' })).toBe('nobody');
  });

  it('says whose a look is by its body, Rick’s when it is nobody’s', () => {
    expect(whoOf({ body: BODIES.morty[0].id })).toBe('morty');
    expect(whoOf({ body: 'nobody' })).toBe('rick');
  });

  it('puts every body of the wardrobe in a cast’s table, the cast’s own kept', () => {
    const all = Object.values(BODIES).flat();
    const opts = withWardrobe({ kinds: { cop: { a: 'cop', h: 1.8 } }, rigged: new Set(['cop']), ink: 2 });
    expect(opts.ink).toBe(2);
    expect(opts.kinds.cop).toEqual({ a: 'cop', h: 1.8 });
    for (const b of all) {
      expect(opts.kinds[`wd:${b.id}`]).toEqual({ a: b.asset, h: b.h });
      expect(opts.rigged.has(b.asset)).toBe(true);
    }
    expect(opts.rigged.has('cop')).toBe(true);
  });

  it('is what the wardrobe’s own wearing lends on', () => {
    for (const n of ['bodyAsset', 'bodyKind', 'whoOf', 'withWardrobe']) expect(core[n]).toBe({ bodyAsset, bodyKind, whoOf, withWardrobe }[n]);
  });
});
