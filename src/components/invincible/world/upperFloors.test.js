import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildWorld } from './map';
import { MODULE, floorsOf, frontsOf } from './groundFloors';
import { UPPER, facesOf, storeysOf } from './upperFloors';

const world = buildWorld();
const manifest = JSON.parse(readFileSync(new URL('../../../../public/kit/city/index.json', import.meta.url), 'utf8'));
const some = world.buildings.filter((b) => b.id % 7 === 0);

describe('the storeys above the street', () => {
  it('builds every storey from the kit’s own models', () => {
    for (const s of Object.values(UPPER)) for (const m of Object.values(s)) expect(manifest.models[m], m).toBeTruthy();
  });

  it('fills each face end to end and storey on storey, on the painted grid, up to the storeys asked', () => {
    const bad = [];
    for (const b of some) {
      const storeys = Math.max(1, Math.round(b.h / 3));
      const fh = b.h / storeys;
      const most = 4;
      const list = storeysOf(b, { most });
      const fronts = new Set(frontsOf(b).map((w) => w.yaw));
      for (const f of facesOf(b)) {
        const n = Math.max(1, Math.round(f.len / 4)) * 2;
        const on = list.filter((m) => m.yaw === f.yaw && !m.model.startsWith('Cornice'));
        const want = n * (Math.min(storeys, most) - (fronts.has(f.yaw) ? 1 : 0));
        if (on.length !== Math.max(0, want)) bad.push(`${b.id}: ${on.length} of ${want}`);
        for (const m of on) {
          if (Math.abs(m.sx * MODULE * n - f.len) > 1e-3) bad.push(`${b.id}: not end to end`);
          if (Math.abs(m.y / fh - Math.round(m.y / fh)) > 1e-6 || m.y + fh > b.h + 1e-6) bad.push(`${b.id}: off its storeys`);
        }
      }
      // (the cornice only when the top is reached, along every face)
      const cornices = list.filter((m) => m.model.startsWith('Cornice')).length;
      if ((cornices > 0) !== (storeys <= most)) bad.push(`${b.id}: cornice ${cornices}`);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it('leaves the street’s storey of a shopfront’s face to the ground floor, and meets it there', () => {
    const b = some.find((q) => frontsOf(q).length && q.h > 12);
    const ground = floorsOf(b);
    const up = storeysOf(b, { most: 2 });
    const fh = b.h / Math.round(b.h / 3);
    for (const w of frontsOf(b)) {
      expect(up.some((m) => m.yaw === w.yaw && m.y === 0)).toBe(false);
      expect(up.some((m) => m.yaw === w.yaw && Math.abs(m.y - fh) < 1e-9)).toBe(true);
      // (the same modules across, at the same places)
      const xs = (l) => l.filter((m) => m.yaw === w.yaw && !m.door && !m.model.startsWith('Entrance')).map((m) => Math.round((m.x + m.z) * 1000)).sort();
      expect(xs(up.filter((m) => Math.abs(m.y - fh) < 1e-9))).toEqual(xs(ground));
    }
  });

  it('models only the faces turned toward the camera when asked', () => {
    for (const b of some.slice(0, 100)) {
      const from = [b.x + b.w, b.z - b.d]; // (north-east of it: only its east and north faces)
      const yaws = new Set(storeysOf(b, { most: 3, from }).map((m) => m.yaw));
      expect([...yaws].every((y) => y === Math.PI / 2 || y === Math.PI)).toBe(true);
    }
  });

  it('is the same every time', () => {
    const again = buildWorld();
    for (const b of some.slice(0, 200)) expect(storeysOf(again.buildings[b.id], { most: 3 })).toEqual(storeysOf(b, { most: 3 }));
  });
});
