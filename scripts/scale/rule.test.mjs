import { describe, expect, it } from 'vitest';
import { CLASSES, canonical, declarationOf, along, judge, ranked } from './rule.mjs';

describe('canonical', () => {
  it('reads a cut of a model as the model', () => {
    expect(canonical('public/models/galaxy/bwing.lo.glb')).toBe('models/galaxy/bwing.glb');
    expect(canonical('models/galaxy/deathstar2.hq.glb')).toBe('models/galaxy/deathstar2.glb');
    expect(canonical('models/galaxy/acclamator.pbr.glb')).toBe('models/galaxy/acclamator.glb');
    expect(canonical('models/galaxy/lod/x.lod2.glb')).toBe('models/galaxy/lod/x.glb');
    expect(canonical('models/galaxy/surface/a.ultra.glb')).toBe('models/galaxy/surface/a.glb');
    expect(canonical('models/galaxy/surface/a.far.glb')).toBe('models/galaxy/surface/a.glb');
  });
});

describe('declarationOf', () => {
  const table = [
    { match: 'models/galaxy/', is: 'prop' },
    { match: 'models/galaxy/troops/', is: 'person' },
    { match: 'models/galaxy/xwing.glb', is: 'hull', hull: 'xwing' },
  ];
  it('takes the most particular match', () => {
    expect(declarationOf(table, 'models/galaxy/troops/a.glb').is).toBe('person');
    expect(declarationOf(table, 'models/galaxy/xwing.lo.glb').is).toBe('hull');
    expect(declarationOf(table, 'models/galaxy/other.glb').is).toBe('prop');
  });
  it('has nothing for a file no row covers', () => {
    expect(declarationOf(table, 'models/c137/rm/a.glb')).toBeNull();
  });
  it('does not take a name for a folder it only starts', () => {
    expect(declarationOf([{ match: 'models/galaxy/xwing.glb', is: 'hull' }], 'models/galaxy/xwing65.glb')).toBeNull();
  });
});

describe('along', () => {
  it('measures height up y, length across the ground, or the biggest side', () => {
    expect(along('y', [1, 2, 3])).toBe(2);
    expect(along('long', [1, 9, 3])).toBe(3);
    expect(along('max', [1, 9, 3])).toBe(9);
    expect(along('x', [1, 9, 3])).toBe(1);
    expect(along('z', [1, 9, 3])).toBe(3);
  });
});

describe('judge', () => {
  const hulls = { xwing: { metres: 13.4 } };
  const person = (size, unit = 1) => judge({ is: 'person', unit }, { size }, { hulls });

  it('passes a person of 1.8 m', () => {
    expect(person([0.6, 1.8, 0.3]).status).toBe('ok');
  });
  it('fails a person fifty times too small, by how much', () => {
    const r = person([0.012, 0.036, 0.006]);
    expect(r.status).toBe('out');
    expect(r.metres).toBeCloseTo(0.036);
    expect(r.off).toBeCloseTo(0.036 / 1.5);
  });
  it('applies the scale the scene applies', () => {
    // a model in map units, drawn at a metre of 0.027
    expect(person([0.6 * 0.027, 1.8 * 0.027, 0.01], 1 / 0.027).status).toBe('ok');
  });
  it('catches a person lying down: not Y up', () => {
    const r = person([0.5, 0.3, 1.8]);
    expect(r.status).toBe('out');
    expect(r.why).toMatch(/Y up/);
  });
  it('holds a hull to its row, within a tenth', () => {
    expect(judge({ is: 'hull', hull: 'xwing' }, { size: [11, 3, 13.0] }, { hulls }).status).toBe('ok');
    expect(judge({ is: 'hull', hull: 'xwing' }, { size: [1, 0.3, 1] }, { hulls }).status).toBe('out');
    expect(judge({ is: 'hull', hull: 'nope' }, { size: [1, 1, 1] }, { hulls }).status).toBe('undeclared');
  });
  it('passes what the scene fits to its declared size, if that size is in its class', () => {
    expect(judge({ is: 'hull', hull: 'xwing', fit: true }, { size: [0.8, 0.2, 1] }, { hulls }).status).toBe('ok');
    expect(judge({ is: 'person', fit: 40 }, { size: [1, 1, 1] }, { hulls }).status).toBe('out');
    expect(judge({ is: 'person', fit: 1.83 }, { size: [1, 1, 1] }, { hulls }).status).toBe('ok');
  });
  it('counts apart what its scene sizes by a figure the gate does not read yet', () => {
    expect(judge({ is: 'person', fit: true }, { size: [1, 1, 1] }, { hulls }).status).toBe('fitted');
  });
  it('takes a range of its own over its class’s', () => {
    expect(judge({ is: 'prop', range: [10, 20] }, { size: [15, 1, 1] }, { hulls }).status).toBe('ok');
  });
  it('names a file with no declaration, and one it cannot read', () => {
    expect(judge(null, { size: [1, 1, 1] }, { hulls }).status).toBe('undeclared');
    expect(judge({ is: 'person' }, null, { hulls }).status).toBe('unreadable');
    expect(judge({ is: 'no-such-class' }, { size: [1, 1, 1] }, { hulls }).status).toBe('undeclared');
  });
  it('lets a row say it is not measured, and why', () => {
    expect(judge({ is: 'skip', why: 'an effect sized in code' }, { size: [1, 1, 1] }, { hulls }).status).toBe('skipped');
  });
  it('every class has a range low to high and an axis', () => {
    for (const [name, c] of Object.entries(CLASSES)) {
      if (name === 'hull') continue;
      expect(c.range[0], name).toBeLessThan(c.range[1]);
      expect(['y', 'long', 'max', 'x', 'z']).toContain(c.axis);
    }
  });
});

describe('ranked', () => {
  it('puts the worst first, out before undeclared before unreadable, and leaves out what passes', () => {
    const rows = [
      { file: 'a', status: 'ok', off: 1 },
      { file: 'b', status: 'out', off: 2 },
      { file: 'c', status: 'out', off: 1 / 50 },
      { file: 'd', status: 'undeclared' },
      { file: 'e', status: 'unreadable' },
    ];
    expect(ranked(rows).map((r) => r.file)).toEqual(['c', 'b', 'd', 'e']);
  });
});
