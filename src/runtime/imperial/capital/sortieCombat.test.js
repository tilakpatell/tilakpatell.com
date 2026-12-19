import { describe, expect, it } from 'vitest';
import { HULLS } from '../../../data/hulls';
import { addFoe, createBattle, stepBattle } from './battle';
import {
  ASSIST, CRAFT_SPECS, SCORE, canTractorRecover, createSortieCombat, cycleTarget, cycleWeapon, damageCraft, fireTorpedo,
  leadPosition, pickBestTarget, screenOf, sortieHudSnapshot, stepLockOn, stepSortieCombat, stepTorpedoes, toggleView,
} from './sortieCombat';
import { MOUTH, velocityOfFighter } from './sortieRules';
import { fromShip } from './space';

// a fighter at the origin, its nose down −z (yaw 0, pitch 0)
const flier = (own = {}) => ({ at: [0, 0, 0], yaw: 0, pitch: 0, bank: 0, yawRate: 0, pitchRate: 0, speed: 300, ...own });
const battleWith = (...foes) => {
  const b = createBattle();
  for (const f of foes) addFoe(b, { radius: 6, hull: 30, small: true, velocity: [0, 0, 0], ...f });
  return b;
};
const run = (c, args, seconds, step = 1 / 60) => {
  const events = [];
  for (let t = 0; t < seconds - 1e-9; t += step) events.push(...stepSortieCombat(c, { ...args, dt: step }));
  return events;
};

describe('the craft’s specifications', () => {
  it('arms Lord Vader’s TIE Advanced x1 with shields, twin linked lasers and eight torpedoes', () => {
    const s = CRAFT_SPECS.tieadvanced;
    expect(s).toMatchObject({ hull: 140, shields: 100, shieldRegen: 8, shieldDelay: 3.5 });
    expect(s.laser).toMatchObject({ damage: 18, every: 0.13, linked: 2, colour: 'green' });
    expect(s.laser.guns).toHaveLength(2);
    expect(s.torpedo).toMatchObject({ count: 8, damage: 140, lock: 1.4, turn: 2.2 });
    expect(s.metres).toBe(HULLS.tieadvanced.metres);
    expect(s.fly.cruise).toBe(HULLS.tieadvanced.cruise);
    expect(s.fly.turn).toBe(HULLS.tieadvanced.turn * 0.5);
  });

  it('gives the TIE/ln no shields and no torpedoes, a quicker turn-in and lighter acceleration', () => {
    const s = CRAFT_SPECS.tie, a = CRAFT_SPECS.tieadvanced;
    expect(s).toMatchObject({ hull: 85, shields: 0, torpedo: null });
    expect(s.laser).toMatchObject({ damage: 11, every: 0.14, linked: 2 });
    expect(s.fly.snap).toBeGreaterThan(a.fly.snap);
    expect(s.fly.accel).toBeLessThan(a.fly.accel);
    expect(s.fly.accel).toBe(HULLS.tie.accel);
  });

  it('makes the Interceptor the fastest, on four guns', () => {
    const s = CRAFT_SPECS.tieinterceptor;
    expect(s).toMatchObject({ hull: 95, shields: 0, torpedo: null });
    expect(s.laser).toMatchObject({ damage: 14, every: 0.1 });
    expect(s.laser.guns).toHaveLength(4);
    for (const other of [CRAFT_SPECS.tie, CRAFT_SPECS.tieadvanced]) {
      expect(s.fly.cruise).toBeGreaterThan(other.fly.cruise);
      expect(s.fly.boost).toBeGreaterThan(other.fly.boost);
    }
    expect(() => createSortieCombat('xwing')).toThrow();
  });
});

