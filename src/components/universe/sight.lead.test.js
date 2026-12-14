import { describe, expect, it } from 'vitest';
import { createSight } from '../../lib/combat/flight/sight';
import { AIM, intercept } from '../../lib/combat/flight/targeting';
import { createHunt } from './hunterRules';
import { fightSteps } from './handling';

// The lead on the frame it's drawn (the flight core's lane 2, slice 2): the scene runs the sight before the
// fight steps the hunters (fly() before adventure()), so the pip is taken from where a hunter will be once
// this frame's steps have carried it (sight.js's `ahead`), and the HUD draws it beside the bracket of the
// hunter's new place. Here a real pack (hunterRules' own step, seeded), the sight leading the one locked,
// then the frame's fight stepped as the scene steps it (handling.js's fightSteps), and the pip compared with
// the lead taken from the hunter's real post-step place and way.

const seeded = (seed = 11) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0 };
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// a fight `seconds` long at frames of `dt` (and a slow device's catch-up `k`): the pip's error against the
// truth, with the frame's fight ahead (`lead`) and without it (as it was), the worst and the mean
function flown(dt, k, seconds = 6) {
  const hunt = createHunt({ rand: seeded() });
  hunt.pack('empire', ship, { size: 4, ace: false });
  for (let t = 0; t < 3; t += 1 / 60) hunt.update(1 / 60, ship); // (into the fight)
  const steps = { n: 1, each: 0 };
  const speed = AIM.bolt;
  const state = { lock: null, lockTarget: null, lead: null, hot: false, cycle: 0, lastShot: -1e9 };
  const sight = createSight(state);
  const o = { speed, life: AIM.life, help: () => ({ assist: 1 }), tracks: () => true, ahead: () => steps.n * steps.each };
  const errs = { lead: [], was: [] };
  for (let t = 0; t < seconds; t += dt) {
    fightSteps(dt, k, steps);
    const cands = hunt.targets;
    if (!cands.length) break;
    state.lock = { id: (state.lock && cands.some((c) => c.id === state.lock.id) ? state.lock : cands[0]).id, out: 0, manual: true };
    sight.update(ship, cands, dt, o);
    const tgt = state.lockTarget;
    const pip = { ...state.lead };
    const was = intercept(ship, speed, { ...tgt.at }, { ...tgt.vel }); // (the lead from where it was: before)
    for (let i = 0; i < steps.n; i++) hunt.update(steps.each, ship);
    const now = hunt.targets.find((c) => c.id === tgt.id);
    if (!now) continue;
    const truth = intercept(ship, speed, now.at, now.vel);
    errs.lead.push(gap(pip, truth));
    errs.was.push(gap(was, truth));
  }
  const of = (a) => ({ most: Math.max(...a), mean: a.reduce((s, e) => s + e, 0) / a.length, n: a.length });
  return { lead: of(errs.lead), was: of(errs.was) };
}

// The tolerance, in the map's units (a TIE is about 0.6 across): the pip's mean and worst distance from the
// truth. A hunter turns within the frame, which the straight line ahead can't know, so the worst is the
// turn's; measured at 9f984c5a-era rules: 60 fps 0.014 mean, 0.059 worst (it was 0.092 and 0.133);
// 15 fps 0.061 and 0.261 (it was 0.367 and 0.471).
const TOL = {
  60: { mean: 0.025, most: 0.1 },
  15: { mean: 0.1, most: 0.35 },
};

describe('the lead on the frame it is drawn', () => {
  it.each([
    ['60 fps', 1 / 60, 1, TOL[60]],
    ['the 15 fps catch-up', 1 / 15, 1, TOL[15]],
  ])('at %s, leads the hunter’s post-step place, not where it was', (_, dt, k, tol) => {
    const { lead, was } = flown(dt, k);
    expect(lead.n).toBeGreaterThan(30); // (a real fight, frame after frame)
    expect(lead.mean).toBeLessThan(tol.mean);
    expect(lead.most).toBeLessThan(tol.most);
    // (and the frame behind it was is gone: the old lead several times further off)
    expect(was.mean).toBeGreaterThan(lead.mean * 4);
  });
});
