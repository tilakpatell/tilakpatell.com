import { describe, expect, it } from 'vitest';
import { STATION_KINDS } from './stations';
import { binGrid, binsAt, boardAt, frameOf, handsAt, handsTarget, meterAt, plateAt, targets, toolAt, toolRows } from './spots';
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

  it('sets each station’s tools out in two rows in the order of its steps: the pourers on a shelf at the back, the hand tools on a board in front', () => {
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
      // (to the cook's right, but at the tawa: there everything that goes in is on the left)
      const side = kind === 'tawa' ? -1 : 1;
      for (const group of [true, false]) {
        // (the tawa's oil tray in its own order, the ladle outermost)
        const own = kind === 'tawa' && !group ? ['oil', 'turner', 'spreader'] : null;
        const row = rows
          .filter((r) => pour(r.look) === group)
          .slice(0, 4)
          .sort((a, b) => (own ? own.indexOf(a.look) - own.indexOf(b.look) : 0));
        // (one line across, outward from the work in the order given)
        for (let i = 1; i < row.length; i++) {
          expect(row[i].at[0]).toBeCloseTo(row[0].at[0]);
          expect(side * row[i].at[1], `${kind} ${row[i].look}`).toBeGreaterThan(side * row[i - 1].at[1] + 0.14);
        }
      }
      const back = rows.find((r) => pour(r.look));
      const front = rows.find((r) => !pour(r.look));
      // (the pourers behind the hand tools)
      if (back && front) expect(back.at[0]).toBeLessThan(front.at[0]);
      // (clear of the work in the middle, on their side)
      for (const r of rows) {
        expect(Math.hypot(...r.at), `${kind} ${r.look}`).toBeGreaterThan(0.3);
        expect(side * r.at[1]).toBeGreaterThan(0.2);
      }
      const hand = kind === 'tawa' ? 'tray' : 'board';
      expect(mats.map((m) => m.kind).sort()).toEqual([...new Set([...(back ? ['shelf'] : []), ...(front ? [hand] : [])])].sort());
    }
    // (the tawa's: three batters behind, the spreader, the oil and the turner in front, in that order)
    const tawa = toolRows('tawa', ['batter:rice', 'batter:pesara', 'batter:rava', 'spreader', 'oil', 'turner']);
    expect(tawa.places).toHaveLength(6);
    // (the tawa, a grid: on the left, in the bins' three columns, the oil's tray in front, the batters, the
    // bins behind, clear of the tawa; your tray and the meter in one column on the right, in from the front)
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
    const [batters, hands] = [at.slice(0, 3), at.slice(3)];
    expect(Math.max(...batters.map((p) => p[0]))).toBeLessThan(Math.min(...hands.map((p) => p[0])));
    expect(Math.max(...cols) + 0.075).toBeLessThan(-0.3);
    const [hx, , hz] = handsAt('tawa');
    const tray = ul([hx, hz]);
    expect(tray[0]).toBeLessThan(0.3);
    expect(tray[1]).toBeCloseTo(meterAt('tawa').l);
    expect(meterAt('tawa').u).toBeLessThan(tray[0]);
    expect(meterAt('stove').l).toBeLessThan(0);
    // (a row past four goes on behind the shelf)
    const many = toolRows('fryer', ['raw:a', 'raw:b', 'raw:c', 'raw:d', 'raw:e']).mats;
    expect(many).toHaveLength(2);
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