describe('the lead solver', () => {
  it('meets a crossing target exactly where a bolt fired now arrives', () => {
    const from = [0, 0, 0], at = [0, 0, -1000], vel = [200, 0, 0], speed = 1100;
    const p = leadPosition(from, speed, at, vel);
    // the bolt's flight time to p equals the target's time to p
    const t = Math.hypot(...p) / speed;
    expect(p[0]).toBeCloseTo(vel[0] * t, 6);
    expect(p[2]).toBeCloseTo(-1000, 6);
  });

  it('leads nothing for a target standing still, and gives up on one that outruns the bolt', () => {
    expect(leadPosition([0, 0, 0], 900, [10, 20, -300], [0, 0, 0])).toEqual([10, 20, -300]);
    expect(leadPosition([0, 0, 0], 500, [0, 0, -100], [0, 0, -800])).toBeNull();
  });

  it('carries the shooter’s own velocity in the bolt', () => {
    // both moving together: no lead at all
    const p = leadPosition([0, 0, 0], 1100, [0, 0, -500], [300, 0, 0], [300, 0, 0]);
    const t = 500 / 1100;
    expect(p[0]).toBeCloseTo(300 * t, 6);
  });
});

describe('the guns', () => {
  it('fires twin linked bolts at the craft’s own rate, however the frames fall', () => {
    const c = createSortieCombat('tieadvanced');
    const fighter = flier();
    const battle = battleWith();
    // a second of frames at 37 a second: a shot at once and one every 0.13 s after
    const shots = run(c, { fighter, battle, input: { fire: true } }, 1, 1 / 37).filter((e) => e.type === 'shot');
    expect(shots.length).toBe(Math.floor(1 / 0.13) + 1);
    // released, no shots stored up
    run(c, { fighter, battle, input: {} }, 2);
    const burst = run(c, { fighter, battle, input: { fire: true } }, 0.05).filter((e) => e.type === 'shot');
    expect(burst.length).toBe(1);
  });

  it('strikes a foe ahead, shields first, and counts the kill as the player’s', () => {
    const c = createSortieCombat('tie');
    const fighter = flier({ speed: 0 });
    const battle = battleWith({ id: 'a', kind: 'tiefighter', at: [0, -0.9, -300], hull: 20, shields: 5 });
    const events = run(c, { fighter, battle, input: { fire: true } }, 1);
    const kill = events.find((e) => e.type === 'kill');
    expect(kill).toMatchObject({ by: 'player', weapon: 'laser' });
    expect(kill.foe.id).toBe('a');
    expect(battle.foes).toHaveLength(0);
    expect(c.kills).toEqual({ fighters: 1, capitals: 0, total: 1 });
    expect(c.score).toBe(SCORE.fighter);
    // (11 a bolt: 5 shields and 20 hull take three bolts, the second linked shot)
    expect(events.filter((e) => e.type === 'hit')[0].shield).toBe(true);
  });

  it('lays its bolts on a crossing target’s lead when it lies near the nose', () => {
    const c = createSortieCombat('tieadvanced');
    const fighter = flier({ speed: 0 });
    // (40 m/s across at 800 m: about 2° of lead, inside the assist)
    const battle = battleWith({ id: 'x', at: [0, -0.8, -800], velocity: [40, 0, 0], radius: 4, hull: 999 });
    run(c, { fighter, battle, input: { fire: true } }, 1 / 60);
    const b = c.bolts[0];
    // aimed off the nose to the right, within the assist
    expect(b.velocity[0]).toBeGreaterThan(0);
    expect(Math.atan2(b.velocity[0], -b.velocity[2])).toBeLessThan(ASSIST);
    // the foe flown on by the battle as the bolts fly
    const hits = [];
    for (let i = 0; i < 90; i++) {
      hits.push(...stepSortieCombat(c, { fighter, battle, input: { fire: true }, dt: 1 / 60 }).filter((e) => e.type === 'hit'));
      stepBattle(battle, 1 / 60);
    }
    expect(hits.length).toBeGreaterThan(0);
  });

  it('leaves a lead wider than the assist to the pilot: the bolts go down the nose', () => {
    const c = createSortieCombat('tieadvanced');
    // (120 m/s across at 800 m: about 6° of lead)
    const battle = battleWith({ id: 'x', at: [0, -0.8, -800], velocity: [120, 0, 0], radius: 4, hull: 999 });
    run(c, { fighter: flier({ speed: 0 }), battle, input: { fire: true } }, 1 / 60);
    expect(c.bolts[0].velocity[0]).toBe(0);
  });

  it('fires the Interceptor’s four guns a pair at a time', () => {
    const c = createSortieCombat('tieinterceptor');
    const battle = battleWith();
    run(c, { fighter: flier(), battle, input: { fire: true } }, 0.15);
    expect(c.bolts.slice(0, 4).map((b) => b.gun)).toEqual([0, 1, 2, 3]);
  });
});

