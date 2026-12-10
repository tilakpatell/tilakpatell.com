import { describe, expect, it } from 'vitest';
import { pushOut } from '../../middleearth/towns/walker';
import { CAST, COLLIDERS, SPOTS, WALLS, WORLD, crowdColliders } from './layout';
import { CAST as TOWN_CAST, COLLIDERS as TOWN_COLLIDERS, EXIT, SHOPS, WALLS as TOWN_WALLS } from './mortytown';
import { COURIERS } from '../world/town/errands';
import { DROPS, TRADE, TRADERS, newTrade, stepTrade, timeFor } from './traders';

const clearUp = (x, z) => {
  const [px, pz] = pushOut(x, z, 0.45, [...COLLIDERS, ...crowdColliders('day'), ...crowdColliders('election')], WALLS);
  return Math.hypot(px - x, pz - z) < 1e-6 && Math.hypot(x, z) < WORLD.radius - 1;
};
const clearDown = (x, z) => {
  const [px, pz] = pushOut(x, z, 0.45, TOWN_COLLIDERS, TOWN_WALLS);
  return Math.hypot(px - x, pz - z) < 1e-6;
};
const clear = (p) => (p.where === 'concourse' ? clearUp(p.x, p.z) : clearDown(p.x, p.z));
const near = (p, list, d) => list.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < d).map((q) => q.id);

describe('the traders’ errands', () => {
  it('are run by the three couriers the other worlds know, two up on the concourse and one down in Mortytown', () => {
    expect(TRADERS.map((t) => t.id)).toEqual(COURIERS.map((c) => c.id));
    expect(TRADERS.map((t) => t.name)).toEqual(COURIERS.map((c) => c.name));
    expect(TRADERS.filter((t) => t.where === 'concourse')).toHaveLength(2);
    expect(TRADERS.filter((t) => t.where === 'mortytown')).toHaveLength(1);
  });

  it('stands each trader on open floor, clear of the spots, the cast and the doors', () => {
    for (const t of TRADERS) {
      expect(clear(t), t.id).toBe(true);
      if (t.where === 'concourse') {
        expect(near(t, SPOTS, 4), t.id).toEqual([]);
        expect(near(t, CAST, 2.5), t.id).toEqual([]);
      } else {
        expect(near(t, [...SHOPS, EXIT], 4), t.id).toEqual([]);
        expect(near(t, TOWN_CAST, 2.5), t.id).toEqual([]);
      }
    }
  });

  it('sends parcels to drops of our own on the other level, each on open floor', () => {
    expect(DROPS.filter((d) => d.where === 'concourse').length).toBeGreaterThanOrEqual(3);
    expect(DROPS.filter((d) => d.where === 'mortytown').length).toBeGreaterThanOrEqual(3);
    for (const d of DROPS) {
      expect(clear(d), d.id).toBe(true);
      expect(d.name).toMatch(/^[a-z]/); // (said inside a line: “for the noodle bar”)
    }
  });

  it('gives a parcel for a drop on the other level, the clock allowing the walk at a run with time over', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const [i, tr] of TRADERS.entries()) {
        const { events, trade } = stepTrade(newTrade(seed), { ask: i }, 0.016);
        expect(events[0].type).toBe('start');
        const drop = DROPS.find((d) => d.id === trade.drop);
        expect(drop.where).not.toBe(tr.where);
        expect(trade.s).toBe(timeFor(tr, drop));
        expect(trade.s).toBeGreaterThan(TRADE.base);
      }
    }
  });

  it('is delivered at the drop, on its level, in time', () => {
    let trade = stepTrade(newTrade(3), { ask: 0 }, 0.016).trade;
    const drop = DROPS.find((d) => d.id === trade.drop);
    // (at the right spot, on the wrong level: nothing)
    let r = stepTrade(trade, { where: TRADERS[0].where, at: drop }, 1);
    expect(r.events).toEqual([]);
    r = stepTrade(r.trade, { where: drop.where, at: drop }, 1);
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({ type: 'delivered', trader: 0, drop: drop.id, spare: Math.floor(trade.s - 2) });
    expect(r.events[0].t).toBeCloseTo(2); // (the clock starts at the hand-over)
    expect(r.trade.phase).toBe('idle');
    expect(r.trade.n).toBe(1);
    trade = r.trade;
  });

  it('goes back when the clock runs out, and one parcel at a time', () => {
    const { trade } = stepTrade(newTrade(5), { ask: 1 }, 0.016);
    expect(stepTrade(trade, { ask: 0 }, 0.016).events).toEqual([{ type: 'busy' }]);
    const r = stepTrade(trade, {}, trade.s + 1);
    expect(r.events).toEqual([{ type: 'late', trader: 1, drop: trade.drop }]);
    expect(r.trade.phase).toBe('idle');
  });

  it('never sends the same drop twice running', () => {
    let trade = newTrade(9);
    let last = null;
    for (let k = 0; k < 20; k++) {
      trade = stepTrade(trade, { ask: k % 3 }, 0.016).trade;
      expect(trade.drop).not.toBe(last);
      last = trade.drop;
      trade = stepTrade(trade, {}, trade.s + 1).trade;
    }
  });
});
