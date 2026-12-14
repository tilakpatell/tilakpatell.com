import { describe, expect, it, vi } from 'vitest';
import { THING_KINDS, UNIVERSE, fullSector, moonAt, orbitAt, rowAt, tailOf, thingRow, traitsOf, wormholeExit } from '../../expanse/shared/gen';
import { HOLD, THINGS } from '../words';
import { createThingPlay } from './index';
import { struckAt } from '../cargo/rigs';
import { createWork } from '../cargo/work';
import { EMPTY_FOR, createMarket } from '../market/store';
import { LONE_CAP } from './rules';
import { MINED_OUT } from '../market/yields';

const s = fullSector(UNIVERSE, 1, 0, 0, { lattice: false });
const ship = (at) => ({ ship: { x: at[0], y: at[1], z: at[2], heading: 0, speed: 0 }, shield: 100, clock: 50, hitAt: 0, static: 0 });
const play = (opts = {}) => {
  const pay = vi.fn();
  const say = vi.fn();
  return { pay, say, p: createThingPlay({ sectors: () => [s], pay, say, universe: UNIVERSE, ...opts }) };
};

const createThingPlayWith = (opts) => ({ p: createThingPlay({ pay: vi.fn(), say: vi.fn(), universe: UNIVERSE, ...opts }) });

describe('things in space played', () => {
  it('drains the shields in an ion storm without a hit, and holds the regen', () => {
    const storm = s.extras.storm[0];
    const { p } = play();
    const st = ship(rowAt(storm, 1000));
    p.update(st, 1, 1000);
    expect(st.shield).toBe(96);
    expect(st.hitAt).toBe(50);
  });
  it('throws you through a wormhole by hand, never mid-trip', () => {
    const w = s.extras.wormhole[0];
    const exit = wormholeExit(w, UNIVERSE);
    const a = play({ travelling: () => true });
    const st = ship(w.at);
    a.p.update(st, 0.1, 0);
    expect(st.ship.x).toBe(w.at[0]);
    const b = play();
    b.p.update(st, 0.1, 0);
    expect([st.ship.x, st.ship.y, st.ship.z]).toEqual(exit.at);
  });
  it('pays once for two seconds in a comet’s tail', () => {
    const c = s.extras.comet[0];
    const t = 5000;
    const head = rowAt(c, t);
    const { dir, length } = tailOf(c, t);
    const at = head.map((v, k) => v + dir[k] * length * c.size * 0.5);
    const { p, pay } = play();
    const st = ship(at);
    for (let i = 0; i < 30; i++) p.update(st, 0.1, t);
    expect(pay).toHaveBeenCalledTimes(1);
    expect(pay).toHaveBeenCalledWith('found', 1);
  });
  it('says the key near a thing, and E salvages it once', () => {
    const d = s.extras.debris[0];
    const { p, pay, say } = play();
    const st = ship(d.at);
    p.update(st, 0.3, 0);
    expect(p.near()).toMatchObject({ id: d.id, verb: 'salvage' });
    expect(say.mock.calls[0][0]).toMatch(/^E: Salvage/);
    expect(p.press(st)).toBe(true);
    expect(pay).toHaveBeenCalledWith('found', 2);
    p.press(st);
    expect(pay).toHaveBeenCalledTimes(1);
  });
});

