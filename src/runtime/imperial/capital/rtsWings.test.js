import { afterEach, describe, expect, it } from 'vitest';
import { release } from '../../../lib/capital/flown';
import { addFoe, addFriend, createBattle } from './battle';
import { POSE, dist, WINGS, fleet, wing, dead, reacquire, run } from './fixtures/rts';
import { createRtsState, issueOrder, SCREEN, stepRts, WAYPOINT } from './rtsRules';
import { fromShip } from './space';

afterEach(() => release('destroyer'));

describe('a wing sent at a ship', () => {
  it('closes on her and fires its own bolts: the plot picks the target and nothing else', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = fleet();
    const bombers = wing(battle, 'bombers', 3);
    issueOrder(rts, { type: 'wing-attack', wingId: 'bombers', targetId: 'moncal-1' }, { battle });
    stepRts(rts, { battle, shipPose: POSE, dt: 0.05 });
    expect(bombers.map((f) => f.target)).toEqual(['moncal-1', 'moncal-1', 'moncal-1']);
    // (its bolt is the launch table’s: no damage of the plot’s own; its role is put by while the order stands)
    expect(bombers.map((f) => [f.damage, f.role, f.plot])).toEqual([[18, null, { role: 'strike' }], [18, null, { role: 'strike' }], [18, null, { role: 'strike' }]]);
    const before = battle.foes[0].shields;
    run(rts, battle, 16);
    expect(dist(bombers[0].at, battle.foes[0].at)).toBeLessThan(1400);
    expect(battle.foes[0].shields).toBeLessThan(before);
  });

  it('is done when she is destroyed: the craft are their own again', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = fleet();
    const bombers = wing(battle, 'bombers', 2);
    const tie = addFriend(battle, { id: 'tie-1', kind: 'tie', at: [0, 0, 0], target: null });
    stepRts(rts, { battle, dt: 0.05, events: [{ type: 'launch', kind: 'tie', fighters: ['tie-1'] }] });
    issueOrder(rts, { type: 'wing-attack', wingId: 'bombers', targetId: 'corvette-2' }, { battle });
    issueOrder(rts, { type: 'wing-attack', wingId: 'fighters', targetId: 'corvette-2' }, { battle });
    stepRts(rts, { battle, shipPose: POSE, dt: 0.05 });
    expect(tie.target).toBe('corvette-2');
    const { events } = stepRts(rts, { battle, shipPose: POSE, dt: 0.05, events: [dead(battle, 'corvette-2')] });
    expect(events).toContainEqual({ type: 'order-done', wing: 'bombers', order: 'attack', target: 'corvette-2' });
    expect(rts.wings).toMatchObject({ bombers: null, fighters: null });
    expect(bombers.map((f) => [f.role, 'plot' in f])).toEqual([['strike', false], ['strike', false]]);
    // (main’s friend had no role: it is left with none)
    expect(['role' in tie, 'plot' in tie]).toEqual([false, false]);
  });
});

