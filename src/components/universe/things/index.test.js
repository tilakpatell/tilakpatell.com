import { describe, expect, it, vi } from 'vitest';
import { THING_KINDS, UNIVERSE, fullSector, rowAt, tailOf, thingRow, traitsOf, wormholeExit } from '../../expanse/shared/gen';
import { THINGS } from '../words';
import { createThingPlay } from './index';

const s = fullSector(UNIVERSE, 1, 0, 0, { lattice: false });
const ship = (at) => ({ ship: { x: at[0], y: at[1], z: at[2], heading: 0, speed: 0 }, shield: 100, clock: 50, hitAt: 0, static: 0 });
const play = (opts = {}) => {
  const pay = vi.fn();
  const say = vi.fn();
  return { pay, say, p: createThingPlay({ sectors: () => [s], pay, say, universe: UNIVERSE, ...opts }) };
};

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