describe('the craft’s shields and hull', () => {
  it('takes a hit on its shields, then its hull, and brings the shields back after a wait', () => {
    const c = createSortieCombat('tieadvanced');
    expect(damageCraft(c, 60)).toEqual({ shield: true, dead: false });
    expect(c.shields).toBe(40);
    expect(c.hull).toBe(140);
    damageCraft(c, 70);
    expect(c.shields).toBe(0);
    expect(c.hull).toBe(110);
    const battle = battleWith();
    run(c, { fighter: flier(), battle, input: {} }, 3);
    expect(c.shields).toBe(0);
    run(c, { fighter: flier(), battle, input: {} }, 1.5);
    // 3.5 s waited, then 8 a second for the last second
    expect(c.shields).toBeCloseTo(8, 0);
    damageCraft(c, 500);
    expect(c.dead).toBe(true);
    expect(c.hull).toBe(0);
    expect(run(c, { fighter: flier(), battle, input: { fire: true } }, 0.5).filter((e) => e.type === 'shot')).toHaveLength(0);
  });

  it('gives a TIE/ln nothing between a hit and its hull', () => {
    const c = createSortieCombat('tie');
    expect(damageCraft(c, 10)).toEqual({ shield: false, dead: false });
    expect(c.hull).toBe(75);
  });
});

describe('targeting', () => {
  const fighter = flier();
  it('acquires the foe nearest the nose rather than merely the nearest', () => {
    const battle = battleWith({ id: 'abeam', at: [400, 0, 0] }, { id: 'ahead', at: [0, 0, -700] }, { id: 'astern', at: [0, 0, 300] });
    expect(pickBestTarget(fighter, battle.foes).id).toBe('ahead');
    const c = createSortieCombat('tie');
    stepSortieCombat(c, { fighter, battle, input: {}, dt: 0.016 });
    expect(c.target).toBe('ahead');
    expect(pickBestTarget(fighter, [])).toBeNull();
  });

  it('cycles out from the nearest and round again with T', () => {
    const battle = battleWith({ id: 'far', at: [0, 0, -900] }, { id: 'near', at: [0, 0, -100] }, { id: 'mid', at: [0, 0, -400] });
    const c = createSortieCombat('tie');
    expect(cycleTarget(c, fighter, battle)).toBe('near');
    expect(cycleTarget(c, fighter, battle)).toBe('mid');
    stepSortieCombat(c, { fighter, battle, input: { cycleTarget: true }, dt: 0.016 });
    expect(c.target).toBe('far');
    expect(cycleTarget(c, fighter, battle)).toBe('near');
    expect(cycleTarget(c, fighter, battleWith())).toBeNull();
  });
});

