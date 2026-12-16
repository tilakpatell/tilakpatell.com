import { describe, expect, it } from 'vitest';
import { lookup } from '../../astra/expedition.js';
import { terrainHeight } from '../../astra/terrain.js';
import { LANDS, addressOf, climateOf, heightOf, landsOn, worldOf } from './world';
import { astraOfOld } from './oldIds';

const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};

describe('a generated world, read from Astra', () => {
  it('takes Astra’s addresses as they are and an old generated id as the system it maps to', () => {
    expect(addressOf('u1:mw:42:1')).toBe('u1:mw:42:1');
    expect(addressOf('E:1,0:6:0')).toBe(astraOfOld('E:1,0:6:0'));
    // (the site's own spelling of an old id is lower case: the same place)
    expect(addressOf('e:1,0:6:0')).toBe(astraOfOld('E:1,0:6:0'));
    expect(addressOf('e:-3,2,1:17:2:1')).toBe(astraOfOld('E:-3,2,1:17:2:1'));
    for (const no of ['hoth', 'e:1,0:w3', 'E:1,0:1024', 'u1:mw:', 'nonsense', null, 42]) expect(addressOf(no), String(no)).toBeNull();
  });

  it('opens Astra’s own planet or moon, and nothing that is not one', () => {
    const p = worldOf('u1:mw:42:1');
    expect(p).toBe(lookup('u1:mw:42:1'));
    expect(p.star).toBeTruthy();
    expect(worldOf('u1:mw:42:4:0').primary.id).toBe('u1:mw:42:4');
    // a system, a star, an index past the system's own: no world
    for (const no of ['u1:mw:42', 'u1:mw:42:99', 'u1:mw:42:1:9', 'hoth']) expect(worldOf(no), no).toBeNull();
  });

  it('opens an Astra world for every old address a save or a link can hold', () => {
    // (the sectors links.test.js names, and the old far ones; every system index a sector held up to 40)
    let opened = 0;
    for (const s of ['0,0', '1,0', '-1,0', '0,1', '0,-1', '2,1', '1,0,1', '-3,2', '5,-3', '40,-3'])
      for (let i = 0; i < 40; i += 3) {
        const system = lookup(addressOf(`e:${s}:${i}`));
        expect(system?.planets, `${s}:${i}`).toBeTruthy();
        const n = system.planets.length;
        for (let k = 0; k < n; k++) {
          const w = worldOf(`e:${s}:${i}:${k}`);
          expect(w?.id, `${s}:${i}:${k}`).toBe(`${addressOf(`e:${s}:${i}`)}:${k}`);
          opened++;
        }
        // (an old index past what Astra holds wraps round its planets: every old place is a world)
        const past = worldOf(`e:${s}:${i}:${n}`);
        if (n < 7) expect(past.id).toBe(`${system.id}:0`);
        else expect(past).toBeNull();
      }
    expect(opened).toBeGreaterThan(300);
  });

  it('stands on Astra’s own height, in metres, to the bit', () => {
    const w = [...Array(30).keys()].map((k) => worldOf(`u1:mw:${1000 + k}:0`)).find(landsOn);
    expect(w).toBeTruthy();
    for (const d of [[0, 1, 0], [0.3, -0.2, 0.9], [-0.7, 0.1, 0.7]].map(unit)) {
      const [x, y, z] = d;
      expect(heightOf(w, d)).toBe(terrainHeight({ x, y, z }, w.k, w.seed, w.r, !!w.map, w.eq || w.temp || 0) * w.r * 1000);
    }
    expect(LANDS).toEqual([0, 1, 2, 6]);
    expect(landsOn({ k: 3 })).toBe(false);
    expect(landsOn(null)).toBe(false);
  });

  it('gives Astra’s climate on the world at its real size: a temperature, a wind in m/s, a biome', () => {
    let windy = 0;
    for (let n = 2000; n < 2060; n++) {
      const w = worldOf(`u1:mw:${n}:0`);
      if (!landsOn(w) || !w.air) continue;
      const c = climateOf(w, unit([0.2, 0.4, 0.9]), { dayNumber: 9600 });
      expect(Number.isFinite(c.temp)).toBe(true);
      expect(c.wind).toBeGreaterThanOrEqual(0);
      expect(c.wind).toBeLessThan(120);
      expect(typeof c.biome).toBe('string');
      windy++;
    }
    expect(windy).toBeGreaterThan(3);
  });
});

it('keeps distant sectors distinct past the legacy numbering range and rejects unsafe coordinates', () => {
  const ids = ['E:256,0:0', 'E:256,0,16:0', 'E:4294967552,0:0'];
  const addresses = ids.map(addressOf);
  expect(new Set(addresses).size).toBe(ids.length);
  for (const a of addresses) expect(Number(a.split(':')[2])).toBeGreaterThan(2 ** 33);
  expect(addressOf('E:9007199254740992,0:0')).toBeNull();
});
