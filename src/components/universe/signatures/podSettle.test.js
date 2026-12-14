import { describe, expect, it } from 'vitest';
import { GOODS } from '../market/goods';
import { holdOps } from '../market/hold';
import { INSURE, holdWorth, insureFee, payout } from '../market/sinks';
import { createMarket } from '../market/store';
import { SYSTEMS, coreStats } from '../ships/profiles';
import { CARGO_TAB, CHART_WORDS, HOLD, SIGNS } from '../words';
import { dropPod, podSpace, recoverInto, settlePod } from './pod';

const here = { sector: [0, 0, 0], pocket: null };
const lotsOf = (spec) => spec.map(([good, n]) => ({ good, n, from: here }));
const base = (g) => GOODS[g].base;

describe('a pod taken back is no loss: the claim repaid', () => {
  it('repays the whole claim from the credits when every unit comes back', () => {
    const pod = { crew: 'rv', at: [0, 0, 0], lots: lotsOf([['iron', 5], ['spice', 2]]), claimed: 60 };
    const r = recoverInto(pod, holdOps([], 16));
    expect(r.pod).toBeNull();
    expect(settlePod({ pod, lots: r.lots, left: r.pod, credits: 500 })).toEqual({ repay: 60, back: [], claimed: 0 });
  });

  it('takes what the credits can’t cover from the goods, the cheapest first, never the credits below nothing', () => {
    const pod = { crew: 'rv', at: [0, 0, 0], lots: lotsOf([['spice', 2], ['iron', 5]]), claimed: 40 };
    const r = recoverInto(pod, holdOps([], 16));
    const s = settlePod({ pod, lots: r.lots, left: r.pod, credits: 10 });
    expect(s.repay).toBe(10);
    // (30 short: iron at its base first, whole units, as few as cover it)
    expect(s.back).toEqual([{ good: 'iron', n: Math.ceil(30 / base('iron')), from: here }]);
    expect(s.back[0].n * base('iron')).toBeGreaterThanOrEqual(30);
    expect(settlePod({ pod, lots: r.lots, left: r.pod, credits: 0 }).repay).toBe(0);
    expect(settlePod({ pod, lots: r.lots, left: r.pod, credits: -50 }).repay).toBe(0);
  });

  it('repays its share as a part comes back, and the rest with the rest', () => {
    const pod = { crew: 'rv', at: [0, 0, 0], lots: lotsOf([['iron', 10]]), claimed: 60 };
    const first = recoverInto(pod, holdOps([], 4));
    const a = settlePod({ pod, lots: first.lots, left: first.pod, credits: 1000 });
    expect(a.repay).toBe(24); // (4 of 10 units back: 4 tenths of the claim)
    expect(a.claimed).toBe(36);
    const rest = { ...first.pod, claimed: a.claimed };
    const second = recoverInto(rest, holdOps([], 16));
    const b = settlePod({ pod: rest, lots: second.lots, left: second.pod, credits: 1000 });
    expect(a.repay + b.repay).toBe(60);
    expect(b.claimed).toBe(0);
  });

  it('takes nothing back for a pod with no claim: uninsured, or an older save’s', () => {
    const pod = { crew: 'rv', at: [0, 0, 0], lots: lotsOf([['iron', 5]]) };
    const r = recoverInto(pod, holdOps([], 16));
    expect(settlePod({ pod, lots: r.lots, left: r.pod, credits: 500 })).toEqual({ repay: 0, back: [], claimed: 0 });
    const m = createMarket();
    m.setPod({ crew: 'rv', at: [1, 2, 3], lots: pod.lots });
    expect(m.pod().claimed).toBeUndefined();
    expect(m.pod().space).toBeUndefined();
  });

  it('never leaves you richer for going down, insured or not, at every tier: before repairs', () => {
    const goods = ['iron', 'scrap', 'components', 'spice', 'medicine', 'cells', 'alloys', 'electronics'];
    for (const ship of ['neutral', 'rv', 'xwing', 'falcon'])
      for (let tier = 1; tier <= 5; tier++) {
        const room = coreStats(ship, Object.fromEntries(SYSTEMS.map((s) => [s, tier]))).hold;
        for (let k = 0; k < goods.length; k++)
          for (const credits of [0, 7, 40, 5000])
            for (const insured of [false, true]) {
              // (a hold of two goods, filled to the room)
              const a = Math.ceil(room / 2);
              const lots = lotsOf([[goods[k], a], [goods[(k + 3) % goods.length], room - a]]).filter((l) => l.n > 0);
              const before = credits + holdWorth(lots);
              const { pod, keep } = dropPod({ crew: ship, room, lots, at: [0, 0, 0] });
              if (!pod) continue;
              const fee = insured ? insureFee(holdWorth(lots)) : 0;
              const claimed = insured ? payout(holdWorth(lots), holdWorth(pod.lots)) : 0;
              let wallet = credits - fee + claimed;
              const hold = holdOps(keep.map((l) => ({ ...l })), room);
              const r = recoverInto({ ...pod, claimed }, hold);
              const s = settlePod({ pod: { ...pod, claimed }, lots: r.lots, left: r.pod, credits: wallet });
              wallet -= s.repay;
              for (const l of s.back) hold.remove(l.good, l.n);
              expect(wallet, `${ship} Mk ${tier}`).toBeGreaterThanOrEqual(0);
              expect(wallet + holdWorth(hold.lots), `${ship} Mk ${tier} ${insured ? 'insured' : ''} ${credits}`).toBeLessThanOrEqual(before);
            }
      }
    expect(INSURE.cover).toBeGreaterThan(0);
  });
});

