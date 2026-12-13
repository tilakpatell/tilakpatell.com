import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { main } from './bf2017-desk.mjs';
import { byBase, cutFor, isNormal, SHIPS, slugOf, spec, toktxArgs } from './bf2017-ships.mjs';

describe('the ships job', () => {
  it("finds a map's slug from the exporter's name for it", () => {
    expect(slugOf('ktx2:web/textures/gameplay/vehicles/air/millenniumfalcon/t_millenniumfalcon_01_cs.ktx2')).toBe('t_millenniumfalcon_01_cs');
    expect(slugOf('t_millenniumfalcondetails_01_cs.ktx2')).toBe('t_millenniumfalcondetails_01_cs');
    expect(slugOf('')).toBe('');
    expect(isNormal('t_millenniumfalcon_01_n__normal')).toBe(true);
    expect(isNormal('t_millenniumfalcon_01_cs')).toBe(false);
  });

  it('cuts only where the master is bigger than the copy, never past 2,048', () => {
    const image = { name: 'ktx2:web/t/t_x_cs.ktx2', width: 1024, height: 1024 };
    expect(cutFor(image, { file: 't/t_x_cs.png', width: 4096, height: 4096 })).toEqual({ slug: 't_x_cs', file: 't/t_x_cs.png', width: 2048, height: 2048, normal: false });
    expect(cutFor(image, { file: 't/t_x_cs.png', width: 2048, height: 1024 })).toMatchObject({ width: 2048, height: 1024 });
    expect(cutFor(image, { file: 't/t_x_cs.png', width: 1024, height: 1024 }).keep).toMatch(/already/);
    expect(cutFor(image, null).keep).toBe('no master in the index');
    expect(cutFor({ name: '', width: 1, height: 1 }, null).keep).toMatch(/no name/);
  });

  it('takes the first row of a base name from the index', () => {
    const m = byBase([{ file: 'a/t_x_cs.png', width: 1 }, { file: 'b/t_x_cs.png', width: 2 }]);
    expect(m.get('t_x_cs').file).toBe('a/t_x_cs.png');
  });

  it('encodes a normal linear and a colour map sRGB', () => {
    const c = toktxArgs('in.png', 'out.ktx2', { width: 2048, height: 2048, normal: false });
    const n = toktxArgs('in.png', 'out.ktx2', { width: 2048, height: 2048, normal: true });
    expect(c[c.indexOf('--assign_oetf') + 1]).toBe('srgb');
    expect(n[n.indexOf('--assign_oetf') + 1]).toBe('linear');
    expect(c.slice(-3)).toEqual(['2048x2048', 'out.ktx2', 'in.png']);
  });

  it("plans the Falcon from the repository's GLB, and dry-runs anywhere", async () => {
    expect(SHIPS.map((s) => s.ship)).toEqual(['falcon']);
    const out = mkdtempSync(join(tmpdir(), 'w-ships-'));
    const r = await main(spec, ['--dry', '--out', out], { BF2_EXPORT: join(out, 'none') });
    expect(r.items).toHaveLength(1);
    expect(r.items[0].bytes).toBeGreaterThan(0);
    expect(r.checks.find((c) => c.name === 'the export').ok).toBe(false);
  });
});
