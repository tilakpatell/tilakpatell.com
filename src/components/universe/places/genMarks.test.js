import { describe, expect, it } from 'vitest';
import { fullSector, UNIVERSE } from '../../expanse/shared/gen';
import { liveMarks } from '../chart/marks';
import { GEN_MARKS, TAG_GLYPHS, generatedMarks } from './genMarks';
import { chartRow, markPriority } from '../chart/generated';
import { planetsAround } from './planetsAround';
import { PLACE } from '../words';

const sector = fullSector(UNIVERSE, 2, 0, 1);
const sys = sector.systems[0];
const ship = { x: sys.at[0] + 500, y: sys.at[1], z: sys.at[2] };

describe('the generated planets on the nav map', () => {
  const rows = planetsAround([sector], ship, 0, { surveyed: new Set([sys.planets[0].id]) });

  it('lists the planets round the ship, nearest first, in their looks’ colours', () => {
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(GEN_MARKS.most);
    expect(rows.some((r) => r.id === sys.planets[0].id)).toBe(true);
    for (const r of rows) expect(r.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(rows.find((r) => r.id === sys.planets[0].id).tags[0]).toBe('surveyed');
  });

  // (the nav map's button says it, and where()'s mark is the one kept when the scene's chart has it too)
  it('says each one’s type in the glossary’s words, as its card does', () => {
    const planets = new Map(sector.systems.flatMap((s) => s.planets).map((p) => [p.id, p]));
    for (const r of rows) expect(r.type, r.id).toBe(PLACE.planet[planets.get(r.id).type]);
    expect(generatedMarks(rows).map((m) => m.type)).toEqual(rows.map((r) => r.type));
  });

  it('makes them marks under every hand-made name, at the system and neighbourhood levels only', () => {
    const marks = generatedMarks(rows);
    for (const m of marks) {
      // (a generated place, as lane 6b's are: it gives way to the core on the chart, chart/NavChart.jsx)
      expect(m.generated).toBe(true);
      expect(m.priority).toBeLessThan(45);
      expect(m.levels).toEqual(['system', 'neighbourhood']);
      expect(m.pickable).toBe(true);
      for (const t of m.tags) expect(TAG_GLYPHS[t], t).toBeTruthy();
    }
  });

  // (lane 6b's scale, chart/generated.js's: a system's star stands for its planets from further out)
  it('ranks every one under a generated system, the richer the higher', () => {
    const system = markPriority(chartRow({ id: sys.id, place: 'system', kind: 'star', name: sys.name, type: 'Star system', at: sys.at, color: '#ffd27a', reach: 80, cube: [2, 0, 1] }));
    const all = ['anomaly', 'rare', 'exotic', 'ruins', 'secret', 'station'];
    const [plain, rich] = generatedMarks([{ id: 'E:2,0,1:0:0', name: 'A', at: [0, 0, 0], color: '#88aa66', tags: [] }, { id: 'E:2,0,1:0:1', name: 'B', at: [0, 0, 0], color: '#88aa66', tags: all }]);
    expect(rich.priority).toBeGreaterThan(plain.priority);
    expect(rich.priority).toBeLessThan(system);
    // (each notable trait more ranks higher, the top short of the cap's merging two counts: 5 and 6 too)
    const each = generatedMarks(all.map((_, n) => ({ id: `E:2,0,1:0:${n}`, name: 'A', at: [0, 0, 0], color: '#88aa66', tags: ['surveyed', 'hazard', ...all.slice(0, n)] })).concat([{ id: 'E:2,0,1:0:6', name: 'B', at: [0, 0, 0], color: '#88aa66', tags: all }]));
    for (let n = 1; n < each.length; n++) expect(each[n].priority, `${n} notable`).toBeGreaterThan(each[n - 1].priority);
    expect(each.at(-1).priority).toBe(GEN_MARKS.top);
  });
  it('come through liveMarks from where()’s `generated`, and none without it', () => {
    expect(liveMarks({ ship, generated: rows }).filter((m) => m.kind === 'world')).toHaveLength(rows.length);
    expect(liveMarks({ ship }).filter((m) => m.kind === 'world')).toHaveLength(0);
  });

  it('lists none far from every system, and none without a ship', () => {
    expect(planetsAround([sector], { x: 9e9, y: 0, z: 9e9 }, 0)).toEqual([]);
    expect(planetsAround([sector], null, 0)).toEqual([]);
  });
});