describe('proton torpedoes', () => {
  it('locks over 1.4 s while the target holds in the cone, and loses it off the nose', () => {
    const c = createSortieCombat('tieadvanced');
    const fighter = flier();
    const battle = battleWith({ id: 'cap', small: false, at: [0, 0, -1500], radius: 80, hull: 1000 });
    cycleTarget(c, fighter, battle);
    stepLockOn(c, fighter, battle, 1);
    // lasers selected: no lock
    expect(c.lock.progress).toBe(0);
    expect(cycleWeapon(c)).toBe('torpedoes');
    stepLockOn(c, fighter, battle, 1);
    expect(c.lock.locked).toBe(false);
    stepLockOn(c, fighter, battle, 0.45);
    expect(c.lock.locked).toBe(true);
    // turned away: it slips
    stepLockOn(c, flier({ yaw: Math.PI / 2 }), battle, 0.2);
    expect(c.lock.locked).toBe(false);
    expect(c.lock.progress).toBeLessThan(1);
  });

  it('will not fire without a lock, a TIE/ln never', () => {
    const c = createSortieCombat('tieadvanced');
    expect(fireTorpedo(c, flier())).toBeNull();
    const tie = createSortieCombat('tie');
    expect(tie.weapons).toEqual(['lasers']);
    expect(cycleWeapon(tie)).toBe('lasers');
  });

  it('homes onto a moving capital, goes off through its shields and splashes a fighter beside it', () => {
    const c = createSortieCombat('tieadvanced');
    const fighter = flier({ speed: 0 });
    const battle = battleWith(
      { id: 'cap', small: false, at: [0, 0, -1200], velocity: [60, 0, 0], radius: 60, hull: 200, shields: 500 },
      { id: 'escort', at: [70, 0, -1150], velocity: [60, 0, 0], radius: 5, hull: 20 },
    );
    c.target = 'cap';
    cycleWeapon(c);
    run(c, { fighter, battle, input: {} }, 1.5);
    expect(c.lock.locked).toBe(true);
    const events = run(c, { fighter, battle, input: { fire: true } }, 0.05);
    expect(events.some((e) => e.type === 'torpedo-away')).toBe(true);
    expect(c.torpedoes).toBe(7);
    const later = run(c, { fighter, battle, input: {} }, 4);
    const capital = battle.foes.find((f) => f.id === 'cap');
    // the warhead went through 500 shields to the hull, which the lasers could not have done
    expect(capital.shields).toBe(500);
    expect(capital.hull).toBe(60);
    // the escort, inside the splash, took a share of it (or went down to it)
    const escort = battle.foes.find((f) => f.id === 'escort');
    expect(!escort || escort.hull < 20).toBe(true);
    expect(later.some((e) => e.type === 'hit' && e.weapon === 'torpedo' && e.foe.id === 'cap')).toBe(true);
    expect(c.torps).toHaveLength(0);
  });

  it('kills a capital with torpedoes and scores it as one', () => {
    const c = createSortieCombat('tieadvanced');
    const battle = battleWith({ id: 'cap', small: false, at: [0, 0, -600], radius: 40, hull: 100 });
    c.target = 'cap';
    c.lock = { target: 'cap', progress: 1, locked: true };
    c.weapon = 'torpedoes';
    expect(fireTorpedo(c, flier({ speed: 0 }))).not.toBeNull();
    const events = stepTorpedoes(c, battle, 0.5);
    stepTorpedoes(c, battle, 0.5, events);
    expect(events.find((e) => e.type === 'kill')?.foe.id).toBe('cap');
    expect(c.kills).toEqual({ fighters: 0, capitals: 1, total: 1 });
    expect(c.score).toBe(SCORE.capital);
  });

  it('flies straight and burns out when its target is gone', () => {
    const c = createSortieCombat('tieadvanced');
    c.lock = { target: 'ghost', progress: 1, locked: true };
    fireTorpedo(c, flier({ speed: 0 }));
    const events = [];
    for (let i = 0; i < 100; i++) stepTorpedoes(c, battleWith(), 0.1, events);
    expect(events.some((e) => e.type === 'spent')).toBe(true);
    expect(c.torps).toHaveLength(0);
  });
});

