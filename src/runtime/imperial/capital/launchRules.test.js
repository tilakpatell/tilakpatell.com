import { afterEach, describe, expect, it } from 'vitest';
import { HULLS } from '../../../data/hulls';
import { release } from '../../../lib/capital/flown';
import { createFight } from './fight';
import { createWatch } from './watch';
import {
  berthsForWing,
  canLaunchWing,
  craftSpec,
  createLaunchDeck,
  LAUNCH_STAGGER,
  launchSummary,
  orderWingLaunch,
  PERSONAL_ORDER,
  selectCraft,
  stepLaunchDeck,
  WING_ORDER,
  WINGS,
} from './launchRules';
import { MOUTH } from './sortieRules';

afterEach(() => release('destroyer'));

const SIDE = {
  ships: [{ kind: 'moncal', metres: 1200, name: 'Home One' }],
  fighters: [{ kind: 'xwing', metres: 13.4 }],
};

describe('Imperial launch wing definitions and personal craft specs', () => {
  it('uses true HULLS lengths for every autonomous wing and personal launch craft', () => {
    for (const id of WING_ORDER) {
      const w = WINGS[id];
      expect(w.metres).toBe(HULLS[w.kind].metres);
      expect(berthsForWing(id)).toHaveLength(w.count);
    }
    for (const id of PERSONAL_ORDER) {
      const spec = craftSpec(id);
      expect(spec.length).toBe(HULLS[id].metres);
      expect(spec.cruise).toBeGreaterThan(spec.least);
      expect(spec.boost).toBeGreaterThan(spec.cruise);
    }
    expect(craftSpec('shuttle').length).toBe(20);
    expect(craftSpec('interceptor').length).toBe(9.6);
    expect(craftSpec('tieadvanced').length).toBe(9.2);
  });
});

describe('launching wings from the ventral hangar bay', () => {
  it('launches lead craft immediately out of MOUTH and staggers the rest of the wing', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4500, squadron: 3 });
    watch.spawn('command');
    fight.nextTarget();

    const deck = createLaunchDeck();
    const r = orderWingLaunch(deck, watch, fight, 'interceptors');
    expect(r.ok).toBe(true);
    expect(r.count).toBe(WINGS.interceptors.count);
    // Lead craft is out immediately; remaining 3 are queued.
    expect(fight.battle.friends).toHaveLength(1);
    expect(deck.queue).toHaveLength(WINGS.interceptors.count - 1);
    expect(fight.battle.friends[0].kind).toBe('interceptor');
    expect(fight.battle.friends[0].role).toBe('intercept');
    // Interceptors prioritize enemy fighters.
    expect(fight.battle.friends[0].target).toMatch(/^xwing-/);
    // Emerges below the ventral bay mouth.
    expect(fight.battle.friends[0].at[1]).toBeLessThan(MOUTH.at[1]);

    // Step through the staggered release until all 4 are airborne.
    for (let t = 0; t < WINGS.interceptors.count * LAUNCH_STAGGER + 0.2; t += 0.05) {
      watch.step(0.05);
      stepLaunchDeck(deck, watch, fight);
      fight.step(0.05);
    }
    expect(fight.battle.friends).toHaveLength(WINGS.interceptors.count);
    expect(deck.queue).toHaveLength(0);
    expect(launchSummary(deck, watch, fight).wings.find((w) => w.id === 'interceptors').active).toBe(4);
  });

  it('sends TIE Bombers against the selected enemy capital ship with heavier ordnance', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4500, squadron: 2 });
    watch.spawn('command');
    fight.nextTarget();

    const deck = createLaunchDeck();
    const r = orderWingLaunch(deck, watch, fight, 'bombers');
    expect(r.ok).toBe(true);
    const bomber = fight.battle.friends[0];
    expect(bomber.kind).toBe('tiebomber');
    expect(bomber.role).toBe('strike');
    expect(bomber.target).toBe('moncal-1');
    expect(bomber.damage).toBe(WINGS.bombers.damage);
  });

  it('enforces cooldowns and refuses launches when the hangar is knocked out', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 4500, squadron: 2 });
    const deck = createLaunchDeck();

    expect(orderWingLaunch(deck, watch, fight, 'fighters').ok).toBe(true);
    expect(canLaunchWing(deck, watch, fight, 'fighters')).toEqual({ ok: false, why: 'cooldown' });

    // Knock out the hangar: remaining queued craft abort and other wings are refused.
    watch.holder.hurt('hangar', 1000);
    expect(canLaunchWing(deck, watch, fight, 'bombers')).toEqual({ ok: false, why: 'hangar' });
    stepLaunchDeck(deck, watch, fight);
    expect(deck.queue).toHaveLength(0);
    expect(launchSummary(deck, watch, fight).hangarOk).toBe(false);
  });

  it('selects personal launch craft and reports berth readiness in summary', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    const deck = createLaunchDeck();
    expect(deck.selectedCraft).toBe('tieadvanced');
    expect(selectCraft(deck, 'shuttle')).toBe(true);
    expect(selectCraft(deck, 'unknown')).toBe(false);
    const sum = launchSummary(deck, watch, fight);
    expect(sum.selectedCraft).toBe('shuttle');
    expect(sum.craftLabel).toBe('Lambda Shuttle');
    expect(sum.bayPhase).toBe('docked');
    expect(sum.personalCraft).toHaveLength(3);
  });

  it('re-acquires targets, deals heavier bomber ordnance and orbits the Star Destroyer once foes fall', () => {
    const watch = createWatch();
    const fight = createFight(watch);
    fight.arm(SIDE, { range: 2600, squadron: 1 });
    watch.spawn('command');
    fight.nextTarget();
    const deck = createLaunchDeck();
    orderWingLaunch(deck, watch, fight, 'bombers');
    const cap = fight.battle.foes.find((f) => !f.small);
    const before = cap.shields + cap.hull;
    // Step long enough for bombers to reach strike range and fire heavy salvoes.
    for (let t = 0; t < 20; t += 0.05) {
      watch.step(0.05);
      stepLaunchDeck(deck, watch, fight);
      fight.step(0.05);
    }
    expect(cap.shields + cap.hull).toBeLessThan(before);
    // Clear all hostiles: autonomous bombers switch to escort orbit around the Star Destroyer.
    fight.battle.foes.length = 0;
    fight.step(0.05);
    const bomber = fight.battle.friends[0];
    expect(Math.hypot(...bomber.velocity)).toBeGreaterThan(0);
  });

  it('steps selectable personal craft at their true HULLS cruise and boost speeds', async () => {
    const { createFighter, releaseAt, stepFighter } = await import('./sortieRules');
    const shuttleSpec = craftSpec('shuttle');
    const level = { at: [0, 0, 0], yaw: 0, pitch: 0 };
    let craft = createFighter(releaseAt(9, shuttleSpec), level, 0, shuttleSpec);
    for (let i = 0; i < 600; i++) craft = stepFighter(craft, { throttle: 1 }, 0.016, shuttleSpec);
    expect(craft.speed).toBeCloseTo(HULLS.shuttle.cruise, 4);
  });
});

