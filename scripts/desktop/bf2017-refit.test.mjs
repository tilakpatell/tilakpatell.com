import { readFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { main } from './bf2017-desk.mjs';
import { ITEMS, maskMaps, matches, maxFile, spec, stepsFor } from './bf2017-refit.mjs';

const ROOT = join(import.meta.dirname, '..', '..');
const shortOf = () => [...readFileSync(join(ROOT, 'scripts/ship-audit.test.mjs'), 'utf8').matchAll(/^ {2}'(\/models\/[^']+)':/gm)].map((m) => m[1]);

describe('the refit job', () => {
  it('answers for every ship still short of its maps, and the two that lost a layer', () => {
    const urls = ITEMS.map((i) => i.url);
    for (const url of shortOf()) expect(urls, `${url} is short and the job has no route for it`).toContain(url);
    expect(ITEMS.filter((i) => i.route === 'layers').map((i) => i.name)).toEqual(['venator', 'moncal']);
  });

  it('makes a capital again from the bucket, then its lower cuts, checks it and publishes it', () => {
    expect(stepsFor(ITEMS.find((i) => i.name === 'venator'))).toEqual([
      ['scripts/bf2017-fleet.mjs', 'venator', '--max'],
      ['scripts/bf2017-fleet.mjs', 'venator'],
      ['scripts/galaxy-lod.mjs', 'venator'],
      ['scripts/model-faults.mjs', 'public/models/galaxy/venator.max.glb'],
      ['scripts/assets-publish.mjs', '--only', 'models/galaxy/venator*'],
    ]);
    expect(stepsFor(ITEMS.find((i) => i.name === 'lucrehulk')).map((s) => s[0])).toEqual(['scripts/bf2017-fleet.mjs', 'scripts/model-faults.mjs', 'scripts/assets-publish.mjs']);
    expect(stepsFor({ name: 'bwing', route: 'lookup' })).toEqual([]);
    expect(maxFile('moncal')).toBe('public/models/galaxy/moncal.max.glb');
  });

  it('every max route has its fleet row with a max cut', async () => {
    const { FLEET } = await import('../bf2017-fleet.mjs');
    for (const item of ITEMS.filter((i) => i.route !== 'lookup')) expect(FLEET.find((r) => r[0] === item.name)?.[3].max, item.name).toBe(true);
  });

  it('finds a game model by its name, leaving out its collision and wreck copies', () => {
    const names = ['gameplay/vehicles/air/bwing/bwing_01_mesh', 'gameplay/vehicles/air/bwing/bwing_01_collision_mesh', 'gameplay/vehicles/air/bwing/destruction/bwing_wing_mesh', 'characters/x/y_mesh'];
    expect(matches(names, /b_?wing/)).toEqual(['gameplay/vehicles/air/bwing/bwing_01_mesh']);
    expect(matches(names, /gozanti/)).toEqual([]);
  });

  it("lists the maps a model's parts name that may hold a mask", () => {
    const entries = [{ textures: ['t/venator_hull_01_combine_rgba', 't/venator_hull_01_n'] }, { textures: ['t/venator_paneltile_01_breakup_02_rgba', 't/venator_decal_red_mask'] }];
    expect(maskMaps(entries)).toEqual(['t/venator_decal_red_mask', 't/venator_hull_01_combine_rgba', 't/venator_paneltile_01_breakup_02_rgba']);
  });

  it('dry-runs from the repository alone and asks for the bucket keys', async () => {
    const out = mkdtempSync(join(tmpdir(), 'refit-'));
    const r = await main(spec, ['--dry', '--out', out], {});
    expect(r.items.length).toBe(ITEMS.length);
    expect(r.checks).toEqual([expect.objectContaining({ ok: false })]);
    const only = await main(spec, ['--dry', '--only', 'venator', '--out', out], {});
    expect(only.items.map((i) => i.name)).toEqual(['venator']);
  });
});
