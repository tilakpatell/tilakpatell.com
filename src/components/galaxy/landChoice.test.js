import { describe, expect, it } from 'vitest';
import { WANTS, landChoice, stepWay } from './landChoice';
import { GAME_MENU, waysDown } from './gameLevels';
import { WHY } from '../../lib/bf2web/engineSupport.js';

describe('the two ways down a world the engine plays', () => {
  it('asks between Battlefront II and the open world, side by side in that order, on every such world', () => {
    for (const system of Object.keys(GAME_MENU)) {
      const c = landChoice(system);
      expect(c.ways.map((w) => w.id), system).toEqual(['battlefront', 'world']);
      expect(c.ways.map((w) => w.title), system).toEqual(['Battlefront II', 'Open world']);
      expect(c.ways.map((w) => w.to), system).toEqual([waysDown(system).battlefront, waysDown(system).world]);
      // (the open world is the galaxy's surface in free roam, never a mission the engine's world withholds)
      expect(c.ways[1].to, system).toMatch(/^\/galaxy\/[a-z0-9-]+\/surface\?mode=free$/);
      for (const w of c.ways) expect(Object.keys(WANTS), w.id).toContain(w.id);
    }
  });
  it('asks nothing of a world with the one way down', () => {
    expect(landChoice('endor')).toBe(null);
    expect(landChoice('tatooine', { name: 'Tatooine' })).toBe(null);
  });
  it('names the place as its card does, and gives each side a picture', () => {
    const c = landChoice('hoth', { name: 'Hoth' });
    expect(c.place).toBe('Hoth');
    expect(c.ways[0].about).toBe('The 2017 game’s own Hoth, in its engine: its menu, its bots and its rounds.');
    expect(c.ways[1].about).toBe('The galaxy’s own Hoth, in free roam: walk, ride, talk and find things.');
    for (const w of c.ways) expect(w.film?.poster, w.id).toMatch(/^\/films\/bf2017\/.+\.webp$/);
    expect(c.ways[0].film.slug).not.toBe(c.ways[1].film.slug);
  });
  it('starts on Battlefront where the engine can run or nobody asked, on the open world where it can’t, and says why', () => {
    expect(landChoice('hoth').first).toBe('battlefront');
    expect(landChoice('hoth', { runs: { ok: true, missing: [] } })).toMatchObject({ first: 'battlefront', ways: [{ can: true, state: 'Needs a desktop browser with WebGPU' }, { can: true }] });
    const phone = landChoice('hoth', { runs: { ok: false, missing: [WHY.mobile, WHY.cores] } });
    expect(phone.first).toBe('world');
    expect(phone.ways[0]).toMatchObject({ can: false, state: 'Can’t run in this browser: a phone or tablet' });
    // (still its own address: the Battlefront page says why in full)
    expect(phone.ways[0].to).toBe(waysDown('hoth').battlefront);
    expect(phone.ways[1]).toMatchObject({ can: true, state: 'Runs in any browser' });
  });
  it('the keys walk the row, round its ends', () => {
    const { ways } = landChoice('hoth');
    expect(stepWay(ways, 'battlefront', 1)).toBe('world');
    expect(stepWay(ways, 'world', 1)).toBe('battlefront');
    expect(stepWay(ways, 'battlefront', -1)).toBe('world');
    expect(stepWay(ways, 'nowhere', 1)).toBe('world');
  });
});