describe('a wing sent to a waypoint', () => {
  it('flies there in the ship’s frame, holds station, and goes with her', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = createBattle();
    const pose = { at: [1000, 0, 0], yaw: Math.PI / 2, pitch: 0 };
    const ties = wing(battle, 'fighters', 3, [1000, -200, 0]);
    // (two kilometres dead ahead of a ship heading +x)
    expect(issueOrder(rts, { type: 'wing-move', wingId: 'fighters', at: [0, 0, -2000] }, { battle }).ok).toBe(true);
    const { events } = run(rts, battle, 9, { shipPose: pose, each: () => reacquire(battle) });
    expect(events.filter((e) => e.type === 'arrived')).toEqual([{ type: 'arrived', wing: 'fighters' }]);
    expect(rts.wings.fighters.arrived).toBe(true);
    expect(dist(ties[0].at, [3000, 0, 0])).toBeLessThan(1);
    // (the rest in a vic astern of the lead, none on top of another)
    expect(dist(ties[1].at, ties[0].at)).toBeGreaterThan(WAYPOINT.gap * 0.9);
    expect(dist(ties[2].at, ties[1].at)).toBeGreaterThan(WAYPOINT.gap * 0.9);
    expect(ties.every((f) => f.at[0] <= 3000 + 1e-6)).toBe(true);
    // (held by the plot: #3477’s battle finds it no target of its own)
    expect(ties.map((f) => [f.target, f.role])).toEqual([[null, null], [null, null], [null, null]]);
    const on = { at: [1600, 0, 0], yaw: Math.PI / 2, pitch: 0 };
    run(rts, battle, 4, { shipPose: on });
    expect(dist(ties[0].at, fromShip(on, [0, 0, -2000]))).toBeLessThan(1);
  });

  it('fights what comes within its guard once it is there, and not on the way', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = createBattle();
    const ties = wing(battle, 'fighters', 2);
    addFoe(battle, { id: 'corvette-1', kind: 'corvette', at: [900, 0, -2000], radius: 48, metres: 150, hull: 1e6, shields: 0 });
    issueOrder(rts, { type: 'wing-move', wingId: 'fighters', at: [0, 0, -2000] }, { battle });
    stepRts(rts, { battle, shipPose: POSE, dt: 0.05 });
    expect(ties[0].target).toBe(null);
    run(rts, battle, 9);
    expect(ties.map((f) => f.target)).toEqual(['corvette-1', 'corvette-1']);
    // (she draws off past the guard: the wing lets her go and takes its station again)
    battle.foes[0].at = [0, 0, -2000 - WAYPOINT.guard - 3000];
    run(rts, battle, 12);
    expect(ties[0].target).toBe(null);
    expect(dist(ties[0].at, [0, 0, -2000])).toBeLessThan(1);
  });
});

describe('a wing called back to the screen', () => {
  it('circles the ship on its ring', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = createBattle();
    const ties = wing(battle, 'fighters', 2);
    issueOrder(rts, { type: 'wing-escort', wingId: 'fighters' }, { battle });
    run(rts, battle, 14, { each: () => reacquire(battle) });
    for (const f of ties) {
      expect(Math.hypot(f.at[0], f.at[2])).toBeCloseTo(SCREEN.r, 0);
      expect(f.at[1]).toBeCloseTo(SCREEN.lift, 0);
    }
    // (spread round the ring, and moving along it)
    expect(dist(ties[0].at, ties[1].at)).toBeGreaterThan(SCREEN.r);
    expect(Math.hypot(...ties[0].velocity)).toBeGreaterThan(50);
  });

  it('kills a fighter that comes inside it, and leaves the capitals to the guns', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = createBattle();
    const ties = wing(battle, 'fighters', 2);
    addFoe(battle, { id: 'frigate-1', kind: 'nebulon', at: [1000, 0, 0], radius: 96, metres: 300, hull: 150, shields: 90 });
    issueOrder(rts, { type: 'wing-escort', wingId: 'fighters' }, { battle });
    run(rts, battle, 2);
    expect(ties.map((f) => f.target)).toEqual([null, null]);
    addFoe(battle, { id: 'xwing-f1', kind: 'xwing', small: true, at: [700, 250, 0], radius: 8, metres: 13.4, hull: 6 });
    stepRts(rts, { battle, shipPose: POSE, dt: 0.05 });
    expect(ties.map((f) => f.target)).toEqual(['xwing-f1', 'xwing-f1']);
    run(rts, battle, 8);
    expect(battle.foes.map((f) => f.id)).toEqual(['frigate-1']);
    expect(rts.kills.fighters).toBe(1);
    expect(ties.map((f) => f.target)).toEqual([null, null]);
    // (one beyond the guard is not chased)
    addFoe(battle, { id: 'xwing-f2', kind: 'xwing', small: true, at: [SCREEN.guard + 800, 0, 0], radius: 8, metres: 13.4, hull: 6 });
    run(rts, battle, 1);
    expect(ties.map((f) => f.target)).toEqual([null, null]);
  });
});
