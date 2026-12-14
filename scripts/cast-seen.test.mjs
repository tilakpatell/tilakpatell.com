import { describe, expect, it } from 'vitest';
import { finals, seenRows, table, unloaded } from './cast-seen.mjs';

const fileOf = (c) => c.url ?? `/models/galaxy/crew/${c.name}.glb`;
const BODIES = {
  trooper: { url: '/models/galaxy/bf2017/crew/trooper.glb', source: 'game' },
  pilot: { url: '/models/galaxy/crew/pilot.glb', source: 'site' },
  knight: { name: 'knight', source: 'site', faces: [{ url: '/models/galaxy/crew/knight2.glb' }] },
};
const CAST = {
  trooper: { model: '/models/galaxy/troops/trooper.glb', game: 'trooper' },
  pilot: { model: '/models/galaxy/crew/pilot.glb' },
  ghost: { model: '/models/galaxy/crew/ghost.glb', game: 'nobody' },
  probe: { model: null, built: 'probe' },
};

describe('who a visitor sees', () => {
  const rows = seenRows({ CAST, BODIES, fileOf, extra: [] });

  it('is the game’s body where the cast names a row the table has, the site’s file its stand-in', () => {
    expect(rows.find((r) => r.where === 'deathstar' && r.kind === 'trooper')).toEqual({ where: 'deathstar', kind: 'trooper', shown: 'game', file: '/models/galaxy/bf2017/crew/trooper.glb', standIn: '/models/galaxy/troops/trooper.glb' });
  });
  it('is the site’s own where there is no row, or the row it names is not in the table', () => {
    expect(rows.find((r) => r.where === 'deathstar' && r.kind === 'pilot').shown).toBe('site');
    expect(rows.find((r) => r.kind === 'ghost').shown).toBe('site');
  });
  it('is built in code where the cast has no model', () => {
    expect(rows.find((r) => r.kind === 'probe')).toMatchObject({ shown: 'built', file: null });
  });
  it('lists a kind’s other faces', () => {
    expect(rows.filter((r) => r.where === 'galaxy' && r.kind.startsWith('knight')).map((r) => r.file)).toEqual(['/models/galaxy/crew/knight.glb', '/models/galaxy/crew/knight2.glb']);
  });
  it('keeps the final bodies that are not the game’s, a file once with everyone drawn as it', () => {
    const list = finals(rows);
    expect(list.some((r) => r.file?.includes('bf2017'))).toBe(false);
    expect(list.find((r) => r.file === '/models/galaxy/crew/pilot.glb').as).toEqual(['deathstar/pilot', 'galaxy/pilot']);
    expect(list.filter((r) => r.shown === 'built')).toHaveLength(1);
  });
  it('writes a row a file, and dashes for one not on disk', () => {
    const list = finals(rows);
    const md = table(list, new Map([['/models/galaxy/crew/pilot.glb', { tris: 6008, map: 512, normal: false, mr: false, bytes: 278728 }]]));
    expect(md).toContain('| `galaxy/crew/pilot.glb` | deathstar/pilot, galaxy/pilot | 6,008 | 512 | no | no | 272 |');
    expect(md).toContain('| (built in code) | deathstar/probe | — | — | — | — | — |');
  });
});

describe('a file nothing loads', () => {
  it('is one no table and no literal names, its cuts kept with a loaded file', () => {
    const files = ['/models/a/x.glb', '/models/a/x.lo.glb', '/models/a/y.glb', '/models/a/y.lod1.glb', '/models/a/clip-die.glb'];
    expect(unloaded(files, ['/models/a/x.glb'], [/clip-[^/]+\.glb$/])).toEqual(['/models/a/y.glb', '/models/a/y.lod1.glb']);
  });
});
