import { describe, expect, it } from 'vitest';
import { createRegistry, defineZone } from './registry';

const zone = (o = {}) =>
  defineZone({ id: 'a', name: 'A', centre: [0, 0], plaza: { shape: 'disc', radius: 100, level: 5, edge: 20 }, surface: { plaza: 'sand', path: 'gravel' }, ...o });

describe('a zone', () => {
  it('is refused without an id, a centre or a plaza', () => {
    expect(() => defineZone({ name: 'x', centre: [0, 0], plaza: { shape: 'disc', radius: 1, level: 0 } })).toThrow(/id/);
    expect(() => defineZone({ id: 'x', name: 'x', plaza: { shape: 'disc', radius: 1, level: 0 } })).toThrow(/centre/);
    expect(() => defineZone({ id: 'x', name: 'x', centre: [0, 0] })).toThrow(/plaza/);
    expect(() => zone({ plaza: { shape: 'star', radius: 1, level: 0 } })).toThrow(/shape/);
  });

  it('is frozen and filled in with what it left out', () => {
    const z = zone();
    expect(Object.isFrozen(z)).toBe(true);
    expect(z.paths).toEqual([]);
    expect(z.water).toEqual([]);
    expect(z.plaza.edge).toBe(20);
    expect(zone({ plaza: { shape: 'disc', radius: 10, level: 0 } }).plaza.edge).toBe(16);
  });
});

describe('the registry', () => {
  const a = zone();
  const b = zone({ id: 'b', name: 'B', centre: [600, 0], plaza: { shape: 'box', half: [80, 40], level: 2, edge: 10 }, surface: { plaza: 'mud' } });

  it('refuses two zones of one id, or plazas that overlap', () => {
    expect(() => createRegistry([a, a])).toThrow(/twice/);
    expect(() => createRegistry([a, zone({ id: 'c', centre: [150, 0] })])).toThrow(/overlap/);
    expect(() => createRegistry([a, b])).not.toThrow();
  });

  it('says which zone a point is in, by its plaza and its edge', () => {
    const r = createRegistry([a, b]);
    expect(r.zoneAt(0, 0)?.id).toBe('a');
    expect(r.zoneAt(110, 0)?.id).toBe('a');
    expect(r.zoneAt(300, 0)).toBeNull();
    expect(r.zoneAt(600 + 85, 0)?.id).toBe('b');
    expect(r.zoneAt(600, 60)).toBeNull();
    expect(r.get('b')).toBe(b);
    expect(r.zones).toEqual([a, b]);
  });

  it('says what the ground is made of, the wild where no zone says', () => {
    const r = createRegistry([a, b]);
    expect(r.surfaceAt(0, 0)).toBe('sand');
    expect(r.surfaceAt(600, 0)).toBe('mud');
    expect(r.surfaceAt(300, 300)).toBeNull();
  });

  it('hands the carving every mask, plazas first', () => {
    const p = { points: [[0, 0], [600, 0]], width: 6 };
    const w = { shape: 'disc', centre: [300, 200], radius: 30, depth: 2 };
    const m = createRegistry([zone({ paths: [p] }), b]).masksOf();
    expect(m.plazas.map((x) => x.id)).toEqual(['a', 'b']);
    expect(m.plazas[0].centre).toEqual([0, 0]);
    expect(m.paths).toEqual([p]);
    expect(m.water).toHaveLength(0);
    const r2 = createRegistry([a, zone({ id: 'w', centre: [900, 0], water: [w] })]);
    expect(r2.masksOf().water).toEqual([w]);
  });
});
