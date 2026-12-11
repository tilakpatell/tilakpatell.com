import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAY, WAYS, bayAt, homeBerth, mouthAt, otherWay, screenUrl, wayOf } from './homeBays';
import { UNIVERSES, byId } from '../universes';
import { homeUrl } from './homeDress';
import { HOME_PIECES } from '../../../../scripts/meshy-home.mjs';

describe('a home station’s landing bay', () => {
  it('has two ways in, walk the first', () => {
    expect(WAYS).toEqual(['walk', 'page']);
    expect(wayOf('page')).toBe('page');
    expect(wayOf('anything')).toBe('walk');
    expect(otherWay('walk')).toBe('page');
    expect(otherWay('page')).toBe('walk');
  });

  it('hangs the bay under its station, the mouth out along the way it is turned', () => {
    expect(bayAt([10, 20, 30], 4)).toEqual([10, 20 - BAY.drop * 4, 30]);
    const m = mouthAt([0, 0, 0], 10, Math.PI / 2);
    expect(m.face[0]).toBeCloseTo(1);
    expect(m.face[2]).toBeCloseTo(0);
    expect(m.at[0]).toBeCloseTo(BAY.depth * 10);
    expect(m.at[1]).toBeCloseTo(-BAY.drop * 10);
    expect(m.r).toBeCloseTo(BAY.r * 10);
  });

  it('berths at the six home stations and nowhere else', () => {
    const homes = UNIVERSES.filter((u) => u.kind === 'core');
    expect(homes).toHaveLength(6);
    for (const u of homes) {
      const b = homeBerth(u, 0, [0, 0, 0]);
      expect(b.station).toMatchObject({ id: u.id, type: 'home', home: u.id, to: u.to, colour: u.accent });
      expect(b.mouth.face).toEqual([0, 0, 1]);
    }
    expect(homeBerth(UNIVERSES.find((u) => u.kind !== 'core'), 0, [0, 0, 0])).toBeNull();
    expect(homeBerth(byId('experience'), 0, null)).toBeNull();
  });

  it('names each station’s page picture by mode and tier', () => {
    expect(screenUrl('terminal')).toBe('/textures/universe/home/terminal-light.webp');
    expect(screenUrl('terminal', 'low', 'dark')).toBe('/textures/universe/home/terminal-dark-sm.webp');
    expect(screenUrl('terminal', 'mid', 'anything')).toBe('/textures/universe/home/terminal-light.webp');
  });

  it('has every station’s page picture made, in both modes and both sizes (scripts/home-screens.mjs)', () => {
    for (const u of UNIVERSES.filter((x) => x.kind === 'core'))
      for (const mode of ['light', 'dark'])
        for (const tier of ['high', 'low']) expect(existsSync(`public${screenUrl(u.id, tier, mode)}`), `${u.id} ${mode} ${tier}`).toBe(true);
  });

  it('has every piece’s three cuts made, the sharpest for high and ultra (scripts/meshy-home.mjs)', () => {
    expect(homeUrl('bay', 'ultra')).toBe('/models/universe/home/bayhq.glb');
    expect(homeUrl('bay', 'high')).toBe('/models/universe/home/bayhq.glb');
    expect(homeUrl('bay', 'mid')).toBe('/models/universe/home/bay.glb');
    expect(homeUrl('bay', 'low')).toBe('/models/universe/home/baylo.glb');
    const pieces = [...new Set(Object.values(HOME_PIECES))];
    expect(pieces).toContain('bay');
    for (const piece of pieces) for (const tier of ['ultra', 'high', 'mid', 'low']) expect(existsSync(`public${homeUrl(piece, tier)}`), `${piece} ${tier}`).toBe(true);
  });
});
