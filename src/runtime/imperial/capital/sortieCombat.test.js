import { describe, expect, it } from 'vitest';
import { ORDNANCE } from '../../../lib/combat/flight/ordnance';
import { LEVELS } from '../../../lib/npc/pressure';
import { CRAFT } from '../hangarCraft';
import { BOLTS, FRIEND, addFoe, createBattle, stepBattle } from './battle';
import { STRENGTH, lineFrom } from './foeLine';
import {
  ARMS, FIGHTER_DPS, SCALE, SCORE, burstOn, canTractorRecover, createSortieCombat, cycleTarget, cycleWeapon, damageCraft, fireTorpedo,
  leadPosition, pickBestTarget, sortieHudSnapshot, stepLockOn, stepSortieCombat, stepTorpedoes, takeFire, toggleView,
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
const flown = (battle) => battle.bolts.filter((b) => b.by === 'fighter');
const dps = (kind) => (ARMS[kind].laser.damage * ARMS[kind].laser.linked) / ARMS[kind].laser.every;
// the battle's own foes, laid out by foeLine.js from its STRENGTH: a 150 m corvette and a 1,200 m cruiser
const [corvette, cruiser] = lineFrom({ ships: [{ kind: 'corvette', metres: 150 }, { kind: 'cruiser', metres: 1200 }] });

describe('the craft on the battle’s scale', () => {
  it('reads the battle’s own numbers: a friend fighter’s 7.5 a second, a heavy bolt’s 40', () => {
    expect(FIGHTER_DPS).toBe(BOLTS.fighter.damage / FRIEND.every);
    expect(FIGHTER_DPS).toBe(7.5);
    expect(BOLTS.heavy.damage).toBe(40);
  });

  it('keeps every ratio in one table, by the craft table’s ids and names', () => {
    expect(SCALE).toEqual({
      guns: { tie: 2, interceptor: 2.5, tieadvanced: 3 },
      torpedo: 2,
      hull: { tie: 8, interceptor: 8, tieadvanced: 10 },
      shields: { tie: 0, interceptor: 0, tieadvanced: 8 },
    });
    expect(Object.keys(ARMS).sort()).toEqual(Object.keys(CRAFT).sort());
    for (const kind of Object.keys(ARMS)) expect(ARMS[kind].name).toBe(CRAFT[kind].name);
    expect(() => createSortieCombat('tieinterceptor')).toThrow();
    expect(() => createSortieCombat('xwing')).toThrow();
  });

  it('gives the guns 2, 2.5 and 3 times a friend fighter’s fire, a fighter’s bolt at a time', () => {
    expect(dps('tie')).toBeCloseTo(15, 9);
    expect(dps('interceptor')).toBeCloseTo(18.75, 9);
    expect(dps('tieadvanced')).toBeCloseTo(22.5, 9);
    for (const kind of Object.keys(ARMS)) {
      expect(ARMS[kind].laser.damage).toBe(BOLTS.fighter.damage);
      expect(ARMS[kind].laser.speed).toBe(BOLTS.fighter.speed);
    }
    expect(ARMS.interceptor.laser.guns).toHaveLength(4);
  });

  it('makes a torpedo two heavy bolts, the Advanced’s alone, eight of them', () => {
    expect(ARMS.tieadvanced.torpedo.damage).toBe(80);
    expect(ARMS.tieadvanced.torpedo.count).toBe(8);
    expect(ARMS.tie.torpedo).toBeNull();
    expect(ARMS.interceptor.torpedo).toBeNull();
  });

  it('gives each craft a hull of so many fighter-bolt hits, and the Advanced shields', () => {
    expect([ARMS.tie.hull, ARMS.tie.shields]).toEqual([24, 0]);
    expect([ARMS.interceptor.hull, ARMS.interceptor.shields]).toEqual([24, 0]);
    expect([ARMS.tieadvanced.hull, ARMS.tieadvanced.shields]).toEqual([30, 24]);
  });

  it('downs an enemy fighter in two bolts, a corvette in seconds of held fire, a cruiser in most of a minute', () => {
    expect(STRENGTH.fighter / BOLTS.fighter.damage).toBe(2);
    expect([corvette.hull, corvette.shields]).toEqual([75, 45]);
    expect([cruiser.hull, cruiser.shields]).toEqual([600, 360]);
    const seconds = (foe, kind) => (foe.hull + foe.shields) / dps(kind);
    expect(seconds(corvette, 'tie')).toBeCloseTo(8, 6);
    expect(seconds(corvette, 'tieadvanced')).toBeCloseTo(5.33, 2);
    expect(seconds(cruiser, 'tieadvanced')).toBeCloseTo(42.7, 1);
  });

  it('breaks a corvette with two torpedoes, and puts none through a cruiser’s standing shields', () => {
    const dmg = ARMS.tieadvanced.torpedo.damage;
    let foe = { hull: corvette.hull, shields: corvette.shields }, n = 0;
    while (foe.hull > 0) foe = burstOn(foe, dmg), n++;
    expect(n).toBe(2);
    const first = burstOn(cruiser, dmg);
    expect(first).toEqual({ shields: 280, hull: 600, through: 0 });
    // the warhead read, the foe untouched
    expect(cruiser.shields).toBe(360);
  });

  // The foes' fire through the hit budget (pressure.js, normal: aim settles in 1.5 s, then a hit each 1.2 s,
  // halved flying straight, doubled jinking): a squadron of six, every one of them firing every frame.
  const downed = (kind, own) => {
    const c = createSortieCombat(kind);
    const fighter = flier(own), battle = battleWith();
    for (let i = 0; i < 60 * 60; i++) {
      stepSortieCombat(c, { fighter, battle, dt: 1 / 60 });
      for (let k = 1; k <= 6; k++) takeFire(c, { by: `tie-f${k}` });
      if (c.dead) return c.time;
    }
    return Infinity;
  };
  it('takes a squadron’s fire as the hit budget allows: seconds to down the craft', () => {
    const { settle, base } = LEVELS.normal;
    // a steady turn: neither straight nor jinking, the base wait
    const tie = downed('tie', { yawRate: 0.3 });
    expect(tie).toBeGreaterThan(settle + 7 * base - 0.05);
    expect(tie).toBeLessThan(settle + 7 * base + 0.2);
    // the Advanced takes 8 hits on its shields and 10 on its hull, and the shields never come back between
    const adv = downed('tieadvanced', { yawRate: 0.3 });
    expect(adv).toBeGreaterThan(settle + 17 * base - 0.05);
    expect(adv).toBeLessThan(settle + 17 * base + 0.4);
    // flown straight it goes down sooner; jinking, it lasts twice as long
    expect(downed('tie', {})).toBeLessThan(tie);
    const jinking = downed('tie', { yawRate: 1.2 });
    expect(jinking).toBeGreaterThan(settle + 7 * base * 2 - 0.05);
    expect(jinking).toBeLessThan(settle + 7 * base * 2 + 0.2);
  });
});

describe('one battle: the guns fire the battle’s own bolts', () => {
  it('spawns each shot into the battle as a fighter’s bolt, attributed to the flown fighter', () => {
    const c = createSortieCombat('tieadvanced');
    const battle = battleWith();
    run(c, { fighter: flier(), battle, input: { fire: true } }, 1 / 60);
    expect(battle.bolts).toHaveLength(1);
    const [b] = battle.bolts;
    expect(b).toMatchObject({ kind: 'fighter', by: 'fighter', damage: BOLTS.fighter.damage, born: battle.time });
    expect(c.bolts).toBeUndefined();
  });

  it('fires at the craft’s own rate, however the frames fall', () => {
    const c = createSortieCombat('tie');
    const fighter = flier();
    const battle = battleWith();
    // a second of frames at 37 a second: a shot at once and one every 0.2 s after
    run(c, { fighter, battle, input: { fire: true } }, 1, 1 / 37);
    expect(flown(battle).length).toBe(Math.floor(1 / ARMS.tie.laser.every) + 1);
    // released, no shots stored up
    run(c, { fighter, battle, input: {} }, 2);
    battle.bolts = [];
    run(c, { fighter, battle, input: { fire: true } }, 0.05);
    expect(flown(battle).length).toBe(1);
  });

  it('never writes to the battle’s foes: the battle strikes its bolts and raises the kill itself', () => {
    const c = createSortieCombat('tie');
    const fighter = flier({ speed: 0 });
    const battle = battleWith({ id: 'a', kind: 'tiefighter', at: [0, -0.9, -300], hull: STRENGTH.fighter });
    const foe = battle.foes[0];
    const kills = [];
    for (let i = 0; i < 60; i++) {
      // the foes held read-only while this file steps: a write would throw
      const frozen = battle.foes;
      Object.freeze(frozen);
      for (const f of frozen) Object.freeze(f);
      stepSortieCombat(c, { fighter, battle, input: { fire: true }, dt: 1 / 60 });
      expect(battle.foes).toBe(frozen);
      battle.foes = frozen.map((f) => ({ ...f, at: [...f.at], velocity: [...f.velocity] }));
      kills.push(...stepBattle(battle, 1 / 60).filter((e) => e.type === 'kill'));
      if (kills.length) break;
    }
    expect(foe.hull).toBe(STRENGTH.fighter);
    expect(kills).toHaveLength(1);
    expect(kills[0].foe.id).toBe('a');
    expect(battle.foes).toHaveLength(0);
  });

  it('counts its hits and kills from the fight’s events, once a foe, and no one else’s', () => {
    const c = createSortieCombat('tie');
    const fighter = flier(), battle = battleWith();
    const ace = { id: 'ace', small: true }, ship = { id: 'cruiser-1', small: false };
    const events = [
      { type: 'hit', foe: ace, by: 'fighter' },
      { type: 'kill', foe: ace, by: 'fighter' },
      { type: 'kill', foe: ace, by: 'fighter' },
      { type: 'kill', foe: ship },
      { type: 'hit', foe: ship },
    ];
    stepSortieCombat(c, { fighter, battle, dt: 1 / 60, events });
    expect(c.hits).toBe(1);
    expect(c.kills).toEqual({ fighters: 1, capitals: 0, total: 1 });
    expect(c.score).toBe(SCORE.fighter);
    stepSortieCombat(c, { fighter, battle, dt: 1 / 60, events: [{ type: 'kill', foe: ship, by: 'fighter' }] });
    expect(c.kills).toEqual({ fighters: 1, capitals: 1, total: 2 });
    expect(c.score).toBe(SCORE.fighter + SCORE.capital);
  });
});

describe('the aim: targeting.js’s assist, by the hand that aims', () => {
  // (40 m/s across at 800 m: about 2.5° of lead at a fighter's bolt's 900 m/s)
  const crossing = (vx) => battleWith({ id: 'x', at: [0, -0.8, -800], velocity: [vx, 0, 0], radius: 4, hull: 999 });
  const firstBolt = (hand, vx) => {
    const c = createSortieCombat('tieadvanced', { hand });
    const battle = crossing(vx);
    run(c, { fighter: flier({ speed: 0 }), battle, input: { fire: true } }, 1 / 60);
    return battle.bolts[0];
  };

  it('bends a thumb’s shot onto a crossing target’s lead', () => {
    const b = firstBolt('touch', 40);
    const p = leadPosition([0, 0, 0], BOLTS.fighter.speed, [0, -0.8, -800], [40, 0, 0]);
    expect(b.velocity[0]).toBeGreaterThan(0);
    expect(Math.atan2(b.velocity[0], -b.velocity[2])).toBeCloseTo(Math.atan2(p[0], -p[2]), 2);
  });

  it('leaves a mouse’s shot, and any shot at a lead past the cone, down the nose', () => {
    expect(firstBolt('mouse', 60).velocity[0]).toBe(0); // (about 3.8°: past a mouse's 2.5° edge at 800 m)
    expect(firstBolt('touch', 250).velocity[0]).toBe(0);
  });

  it('fires the Interceptor’s four guns in turn', () => {
    const c = createSortieCombat('interceptor');
    const battle = battleWith();
    run(c, { fighter: flier(), battle, input: { fire: true } }, 0.5);
    expect(flown(battle).slice(0, 4).map((b) => b.gun)).toEqual([0, 1, 2, 3]);
  });
});

describe('the craft’s shields and hull', () => {
  it('takes a hit on its shields, then its hull, and brings the shields back after a wait', () => {
    const c = createSortieCombat('tieadvanced');
    expect(damageCraft(c, 18)).toEqual({ shield: true, dead: false });
    expect([c.shields, c.hull]).toEqual([6, 30]);
    damageCraft(c, 9);
    expect([c.shields, c.hull]).toEqual([0, 27]);
    const battle = battleWith();
    run(c, { fighter: flier(), battle, input: {} }, 3);
    expect(c.shields).toBe(0);
    run(c, { fighter: flier(), battle, input: {} }, 1.5);
    // 3.5 s waited, then a hit's worth every two seconds for the last second
    expect(c.shields).toBeCloseTo(1.5, 1);
    damageCraft(c, 100);
    expect(c.dead).toBe(true);
    expect(c.hull).toBe(0);
    run(c, { fighter: flier(), battle, input: { fire: true } }, 0.5);
    expect(battle.bolts).toHaveLength(0);
    expect(takeFire(c, { by: 'x' })).toEqual({ landed: false, shield: false, dead: true });
  });

  it('gives a TIE/ln nothing between a hit and its hull', () => {
    const c = createSortieCombat('tie');
    expect(damageCraft(c, 3)).toEqual({ shield: false, dead: false });
    expect(c.hull).toBe(21);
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

  it('cycles out from the nearest and round again', () => {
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
  it('locks by ordnance.js’s rule: 1.4 s in its cone, held through its grace, broken past it', () => {
    const c = createSortieCombat('tieadvanced');
    const fighter = flier();
    const battle = battleWith({ id: 'cap', small: false, at: [0, 0, -1500], radius: 80, hull: 1000 });
    cycleTarget(c, fighter, battle);
    stepLockOn(c, fighter, battle, 1);
    // lasers in hand: no lock
    expect(c.lock.state).toBe('none');
    expect(cycleWeapon(c)).toBe('torpedoes');
    stepLockOn(c, fighter, battle, 1);
    expect(c.lock.state).toBe('acquiring');
    stepLockOn(c, fighter, battle, 0.45);
    expect(c.lock.state).toBe('locked');
    // turned away: held through the grace, then broken
    const away = flier({ yaw: Math.PI / 2 });
    stepLockOn(c, away, battle, ORDNANCE.grace / 2);
    expect(c.lock.state).toBe('locked');
    stepLockOn(c, away, battle, ORDNANCE.grace);
    expect(c.lock.state).toBe('acquiring');
    expect(c.lock.fill).toBe(0);
  });

  it('counts a target beyond the torpedo’s reach as outside the cone', () => {
    const c = createSortieCombat('tieadvanced');
    const battle = battleWith({ id: 'cap', small: false, at: [0, 0, -(ARMS.tieadvanced.torpedo.range + 200)], radius: 80, hull: 1000 });
    c.target = 'cap';
    cycleWeapon(c);
    stepLockOn(c, flier(), battle, 2);
    expect(c.lock.state).toBe('acquiring');
    expect(c.lock.fill).toBe(0);
  });

  it('will not fire without a lock, a TIE/ln never', () => {
    const c = createSortieCombat('tieadvanced');
    expect(fireTorpedo(c, flier())).toBeNull();
    const tie = createSortieCombat('tie');
    expect(tie.weapons).toEqual(['lasers']);
    expect(cycleWeapon(tie)).toBe('lasers');
  });

  it('homes onto a moving capital inside stepBattle and splashes its escort', () => {
    const c = createSortieCombat('tieadvanced');
    const fighter = flier({ speed: 0 });
    const battle = battleWith(
      { id: 'cap', small: false, at: [0, 0, -1200], velocity: [60, 0, 0], radius: 60, hull: 200, shields: 500 },
      // escort sits within 90 m splash radius of the torpedo's proximity detonation on cap's forward rim
      { id: 'escort', at: [20, 0, -1135], velocity: [60, 0, 0], radius: 5, hull: 20 },
    );
    c.target = 'cap';
    cycleWeapon(c);
    run(c, { fighter, battle, input: {} }, 1.5);
    expect(c.lock.state).toBe('locked');
    const away = run(c, { fighter, battle, input: { fire: true } }, 0.05);
    expect(away.find((e) => e.type === 'torpedo-away')).toMatchObject({ by: 'fighter', to: 'cap' });
    expect(c.torpedoes).toBe(7);
    expect(battle.bolts.some((b) => b.kind === 'torpedo' && b.by === 'fighter')).toBe(true);
    const hits = [];
    for (let i = 0; i < 240 && !hits.length; i++) {
      stepSortieCombat(c, { fighter, battle, input: {}, dt: 1 / 60 });
      hits.push(...stepBattle(battle, 1 / 60).filter((e) => e.kind === 'torpedo'));
    }
    const direct = hits.find((e) => !e.splash);
    const splash = hits.find((e) => e.splash);
    expect(direct).toMatchObject({ type: 'hit', by: 'fighter', kind: 'torpedo' });
    expect(direct.foe.id).toBe('cap');
    expect(battle.foes.find((f) => f.id === 'cap')).toMatchObject({ hull: 200, shields: 420 });
    expect(splash).toBeDefined();
    expect(splash.foe.id).toBe('escort');
    expect(c.torps).toHaveLength(0);
  });

  it('flies straight and burns out when its target is gone', () => {
    const c = createSortieCombat('tieadvanced');
    const battle = battleWith({ id: 'ghost', small: false, at: [0, 0, -2000], radius: 40, hull: 100 });
    c.target = 'ghost';
    c.weapon = 'torpedoes';
    stepLockOn(c, flier(), battle, 2);
    expect(fireTorpedo(c, flier({ speed: 0 }))).not.toBeNull();
    const events = [];
    for (let i = 0; i < 100; i++) stepTorpedoes(c, battleWith(), 0.1, events);
    expect(events.some((e) => e.type === 'torpedo-spent')).toBe(true);
    expect(c.torps).toHaveLength(0);
  });
});

describe('the way home and the view', () => {
  const pose = { at: [1000, 0, 0], yaw: 0.4, pitch: 0 };
  it('lets the tractor take the fighter only near the bay’s mouth, and only while it works', () => {
    const mouth = fromShip(pose, MOUTH.at);
    const near = flier({ at: [mouth[0], mouth[1] - 500, mouth[2]] }), far = flier({ at: [mouth[0], mouth[1] - 1000, mouth[2]] });
    expect(canTractorRecover(near, pose, true)).toBe(true);
    expect(canTractorRecover(near, pose, false)).toBe(false);
    expect(canTractorRecover(far, pose, true)).toBe(false);
    expect(canTractorRecover(far, pose, true, 1200)).toBe(true);
    expect(canTractorRecover(null, pose, true)).toBe(false);
    const c = createSortieCombat('tie');
    stepSortieCombat(c, { fighter: near, battle: battleWith(), dt: 0.016, shipPose: pose });
    expect(c.tractor).toMatchObject({ ready: false, works: false });
    stepSortieCombat(c, { fighter: near, battle: battleWith(), dt: 0.016, shipPose: pose, tractorWorks: true });
    expect(c.tractor).toMatchObject({ ready: true, works: true });
    expect(c.tractor.distance).toBeCloseTo(500, 6);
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
  it('reads the craft, its target, the lead as a point in space, the lock, the kills and the tractor’s cue', () => {
    const c = createSortieCombat('tieadvanced');
    const fighter = flier();
    const battle = battleWith({ id: 'a', kind: 'tiefighter', at: [0, 0, -800], velocity: [100, 0, 0], hull: 6, shields: 0 });
    const pose = { at: [0, 0, 0], yaw: 0, pitch: 0 };
    stepSortieCombat(c, { fighter, battle, input: {}, dt: 0.016, shipPose: pose, tractorWorks: true });
    const hud = sortieHudSnapshot(c, fighter, battle);
    expect(hud).toMatchObject({ craft: 'tieadvanced', name: 'TIE Advanced x1', viewMode: 'chase', weapon: 'lasers', dead: false });
    expect(hud.hull).toEqual({ value: 30, max: 30 });
    expect(hud.shields).toEqual({ value: 24, max: 24 });
    expect(hud.torpedoes).toEqual({ count: 8, max: 8 });
    expect(hud.lock).toEqual({ target: null, state: 'none', progress: 0, locked: false });
    expect(hud.target).toMatchObject({ id: 'a', kind: 'tiefighter', small: true, hull: { value: 6, max: 6 }, shields: { value: 0, max: 0 } });
    expect(hud.target.distance).toBeCloseTo(800, 0);
    const expected = leadPosition(fighter.at, BOLTS.fighter.speed, battle.foes[0].at, [100, 0, 0], velocityOfFighter(fighter));
    expect(hud.target.lead).toEqual(expected);
    expect(hud.target.lead).toHaveLength(3);
    expect(hud.target.pip).toBeUndefined();
    expect(hud.kills).toEqual({ fighters: 0, capitals: 0, total: 0 });
    expect(hud.tractor.ready).toBe(true);
    // a reading, not a handle: changing it changes nothing
    hud.kills.total = 9;
    expect(c.kills.total).toBe(0);
    toggleView(c);
    expect(sortieHudSnapshot(c, fighter, battle).viewMode).toBe('cockpit');
  });

  it('reads no target and no tractor’s cue when there are none', () => {
    const c = createSortieCombat('tie');
    const hud = sortieHudSnapshot(c, flier(), battleWith());
    expect(hud.target).toBeNull();
    expect(hud.tractor).toBeNull();
    expect(hud.torpedoes).toEqual({ count: 0, max: 0 });
  });
});
