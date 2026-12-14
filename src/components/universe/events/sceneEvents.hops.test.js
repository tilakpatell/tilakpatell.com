import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { UNIVERSE } from '../../expanse/shared/gen';
import { EVENTS } from '../director';
import { SIDES } from '../sides';
import { createSignalsPlay } from './playSignals';
import { HOPS_HOLD, createSceneEvents } from './sceneEvents';

// A trader's hail and a long jump's hops, together. Between two hops the ship sits still while the drive
// recharges (trips.js's continueHops: no autopilot, no jump), so nothing kept the director from a hail
// there, and its line said the Jump to go while the Jump button read “Stop hops”. Now the director's pick
// waits for the hops: held, said once they're done (naming the Jump as it is then), and dropped past the
// deal's own most. The signals' own player plays it, with fakes for the scene's merchants and the station
// round you.

beforeAll(() => {
  const g = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => g }) });
});
afterAll(() => vi.unstubAllGlobals());

const station = { id: 'E:1,0:3:s', what: 'station', src: 'station', name: 'Ostrava Station', at: [130000, 2000, -12000], reach: 90, gap: 2900, system: 'E:1,0:3' };

function rig({ cap = 'J' } = {}) {
  const r = { hop: true, jump: null, cap };
  const st = { kind: 'xwing', heat: 0, shield: 100, clock: 0, ship: { x: 130000, y: 2000, z: -9000, heading: 0.3, pitch: 0, speed: 0 } };
  r.st = st;
  r.note = vi.fn();
  const npcs = { live: [], add: vi.fn(() => null), remove: vi.fn() };
  const signals = createSignalsPlay({ group: { add() {}, remove() {} }, hunters: { count: 0 }, traffic: null, npcs, universe: UNIVERSE, reduced: false, side: () => SIDES.starwars, emit: vi.fn(), deed: vi.fn(), pay: vi.fn(), note: r.note, prepare: vi.fn(), solids: () => [], pick: vi.fn(() => true), setCameFrom: vi.fn(), deal: () => null, jumpCap: () => r.cap });
  // (the station round you, as the zones would have it: this test's expanse is none)
  const player = {
    kinds: signals.kinds,
    start: (id, ship, ctx) => signals.start(id, ship, { ...ctx, zones: [station] }),
    update: (...a) => signals.update(...a),
    running: () => signals.running(),
    drop: (id) => signals.drop?.(id),
    clear: () => signals.clear(),
    dispose: () => signals.dispose(),
    get busy() {
      return signals.busy;
    },
    get count() {
      return signals.count;
    },
  };
  // (a director that picks the trader the first time it's asked, nothing after, and hears what came of it)
  r.director = { arriving: false, update: vi.fn().mockReturnValueOnce('trader').mockReturnValue(null), refused: vi.fn(), noted: vi.fn(), allows: () => true, arrive() {} };
  r.ev = createSceneEvents({ players: [player], hunters: { count: 0 }, expanse: null, places: null, device: { tier: 'high' }, director: r.director, state: () => st, side: () => SIDES.starwars, hopping: () => r.hop, jumping: () => r.jump });
  r.step = (dt = 1) => r.ev.step(dt, st.ship);
  r.hails = () => r.note.mock.calls.filter(([t]) => / has a deal at /.test(t));
  return r;
}

describe('a trader’s hail in a long jump’s hops', () => {
  it('waits while the hops go on, between two of them too, and is said once they’re done', () => {
    const r = rig();
    r.step(); // (between two hops: the drive recharging, the ship still, no jump)
    expect(r.hails()).toEqual([]);
    expect(r.ev.running()).toEqual([]);
    r.jump = { phase: 'spool' }; // (the next hop's jump)
    r.step();
    r.jump = null;
    r.step();
    expect(r.hails()).toEqual([]);
    r.hop = false; // (the last leg's jump out: done)
    r.step();
    expect(r.hails()).toHaveLength(1);
    expect(r.hails()[0][0]).toMatch(/ has a deal at Ostrava Station: J to go$/);
    expect(r.ev.running().map((x) => x.kind)).toEqual(['trader']);
    expect(r.director.refused).not.toHaveBeenCalled();
  });

  it('names the Jump as it is when it’s said: on a touch screen, tapped, once the button says Jump again', () => {
    const r = rig({ cap: null });
    r.step();
    r.hop = false;
    r.step();
    expect(r.hails()[0][0]).toMatch(/: tap Jump to go$/);
  });

  it('is kept over the hops’ own jumps, and dropped by anything else that ends what’s going on', () => {
    const r = rig();
    r.step();
    r.ev.clear({ jumped: true }); // (a hop's jump out)
    r.hop = false;
    r.step();
    expect(r.hails()).toHaveLength(1);
    const c = rig();
    c.step();
    c.ev.clear(); // (a crash, the rift, a portal…)
    c.hop = false;
    c.step();
    expect(c.hails()).toEqual([]);
  });

  it('is dropped when the hops outlast the deal, and the director gives something else its turn', () => {
    expect(HOPS_HOLD.trader).toBe(EVENTS.trader.lasts[1]);
    const r = rig();
    r.step();
    for (let k = 0; k < HOPS_HOLD.trader; k++) r.step(1);
    expect(r.director.refused).not.toHaveBeenCalled();
    r.step(1); // (past its most)
    expect(r.director.refused).toHaveBeenCalledWith('trader');
    r.hop = false;
    r.step();
    expect(r.hails()).toEqual([]);
  });

  it('is said at once when no hops are under way, as ever', () => {
    const r = rig();
    r.hop = false;
    r.step();
    expect(r.hails()).toHaveLength(1);
  });
});