describe('a beacon followed', () => {
  // a beacon of E:1,0's lattice, and a ship at it
  const full = fullSector(UNIVERSE, 1, 0, 0);
  const kind = THING_KINDS.findIndex((k) => k.kind === 'beacon');
  const i = [...Array(full.things.count).keys()].find((k) => full.things.kind[k] === kind);
  const row = thingRow(full, i);
  const at = (o = {}) => {
    const pay = vi.fn();
    const say = vi.fn();
    const p = createThingPlay({ sectors: () => [full], pay, say, universe: UNIVERSE, ...o });
    const st = ship(row.at);
    p.update(st, 0.3, 0);
    expect(p.near()).toMatchObject({ id: row.id, kind: 'beacon', verb: 'follow' });
    say.mockClear();
    return { p, st, say, pay };
  };

  it('hands the beacon and its lead to what it leads to, once a visit, and says nothing of its own', () => {
    const follow = vi.fn(() => true);
    const { p, st, say } = at({ follow });
    expect(p.press(st)).toBe(true);
    expect(follow).toHaveBeenCalledTimes(1);
    expect(follow).toHaveBeenCalledWith(row, traitsOf(row).leads);
    expect(say).not.toHaveBeenCalled();
    p.press(st);
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it('says its own line as ever when nothing follows it', () => {
    const line = THINGS.did({ verb: 'follow', leads: traitsOf(row).leads });
    const a = at({ follow: vi.fn(() => false) });
    expect(a.p.press(a.st)).toBe(true);
    expect(a.say).toHaveBeenCalledWith(line);
    const b = at();
    expect(b.p.press(b.st)).toBe(true);
    expect(b.say).toHaveBeenCalledWith(line);
  });
});

describe('a wormhole’s mark', () => {
  it('hands the wormhole it threw you through to `thrown`, once, and none mid-trip', () => {
    const w = s.extras.wormhole[0];
    const thrown = vi.fn();
    const a = play({ thrown, travelling: () => true });
    const st = ship(w.at);
    a.p.update(st, 0.1, 0);
    expect(thrown).not.toHaveBeenCalled();
    const b = play({ thrown });
    b.p.update(st, 0.1, 0);
    expect([st.ship.x, st.ship.y, st.ship.z]).toEqual(wormholeExit(w, UNIVERSE).at);
    expect(thrown).toHaveBeenCalledTimes(1);
    expect(thrown).toHaveBeenCalledWith(w);
    expect(w).toMatchObject({ id: 'E:1,0:w8', name: expect.any(String), at: expect.any(Array), sector: [1, 0, 0] });
  });
});

describe('a trapped derelict', () => {
  // a derelict of E:1,0's lattice that's trapped, one that isn't, and a ship at it
  const full = fullSector(UNIVERSE, 1, 0, 0);
  const kind = THING_KINDS.findIndex((k) => k.kind === 'derelict');
  const derelicts = [...Array(full.things.count).keys()].filter((k) => full.things.kind[k] === kind).map((k) => thingRow(full, k));
  const trapped = derelicts.find((r) => traitsOf(r).trap);
  const quiet = derelicts.find((r) => !traitsOf(r).trap);
  const at = (row, o = {}) => {
    const pay = vi.fn();
    const say = vi.fn();
    const trap = vi.fn();
    const p = createThingPlay({ sectors: () => [full], pay, say, universe: UNIVERSE, trap, ...o });
    const st = ship(row.at);
    p.update(st, 0.3, 0);
    expect(p.near()).toMatchObject({ id: row.id, kind: 'derelict', verb: 'salvage' });
    say.mockClear();
    return { p, st, say, pay, trap };
  };

  it('wakes once salvaged, with no hold or with a hold that takes it, and not again', () => {
    expect(trapped).toBeDefined();
    const a = at(trapped);
    expect(a.p.press(a.st)).toBe(true);
    expect(a.trap).toHaveBeenCalledTimes(1);
    expect(a.trap).toHaveBeenCalledWith(trapped);
    expect(a.say).toHaveBeenCalledWith(THINGS.did({ verb: 'salvage', pay: 2, trap: true, name: trapped.name }));
    a.p.press(a.st);
    expect(a.trap).toHaveBeenCalledTimes(1);
    const stow = vi.fn(() => HOLD.stowed('2 scrap'));
    const b = at(trapped, { stow });
    expect(b.p.press(b.st)).toBe(true);
    expect(b.say).toHaveBeenCalledWith(HOLD.stowed('2 scrap'));
    expect(b.trap).toHaveBeenCalledTimes(1);
    expect(b.trap).toHaveBeenCalledWith(trapped);
  });

  it('never wakes one the hold says is stripped already, nor one that isn’t trapped', () => {
    const stripped = at(trapped, { stow: vi.fn(() => HOLD.stripped(trapped.name)) });
    expect(stripped.p.press(stripped.st)).toBe(true);
    expect(stripped.say).toHaveBeenCalledWith(HOLD.stripped(trapped.name));
    expect(stripped.trap).not.toHaveBeenCalled();
    expect(quiet).toBeDefined();
    const q = at(quiet);
    expect(q.p.press(q.st)).toBe(true);
    expect(q.trap).not.toHaveBeenCalled();
  });
});

describe('mining at a rock', () => {
  const field = () => (s.extras.field ?? s.extras.icefield ?? [])[0];
  it('mines a field only near one of its rocks, and breaks the ore loose at that rock’s face', async () => {
    const f = field();
    expect(f).toBeTruthy();
    const { fieldRocksAt } = await import('../cargo/rocks');
    const rock = fieldRocksAt(f)[0];
    const stow = vi.fn(() => 'stowed');
    const { p } = play({ stow });
    // (at the field's middle, a clear park, no rock in reach: nothing to mine)
    const far = ship([f.at[0], f.at[1] + f.size, f.at[2]]);
    p.update(far, 0.3, 0);
    expect(p.near()?.verb === 'mine' && p.near()?.id === f.id).toBe(false);
    const st = ship([rock.at[0] + rock.r + 5, rock.at[1], rock.at[2]]);
    p.update(st, 0.3, 0);
    expect(p.near()).toMatchObject({ id: f.id, verb: 'mine' });
    expect(p.press(st)).toBe(true);
    const o = stow.mock.calls[0][0];
    expect(o).toMatchObject({ kind: f.kind, id: f.id, worked: true });
    // (its face: on the near rock's skin, the way out toward the ship)
    expect(Math.hypot(o.at[0] - st.ship.x, o.at[1] - st.ship.y, o.at[2] - st.ship.z)).toBeLessThan(10);
    expect(o.toward[0]).toBeGreaterThan(0.5);
  });
  it('mines a field rock from its 0.9 ball, not the drawn lumps a shot meets: in ROCKS.reach of it, and no further', async () => {
    // (a bolt meets a field rock where it's drawn, cargo/rockShape.js; E's reach is the ball it always was, 0.9 of it)
    const f = field();
    const { ROCKS, fieldRocksAt } = await import('../cargo/rocks');
    const rocks = fieldRocksAt(f);
    for (const r of rocks) expect(r.r).toBeCloseTo(r.drawn * 0.9, 9);
    // (the rock whose +x side is clear of every other rock's reach, so the one in reach is this one)
    const rock = rocks.find((r) => rocks.every((o) => o === r || Math.hypot(o.at[0] - (r.at[0] + r.r + ROCKS.reach), o.at[1] - r.at[1], o.at[2] - r.at[2]) - o.r > ROCKS.reach + 1));
    expect(rock).toBeTruthy();
    const { p } = play({ stow: vi.fn(() => 'stowed') });
    const at = (gap) => ship([rock.at[0] + rock.r + gap, rock.at[1], rock.at[2]]);
    p.update(at(ROCKS.reach - 0.05), 0.3, 0);
    expect(p.near()).toMatchObject({ id: f.id, verb: 'mine' });
    p.update(at(ROCKS.reach + 0.05), 0.3, 0);
    expect(p.near()?.verb === 'mine' && p.near()?.id === f.id).toBe(false);
  });
  it('breaks a mined-out moon’s workings loose at the rig nearest the ship, carrying the moon’s spin', () => {
    const t = 1234;
    const stow = vi.fn(() => 'salvage');
    const { p } = play({ stow });
    // (the first mined moon whose band can be stood in clear of its planet's: out on its far side from the planet)
    let found = null;
    for (const sys of s.systems)
      for (const pl of sys.planets ?? [])
        for (const m of pl.moonList ?? []) {
          if (found || !m.mined) continue;
          const mc = moonAt(m, pl, t);
          const pc = pl.centre ? orbitAt(pl, t) : pl.at;
          const out = [mc[0] - pc[0], mc[1] - pc[1], mc[2] - pc[2]];
          const l = Math.hypot(...out);
          const st = ship(mc.map((v, k) => v + (out[k] / l) * m.radius * 1.7));
          p.update(st, 0.1, t);
          if (p.near()?.kind === 'workings') found = { m, pl, st };
        }
    expect(found).toBeTruthy();
    const { m, pl, st } = found;
    expect(p.near()).toMatchObject({ kind: 'workings', verb: 'salvage' });
    // (pressed three seconds on, before the next look: the moon has gone on round its planet, and the rig with it)
    const later = t + 3;
    p.update(st, 0.01, later);
    expect(p.press(st)).toBe(true);
    const o = stow.mock.calls[0][0];
    const mc = moonAt(m, pl, later);
    const want = struckAt(m, mc, st.ship, later);
    expect(o).toMatchObject({ kind: 'workings', at: want.at, toward: want.out, carry: want.carry, size: want.r });
    // (on the moon's works, near its skin: not ten units off the ship)
    expect(Math.hypot(o.at[0] - mc[0], o.at[1] - mc[1], o.at[2] - mc[2])).toBeLessThan(m.radius * 1.5);
    expect(Math.hypot(...o.carry)).toBeGreaterThan(0);
  });
  it('gives a rock its full presses again through the press once its rest has ended: the ledger and the hold alike', () => {
    const L = fullSector(UNIVERSE, 1, 0, 0);
    const i = Array.from({ length: L.things.count }, (_, k) => k).find((k) => THING_KINDS[L.things.kind[k]].kind === 'rock');
    const row = thingRow(L, i);
    const at = [L.origin[0] + L.things.at[i * 3], L.origin[1] + L.things.at[i * 3 + 1], L.origin[2] + L.things.at[i * 3 + 2]];
    const f = field();
    const targets = [
      [{ kind: 'rock', id: row.id, row, sector: L, i, rock: { at, r: 62 } }, LONE_CAP],
      [{ kind: f.kind, id: f.id, row: f, sector: s, rock: { at: f.at, r: 10 } }, MINED_OUT],
    ];
    for (const [target, cap] of targets) {
      let t = 1000;
      const market = createMarket({ now: () => t });
      const spilled = [];
      const kit = createWork({ market: () => market, crew: () => 'rv', room: () => 40, areaOf: () => ({ id: 'core', kind: 'region', danger: 0, richness: 0, d: 0 }), mk: () => 3, spill: (o) => spilled.push(o) });
      const { p } = createThingPlayWith({ stow: kit.stow, resting: (id) => market.isEmpty(id), sectors: () => [L, s] });
      const ship = target.rock.at.map((v, k) => v + (k === 2 ? 80 : 0));
      for (let k = 0; k < cap; k++) p.work(target, ship);
      expect(spilled, target.kind).toHaveLength(cap);
      expect(market.isEmpty(target.id)).toBe(true);
      // (resting: no press gives anything)
      expect(p.work(target, ship)).toBe(HOLD.minedOut);
      expect(spilled).toHaveLength(cap);
      // (its rest ended: its full presses again, goods each time, then it rests again)
      t += EMPTY_FOR + 1000;
      for (let k = 0; k < cap; k++) {
        p.work(target, ship);
        expect(spilled, `${target.kind} press ${cap + k + 1}`).toHaveLength(cap + k + 1);
        expect(spilled.at(-1).goods.length).toBeGreaterThan(0);
      }
      expect(market.isEmpty(target.id)).toBe(true);
      expect(p.work(target, ship)).toBe(HOLD.minedOut);
    }
  });

  it('breaks a lone rock where it is drawn: the expanse’s surface facing the ship, not its solid round it', () => {
    const L = fullSector(UNIVERSE, 1, 0, 0);
    const i = Array.from({ length: L.things.count }, (_, k) => k).find((k) => THING_KINDS[L.things.kind[k]].kind === 'rock');
    const at = [L.origin[0] + L.things.at[i * 3], L.origin[1] + L.things.at[i * 3 + 1], L.origin[2] + L.things.at[i * 3 + 2]];
    const ship = [at[0], at[1], at[2] + 200];
    const drawn = { at: [at[0], at[1], at[2] + 31], out: [0, 0, 1] };
    const surface = vi.fn(() => drawn);
    const stow = vi.fn(() => 'ore');
    const { p } = createThingPlayWith({ stow, surface, sectors: () => [L] });
    p.work({ kind: 'rock', id: thingRow(L, i).id, row: thingRow(L, i), sector: L, i, rock: { at, r: 62 } }, ship);
    expect(surface).toHaveBeenCalledWith(thingRow(L, i).id, ship);
    expect(stow.mock.calls[0][0]).toMatchObject({ at: drawn.at, toward: drawn.out });
    // (no drawing to read, the solid's skin as before)
    const stow2 = vi.fn(() => 'ore');
    createThingPlayWith({ stow: stow2, sectors: () => [L] }).p.work({ kind: 'rock', id: thingRow(L, i).id, row: thingRow(L, i), sector: L, i, rock: { at, r: 62 } }, ship);
    expect(stow2.mock.calls[0][0].at.map((v) => +v.toFixed(6))).toEqual([at[0], at[1], at[2] + 62].map((v) => +v.toFixed(6)));
  });
  it('works a target the guns broke a piece off as a press, under the same cap', () => {
    const f = field();
    expect(f).toBeTruthy();
    const stow = vi.fn(({ worked }) => (worked ? 'ore' : HOLD.minedOut));
    const { p } = play({ stow });
    const target = { kind: f.kind, id: f.id, row: f, sector: s, rock: { at: f.at, r: 10 } };
    const said = Array.from({ length: 7 }, () => p.work(target, [f.at[0] + 20, f.at[1], f.at[2]]));
    expect(said.filter((x) => x === 'ore')).toHaveLength(5);
  });
});