describe('one pod at a time, in the space it went down in', () => {
  it('loses the older pod to a second loss before it’s taken back', () => {
    const m = createMarket();
    m.setPod({ crew: 'rv', at: [1, 0, 0], lots: lotsOf([['iron', 5]]), claimed: 20 });
    m.setPod({ crew: 'rv', at: [9, 0, 0], lots: lotsOf([['spice', 1]]) });
    expect(m.pod().at).toEqual([9, 0, 0]);
    expect(m.pod().lots).toEqual(lotsOf([['spice', 1]]));
    expect(m.pod().claimed).toBeUndefined();
  });

  it('keeps its space and claim through a reload, and is only here in its own space', () => {
    const { pod } = dropPod({ crew: 'rv', room: 16, lots: lotsOf([['iron', 3]]), at: [1, 2, 3], space: '123456789', spaceName: 'the Curve' });
    const m = createMarket();
    m.setPod({ ...pod, claimed: 12 });
    expect(m.pod()).toMatchObject({ space: '123456789', spaceName: 'the Curve', claimed: 12 });
    expect(podSpace(m.pod(), '123456789')).toBe(true);
    expect(podSpace(m.pod(), null)).toBe(false);
    const shared = dropPod({ crew: 'rv', room: 16, lots: lotsOf([['iron', 3]]), at: [1, 2, 3] }).pod;
    expect(shared.space).toBeUndefined();
    expect(podSpace(shared, null)).toBe(true);
    expect(podSpace(shared, '123456789')).toBe(false);
  });
});

describe('the pod in words', () => {
  it('says how much, how far, where it is elsewhere, and what the insurer took back', () => {
    expect(CARGO_TAB.pod(12, 340, 3)).toMatch(/^Your cargo pod: 12 units, worth 340\b.*, 3 sectors off$/);
    expect(CARGO_TAB.pod(1, 12, 0)).toMatch(/^Your cargo pod: 1 unit, worth 12\b.*, this sector$/);
    expect(CARGO_TAB.podAway(4, 80, 'the Curve')).toMatch(/in the Curve: go back there to take it$/);
    expect(SIGNS.podTaken(12, false, 0)).toBe('Pod recovered: 12 units.');
    expect(SIGNS.podTaken(12, false, 40)).toMatch(/^Pod recovered: 12 units\. The insurer took back 40\b.*\.$/);
    expect(SIGNS.podTaken(3, true, 0)).toMatch(/the rest left in it/);
    expect(SIGNS.podLeft(null)).toMatch(/Fly there from the Cargo tab/);
    expect(SIGNS.podLeft('the Curve')).toMatch(/in the Curve: go back there/);
    expect(HOLD.insuredPaid(30)).toMatch(/repaid if you take the pod back/);
    expect(HOLD.podTag('1.2 km')).toBe('Cargo pod · 1.2 km');
    expect(CHART_WORDS.pod(12)).toBe('Your cargo pod · 12 units');
  });
});
