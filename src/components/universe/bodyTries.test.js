import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { SITE_FIGURES, STAND_IN, bodyTries, triedLine } from './bodyTries';
import { PARTY, castSpec } from './footFigures';
import { bodyOf } from '../../lib/cast/bodies';

describe('the bodies a crew member may walk in', () => {
  it('is their own first, then the site’s figure of them, then a trooper: never the mannequin', () => {
    const han = PARTY.falcon.find((p) => p.id === 'han');
    const tries = bodyTries(han, castSpec);
    expect(tries.map((t) => t.as)).toEqual([null, 'site', 'trooper']);
    expect(tries[1].spec.src.url).toBe(SITE_FIGURES.han);
    expect(tries[1].spec.rig).toBeUndefined();
    expect(tries[2].spec.rig).toBe('walrus');
    expect(tries[2].spec.id).toBe('han');
    expect(tries[2].spec.gun).toBe(han.gun);
  });
  it('stands Chewie, who has no figure of the site’s, straight in by a trooper', () => {
    const chewie = PARTY.falcon.find((p) => p.id === 'chewie');
    expect(bodyTries(chewie, castSpec).map((t) => t.as)).toEqual([null, 'trooper']);
  });
  it('leaves a figure built by design, and the site’s own models, as they are', () => {
    expect(bodyTries(PARTY.xwing.find((p) => p.id === 'artoo'), castSpec).map((t) => t.as)).toEqual([null]);
    expect(bodyTries(PARTY.rv[0], castSpec).map((t) => t.as)).toEqual([null]);
    expect(bodyTries(PARTY.cruiser[0], castSpec).map((t) => t.as)).toEqual([null]);
    expect(bodyTries(null)).toEqual([]);
  });
  it('falls back only to files the site carries: committed, or the trooper’s light cut', () => {
    for (const url of Object.values(SITE_FIGURES)) expect(existsSync(`public${url}`), url).toBe(true);
    const row = bodyOf(STAND_IN);
    expect(row.lod).toBe(true);
    expect(existsSync(`public${row.url.replace(/\.glb$/, '.lod1.glb')}`)).toBe(true);
  });
  it('says loudly which body did not arrive, and what walks instead', () => {
    expect(triedLine({ name: 'Han' }, 'site', '/x.glb')).toContain('Han’s body did not arrive (/x.glb)');
    expect(triedLine({ name: 'Chewie' }, 'trooper', '/y.glb')).toContain('stood in by a trooper');
  });
});

describe('every crew member on foot ends on a body the site carries', () => {
  // (committed in public/, or Meshy's cast, or built by design; a game body in the bucket alone never ends the line)
  const carried = (s) => Boolean(s.src?.built || s.src?.meshy || (s.src?.url && (existsSync(`public${s.src.url}`) || (s.cuts?.lod && existsSync(`public${s.src.url.replace(/\.glb$/, '.lod1.glb')}`)))));
  for (const [ship, crew] of Object.entries(PARTY))
    for (const spec of crew)
      it(`${spec.name} of the ${ship}`, () => {
        const tries = bodyTries(spec, castSpec);
        expect(carried(tries.at(-1).spec), `${spec.id}: ${JSON.stringify(tries.at(-1).spec.src)}`).toBe(true);
      });
});