describe('the way home and the view', () => {
  const pose = { at: [1000, 0, 0], yaw: 0.4, pitch: 0 };
  it('lets the tractor take the fighter only near the bay’s mouth', () => {
    const mouth = fromShip(pose, MOUTH.at);
    expect(canTractorRecover(flier({ at: [mouth[0], mouth[1] - 500, mouth[2]] }), pose)).toBe(true);
    expect(canTractorRecover(flier({ at: [mouth[0], mouth[1] - 1000, mouth[2]] }), pose)).toBe(false);
    expect(canTractorRecover(flier({ at: [mouth[0], mouth[1] - 1000, mouth[2]] }), pose, 1200)).toBe(true);
    expect(canTractorRecover(null, pose)).toBe(false);
  });

  it('toggles between the chase view and the cockpit', () => {
    const c = createSortieCombat('tie');
    expect(c.viewMode).toBe('chase');
    expect(toggleView(c)).toBe('cockpit');
    stepSortieCombat(c, { fighter: flier(), battle: battleWith(), input: { toggleView: true }, dt: 0.016 });
    expect(c.viewMode).toBe('chase');
  });
});

describe('the HUD’s reading', () => {
  it('puts a point straight ahead in the middle, and one behind off the screen', () => {
    const view = { at: [0, 0, 0], yaw: 0, pitch: 0, fov: Math.PI / 2, aspect: 1 };
    expect(screenOf([0, 0, -100], view)).toMatchObject({ x: 0, y: 0, front: true });
    const edge = screenOf([100, 0, -100], view);
    expect(edge.x).toBeCloseTo(1, 9);
    expect(screenOf([0, 0, 100], view).front).toBe(false);
    // rolled a quarter turn: a point above the nose shows to the side
    const rolled = screenOf([0, 50, -100], { ...view, roll: Math.PI / 2 });
    expect(rolled.x).toBeCloseTo(0.5, 9);
    expect(rolled.y).toBeCloseTo(0, 9);
  });

  it('reads the craft, its target, the lead pip, the lock, the kills and the tractor’s cue', () => {
    const c = createSortieCombat('tieadvanced');
    const fighter = flier();
    const battle = battleWith({ id: 'a', kind: 'tiefighter', at: [0, 0, -800], velocity: [100, 0, 0], hull: 30, shields: 10 });
    const pose = { at: [0, 0, 0], yaw: 0, pitch: 0 };
    stepSortieCombat(c, { fighter, battle, input: {}, dt: 0.016, shipPose: pose });
    const hud = sortieHudSnapshot(c, fighter, battle);
    expect(hud).toMatchObject({ craft: 'tieadvanced', name: 'TIE Advanced x1', viewMode: 'chase', weapon: 'lasers', dead: false });
    expect(hud.hull).toEqual({ value: 140, max: 140 });
    expect(hud.shields).toEqual({ value: 100, max: 100 });
    expect(hud.torpedoes).toEqual({ count: 8, max: 8 });
    expect(hud.target).toMatchObject({ id: 'a', kind: 'tiefighter', small: true, hull: { value: 30, max: 30 }, shields: { value: 10, max: 10 } });
    expect(hud.target.distance).toBeCloseTo(800, 0);
    const expected = leadPosition(fighter.at, CRAFT_SPECS.tieadvanced.laser.speed, battle.foes[0].at, [100, 0, 0], velocityOfFighter(fighter));
    expect(hud.target.lead).toEqual(expected);
    expect(hud.target.pip.front).toBe(true);
    expect(hud.target.pip.x).toBeGreaterThan(0);
    expect(hud.kills).toEqual({ fighters: 0, capitals: 0, total: 0 });
    expect(hud.tractor.ready).toBe(true);
    // a reading, not a handle: changing it changes nothing
    hud.kills.total = 9;
    expect(c.kills.total).toBe(0);
  });

  it('reads no target and no tractor’s cue when there are none', () => {
    const c = createSortieCombat('tie');
    const hud = sortieHudSnapshot(c, flier(), battleWith());
    expect(hud.target).toBeNull();
    expect(hud.tractor).toBeNull();
    expect(hud.torpedoes).toEqual({ count: 0, max: 0 });
  });
});
