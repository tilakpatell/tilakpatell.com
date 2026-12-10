import { describe, expect, it } from 'vitest';
import { STATION_KINDS } from './stations';
import { binGrid, binsAt, boardAt, frameOf, handsAt, handsTarget, meterAt, plateAt, sideOf, targets, toolAt, toolRows } from './spots';
import { createStation } from './stations';
import { DISHES } from './menu';

const flat = (x, z) => Math.hypot(x, z);

describe('where things are on a station’s worktop', () => {
  it('sets the work in the middle, the bins in front to the cook’s left and the tools clear of both', () => {
    for (const kind of STATION_KINDS) {
      const f = frameOf(kind);
      expect(Math.hypot(...f.u)).toBeCloseTo(1);
      expect(f.u[0] * f.l[0] + f.u[1] * f.l[1]).toBeCloseTo(0);
      expect(targets(kind, 'work')[0]).toMatchObject({ x: 0, z: 0 });
      expect(binsAt(kind).l).toBeLessThan(0);
      for (let i = 0; i < 10; i++) {
        const [tx, tz] = toolAt(kind, i);
        const u = tx * f.u[0] + tz * f.u[1];
        const l = tx * f.l[0] + tz * f.l[1];
        // (clear of the work in the middle and of the bins to the left)
        expect(Math.hypot(u, l), `${kind} ${i}`).toBeGreaterThan(0.3);
        expect(l, `${kind} ${i}`).toBeGreaterThan(-0.2);
      }
    }
  });

  it('lays a few bins three across, and many smaller, never wider', () => {
    expect(binGrid(9)).toEqual({ cols: 3, rows: 3, scale: 0.95 });
    expect(binGrid(3)).toEqual({ cols: 3, rows: 1, scale: 0.95 });
    const many = binGrid(35);
    expect(many.rows).toBeLessThanOrEqual(6);
    expect(many.scale).toBeLessThan(0.6);
    for (const n of [3, 9, 20, 35, 48]) {
      const g = binGrid(n);
      expect(g.cols * g.scale).toBeLessThanOrEqual(3.2);
    }
  });

  it('keeps the tools apart, row by row', () => {
    const at = Array.from({ length: 12 }, (_, i) => toolAt('tawa', i));
    for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) expect(flat(at[i][0] - at[j][0], at[i][1] - at[j][1])).toBeGreaterThan(0.15);
  });

  it('lays each cooking station out as a grid: what goes in on the left in lined-up rows, the meter and your tray in one column on the right', () => {
    const open = Object.keys(DISHES);
    for (const kind of STATION_KINDS.filter((k) => k !== 'plating')) {
      const looks = createStation(kind, { open })
        .tools()
        .filter((t) => !t.bin && !t.look.startsWith('take:') && !t.look.startsWith('board') && t.look !== 'davara')
        .map((t) => t.look);
      const { places, mats } = toolRows(kind, looks);
      const f = frameOf(kind);
      const ul = ([x, z]) => [x * f.u[0] + z * f.u[1], x * f.l[0] + z * f.l[1]];
      const pour = (look) => look.startsWith('batter') || ['decoction', 'tea', 'milk'].includes(look);
      const rows = looks.map((look, i) => ({ look, at: ul(places[i]) }));
      // (all on the cook's left, clear of the work)
      expect(sideOf(kind)).toBe(-1);
      for (const r of rows) {
        expect(Math.hypot(...r.at), `${kind} ${r.look}`).toBeGreaterThan(0.3);
        expect(r.at[1], `${kind} ${r.look}`).toBeLessThan(-0.2);
      }
      // (each row one line across, its things a column apart, out from the work)
      const lines = Object.values(Object.groupBy(rows, (r) => r.at[0].toFixed(4)));
      for (const line of lines) {
        const ls = line.map((r) => r.at[1]).sort((a, b) => b - a);
        for (let i = 1; i < ls.length; i++) expect(ls[i - 1] - ls[i], `${kind}`).toBeGreaterThan(0.14);
      }
      // (the pourers behind the hand tools; each row's first thing in the same column; the coffee's all in one row)
      const one = kind === 'coffee';
      const back = rows.filter((r) => one || pour(r.look));
      const front = rows.filter((r) => !one && !pour(r.look));
      if (back.length && front.length) {
        expect(Math.max(...back.map((r) => r.at[0]))).toBeLessThan(Math.min(...front.map((r) => r.at[0])));
        const near = (rs) => Math.max(...rs.map((r) => r.at[1]));
        expect(near(back)).toBeCloseTo(near(front));
      }
      expect([...new Set(mats.map((m) => m.kind))].sort()).toEqual([...new Set([...(back.length ? ['shelf'] : []), ...(front.length ? ['tray'] : [])])].sort());
      // (the meter at the back of the right column, your tray in front of it, in from the front edge)
      const [hx, , hz] = handsAt(kind);
      const tray = ul([hx, hz]);
      expect(tray[1]).toBeGreaterThan(0.3);
      expect(tray[0]).toBeLessThan(0.3);
      expect(meterAt(kind).l).toBeCloseTo(tray[1]);
      expect(meterAt(kind).u).toBeLessThan(tray[0] - 0.12);
    }
    // (the tawa, its columns the bins': the oil's tray in front, the batters, the bins behind, clear of the tawa)
    const tawa = toolRows('tawa', ['batter:rice', 'batter:pesara', 'batter:rava', 'spreader', 'oil', 'turner']);
    const f = frameOf('tawa');
    const ul = ([x, z]) => [x * f.u[0] + z * f.u[1], x * f.l[0] + z * f.l[1]];
    const at = tawa.places.map(ul);
    const bins = binsAt('tawa');
    const s = Math.min(binGrid(9).scale, bins.scale);
    const cols = [-1, 0, 1].map((c) => bins.l + c * (0.15 + 0.014) * s);
    for (const [u, l] of at) {
      expect(cols.some((c) => Math.abs(c - l) < 1e-9), `column ${l}`).toBe(true);
      expect(u - 0.07).toBeGreaterThan(bins.u + 0.06 * s);
    }
    expect(Math.max(...cols) + 0.075).toBeLessThan(-0.3);
    // (the ladle outermost, its long handle out past the grid)
    expect(at[3][1]).toBeLessThan(Math.min(at[4][1], at[5][1]));
    // (the stove: its tools in a row behind its bins)
    const stove = toolRows('stove', ['ladle', 'lid', 'dough']).places.map(([x, z]) => x * frameOf('stove').u[0] + z * frameOf('stove').u[1]);
    expect(Math.max(...stove)).toBeLessThan(0);
    // (past a row's most, on in another behind it)
    const many = toolRows('fryer', ['raw:a', 'raw:b', 'raw:c', 'raw:d', 'raw:e']).mats;
    expect(many).toHaveLength(3); // (two, two and one: the fryer's a block two across)
  });
  it('puts the stove’s board toward the cook, and your tray in front to the right', () => {
    const b = boardAt();
    const { u, l } = frameOf('stove');
    expect(b.x * u[0] + b.z * u[1]).toBeGreaterThan(0);
    expect(targets('stove', 'board')[0]).toMatchObject({ x: b.x, z: b.z });
    for (const kind of STATION_KINDS) {
      const [x, , z] = handsAt(kind);
      const f = frameOf(kind);
      expect(x * f.l[0] + z * f.l[1]).toBeGreaterThan(0);
      expect(handsTarget(kind)).toMatchObject({ x, z });
    }
    expect(l).toHaveLength(2);
  });

  it('gives the idli tray its four moulds and the serving tray a target per plate laid', () => {
    expect(targets('steamer', 'mould')).toHaveLength(4);
    expect(targets('plating', 'plate', { plates: [] })).toEqual([]);
    const two = targets('plating', 'plate', { plates: [{ base: 'plate' }, { base: 'leaf' }] }, { top: () => 0.01 });
    expect(two).toHaveLength(2);
    expect(two[0]).toMatchObject({ x: plateAt(0)[0], z: plateAt(0)[2] });
    expect(targets('plating', 'tray', { plates: [] })).toHaveLength(1);
    expect(targets('tawa', 'tray')).toEqual([]);
  });
});
