import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { blockKind, buildWorld } from './map';
import { isTenement, tileOf } from './streetPlan';
import { MODULE, SETS, STEP, floorsIn, floorsOf, frontsOf } from './groundFloors';

const world = buildWorld();
const manifest = JSON.parse(readFileSync(new URL('../../../../public/kit/city/index.json', import.meta.url), 'utf8'));
const all = world.buildings.map((b) => [b, floorsOf(b)]);
const E = 1e-6;

describe('the ground floors', () => {
  it('stands the kit’s first floors along the streets, none on a tenement, a warehouse or another block', () => {
    const fronted = all.filter(([, l]) => l.length);
    expect(fronted.length).toBeGreaterThan(1500);
    for (const [b, l] of all) if (isTenement(b) || b.h < 9) expect(l).toEqual([]);
    for (const [, l] of fronted) for (const m of l) expect(manifest.models[m.model], m.model).toBeTruthy();
    for (const s of Object.values(SETS)) for (const m of Object.values(s)) expect(manifest.models[m], m).toBeTruthy();
    expect(manifest.models[STEP]).toBeTruthy();
  });

  it('fills each street wall end to end on the painted bays’ grid, its storey the tower’s', () => {
    const bad = [];
    for (const [b, l] of all) {
      const sy = b.h / Math.max(1, Math.round(b.h / 3)) / 3;
      for (const w of frontsOf(b)) {
        const on = l.filter((m) => !m.door && m.model !== STEP && Math.abs(((m.yaw - w.yaw + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) < E);
        const bays = Math.max(1, Math.round(w.len / 4));
        if (on.length !== bays * 2) bad.push(`${b.id}: ${on.length} modules for ${bays} bays`);
        // (each module's width times their number is the wall's length, each its storey's height, on the wall's line)
        for (const m of on) {
          if (Math.abs(m.sx * MODULE * on.length - w.len) > 1e-3) bad.push(`${b.id}: not end to end`);
          if (Math.abs(m.sy - sy) > E) bad.push(`${b.id}: storey ${m.sy}`);
          const off = w.n[0] ? Math.abs(m.x - (b.x + w.n[0] * b.w / 2)) : Math.abs(m.z - (b.z + w.n[1] * b.d / 2));
          if (off > 0.05) bad.push(`${b.id}: ${off} off its wall`);
        }
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  it('gives each wall of three modules or more one door in its frame, with a step, not at an end', () => {
    for (const [b, l] of all.slice(0, 800)) {
      const doors = l.filter((m) => m.door);
      const walls = frontsOf(b).filter((w) => Math.round(w.len / 4) * 2 >= 3);
      expect(doors.length, b.id).toBe(walls.length);
      expect(l.filter((m) => m.model === STEP).length).toBe(doors.length);
    }
  });

  it('faces a street across its pavement, on a built block', () => {
    // (how far a point is from the nearest street's centre line)
    const off = (v) => Math.abs((((v - 40) % 80) + 120) % 80 - 40);
    for (const [b, l] of all) {
      if (!l.length) continue;
      expect(blockKind(Math.round(b.x / 80), Math.round(b.z / 80))).toBe('built');
      for (const m of l) {
        const front = [m.x + Math.sin(m.yaw) * 6, m.z + Math.cos(m.yaw) * 6];
        expect(Math.min(off(front[0]), off(front[1])), `${b.id}`).toBeLessThan(10);
      }
    }
  });

  it('is the same every time, and found by tile', () => {
    const again = buildWorld();
    for (const [b, l] of all.slice(0, 300)) expect(floorsOf(again.buildings[b.id])).toEqual(l);
    const [b, l] = all.find(([, x]) => x.length);
    expect(floorsIn(world, tileOf(b.x, b.z))).toEqual(expect.arrayContaining(l));
  });
});
