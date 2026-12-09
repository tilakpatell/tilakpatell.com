import { describe, expect, it } from 'vitest';
import { pushOut } from '../../../middleearth/towns/walker';
import { AREAS, FURNITURE, HOTSPOTS, LINKS, MORTY, PEOPLE, inArea, solidIn, wallsIn } from '../rules';
import { SAUCE } from './sauce';
import { DINERS, DINER_H, SAUCE_SHELF, SZECHUAN_AREA, SZECHUAN_SAY, TABLES } from './szechuan';

const link = (id) => LINKS.find((l) => l.id === id);
const spot = (id) => HOTSPOTS.find((h) => h.id === id);

// is a Morty-sized circle at (x, z) in the room, clear of everything in it?
const free = (x, z) => {
  if (!inArea('szechuan', x, z, -MORTY.radius)) return false;
  const [px, pz] = pushOut(x, z, MORTY.radius, solidIn('szechuan'), wallsIn('szechuan'));
  return Math.hypot(px - x, pz - z) < 1e-6;
};
// can Morty walk from a to within r of b, over quarter-metre squares?
function canWalk(a, b, r) {
  const S = 0.25;
  const seen = new Set(['0,0']);
  const queue = [[0, 0]];
  while (queue.length) {
    const [i, j] = queue.shift();
    const x = a.x + i * S;
    const z = a.z + j * S;
    if (Math.hypot(x - b.x, z - b.z) < r) return true;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${i + di},${j + dj}`;
      if (seen.has(k)) continue;
      seen.add(k);
      if (free(a.x + (i + di) * S, a.z + (j + dj) * S)) queue.push([i + di, j + dj]);
    }
  }
  return false;
}

describe('Szechuan Palace, inside', () => {
  it('stands in the rooms’ column, clear of every other area, with all its furniture inside it', () => {
    expect(AREAS.szechuan).toBe(SZECHUAN_AREA);
    for (const [id, a] of Object.entries(AREAS)) {
      if (id === 'szechuan') continue;
      const apart = a.x1 <= SZECHUAN_AREA.x0 || a.x0 >= SZECHUAN_AREA.x1 || a.z1 <= SZECHUAN_AREA.z0 || a.z0 >= SZECHUAN_AREA.z1;
      expect(apart, id).toBe(true);
    }
    // (its pieces stand square: turned 0 or half round, so their footprint is w across and d deep)
    for (const f of FURNITURE.filter((o) => o.area === 'szechuan')) {
      expect(Math.abs(Math.sin(f.turn)), f.id).toBeLessThan(1e-9);
      const a = SZECHUAN_AREA;
      expect(f.x - f.w / 2 >= a.x0 && f.x + f.w / 2 <= a.x1 && f.z - f.d / 2 >= a.z0 && f.z + f.d / 2 <= a.z1, f.id).toBe(true);
    }
  });

  it('is walked into from the shop row and out beside its door', () => {
    const door = link('szechuan-door');
    expect(door).toMatchObject({ area: 'street', to: 'szechuan', kind: 'door' });
    expect(link('szechuan-exit')).toMatchObject({ area: 'szechuan', to: 'street' });
    expect(free(door.arrive.x, door.arrive.z)).toBe(true);
    expect(canWalk(door.arrive, link('szechuan-exit'), link('szechuan-exit').r)).toBe(true);
  });

  it('lets him reach the guard, the sauce case and every table near enough to serve it', () => {
    const at = link('szechuan-door').arrive;
    expect(canWalk(at, spot('sz-guard'), 1.3)).toBe(true);
    expect(canWalk(at, SAUCE_SHELF, SAUCE.shelf)).toBe(true);
    for (const t of TABLES) expect(canWalk(at, t, SAUCE.reach), t.id).toBe(true);
  });

  it('sits a diner at every table, on its north chair, facing it, each of a height the cast has', () => {
    const diners = PEOPLE.filter((p) => p.area === 'szechuan' && p.sits);
    expect(diners.map((p) => p.table)).toEqual(TABLES.map((t) => t.id));
    for (const p of diners) {
      const t = TABLES.find((o) => o.id === p.table);
      expect(p.z, p.id).toBeLessThan(t.z);
      expect(p.x).toBe(t.x);
      expect(FURNITURE.find((f) => f.id === `${t.id}n`)).toMatchObject({ x: p.x, z: p.z });
      expect(DINER_H[p.who], p.who).toBeGreaterThan(1);
    }
    expect(new Set(diners.map((p) => p.who))).toEqual(new Set(DINERS));
  });

  it('gives the guard and each diner a line, and a spot to be talked to by', () => {
    for (const p of PEOPLE.filter((o) => o.area === 'szechuan')) {
      expect(SZECHUAN_SAY[p.id]?.text, p.id).toBeTruthy();
      expect(spot(p.id), p.id).toBeTruthy();
    }
  });
});
