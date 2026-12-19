import { afterEach, describe, expect, it } from 'vitest';
import { release } from '../../../lib/capital/flown';
import { addFriend, createBattle } from './battle';
import { POSE, dist, WINGS, fleet, wing, shipState, dead, run } from './fixtures/rts';
import { ABILITIES, abilityResult, actionMeans, createRtsState, FLANK, issueOrder, MANEUVER_ORDER, MANEUVERS, nextWave, pickMeans, POWER_MODES, POWER_ORDER, RTS_ACTIONS, SCORE, selectUnit, stepRts, SUBSYSTEMS, subsystemsOn, takeAbilities, WAVES, WAYPOINT, WING_IDS, wingOf, wingsOf } from './rtsRules';

afterEach(() => release('destroyer'));

describe('the tables the plot commands by', () => {
  it('route the reactor as the brief says', () => {
    expect(POWER_ORDER).toEqual(['balanced', 'weapons', 'shields', 'engines']);
    expect(POWER_MODES.balanced).toMatchObject({ fireRate: 1, heavyRecharge: 1, shieldRegen: 1, speed: 1, turn: 1 });
    expect(POWER_MODES.weapons).toMatchObject({ fireRate: 1.35, heavyRecharge: 1.2, shieldRegen: 0.8, speed: 1, turn: 1 });
    expect(POWER_MODES.shields).toMatchObject({ fireRate: 1, shieldRegen: 1.5, speed: 0.85 });
    expect(POWER_MODES.engines).toMatchObject({ fireRate: 0.85, speed: 1.45, turn: 1.45 });
  });

  it('name the manoeuvres, the subsystems, the wings, the abilities and the hands’ actions', () => {
    expect(MANEUVER_ORDER).toEqual(['broadside', 'advance', 'hold', 'evasive']);
    expect(MANEUVER_ORDER.filter((m) => MANEUVERS[m].accuracy !== 1)).toEqual(['evasive']);
    expect(MANEUVERS.evasive.accuracy).toBe(0.75);
    // a subsystem is what battle.js has to lay on: her whole hull, her guns; her shield generator and her drive are not parts of hers yet
    expect(Object.fromEntries(Object.entries(SUBSYSTEMS).map(([id, s]) => [id, s.lays]))).toEqual({ hull: 'ship', shields: null, turrets: 'guns', engines: null });
    expect(WING_IDS).toEqual(['fighters', 'interceptors', 'bombers']);
    expect(ABILITIES).toEqual({ broadside: 'attack', ionBarrage: 'attack', tractor: 'attack', fighters: 'launch', interceptors: 'launch', bombers: 'launch' });
    for (const t of [POWER_MODES, MANEUVERS, SUBSYSTEMS, ABILITIES, WAVES, RTS_ACTIONS]) expect(Object.isFrozen(t)).toBe(true);
    // an action is an id and its name: the keys are the hands’ table’s (src/lib/input/actions.js), never written here
    expect(RTS_ACTIONS.map((a) => a.id)).toEqual(['unitNext', 'unitLast', 'order', 'recall', 'flank', 'maneuver', 'subsystem']);
    for (const a of RTS_ACTIONS) expect(Object.keys(a)).toEqual(['id', 'name', 'kind']);
  });
});

describe('a new plot', () => {
  it('begins on its wave, with nothing chosen and the wings it is handed', () => {
    expect(createRtsState()).toMatchObject({ wave: 1, status: 'active', elapsed: 0, score: 0, kills: { fighters: 0, capitals: 0 }, selected: null, focus: null, power: 'balanced', maneuver: 'hold', wings: { fighters: null, interceptors: null, bombers: null } });
    expect(createRtsState({ wave: 4 }).wave).toBe(4);
    expect(Object.keys(createRtsState({ wings: { gunboats: { kind: 'gunboat' } } }).wings)).toEqual(['gunboats']);
  });

  it('knows a friend’s wing by what its launch wrote on it, or by the launch that sent it', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = createBattle();
    wing(battle, 'bombers', 2);
    // (main’s friends carry no wing: the launch event names them, and its kind says whose they are)
    const ties = [1, 2, 3].map((i) => addFriend(battle, { id: `tie-${i}`, kind: 'tie', at: [0, 0, 0], target: null }));
    const stray = addFriend(battle, { id: 'stray', kind: 'tieadvanced', at: [0, 0, 0], target: null });
    expect(wingOf(rts, ties[0])).toBe(null);
    stepRts(rts, { battle, dt: 0.05, events: [{ type: 'launch', kind: 'tie', count: 3, fighters: ties.map((f) => f.id) }] });
    expect(ties.map((f) => wingOf(rts, f))).toEqual(['fighters', 'fighters', 'fighters']);
    expect(wingOf(rts, battle.friends[0])).toBe('bombers');
    expect(wingOf(rts, stray)).toBe(null);
    const w = wingsOf(rts, battle);
    expect([w.fighters.length, w.interceptors.length, w.bombers.length]).toEqual([3, 0, 2]);
    expect(w.fighters[0]).toBe(ties[0]);
  });
});

describe('choosing a unit', () => {
  it('takes a foe, a wing or the flagship, and nothing else', () => {
    const rts = createRtsState();
    expect(selectUnit(rts, { type: 'foe', id: 'moncal-1' })).toEqual({ ok: true, why: null });
    expect(rts.selected).toEqual({ type: 'foe', id: 'moncal-1' });
    expect(selectUnit(rts, { type: 'wing', id: 'bombers' }).ok).toBe(true);
    expect(selectUnit(rts, { type: 'flagship' }).ok).toBe(true);
    expect(rts.selected).toEqual({ type: 'flagship', id: 'flagship' });
    expect(selectUnit(rts, { type: 'wing', id: 'gunboats' })).toEqual({ ok: false, why: 'wing' });
    expect(selectUnit(rts, { type: 'planet', id: 'x' })).toEqual({ ok: false, why: 'type' });
    expect(selectUnit(rts, { type: 'foe' })).toEqual({ ok: false, why: 'target' });
    expect(rts.selected.type).toBe('flagship');
    selectUnit(rts, null);
    expect(rts.selected).toBe(null);
  });

  it('lets go of a foe that is destroyed', () => {
    const rts = createRtsState();
    const battle = fleet();
    selectUnit(rts, { type: 'foe', id: 'corvette-2' });
    stepRts(rts, { battle, dt: 0.05 });
    expect(rts.selected).not.toBe(null);
    stepRts(rts, { battle, dt: 0.05, events: [dead(battle, 'corvette-2')] });
    expect(rts.selected).toBe(null);
  });

  it('gives one press on the plot its meaning: a choice, or the chosen unit’s order', () => {
    const rts = createRtsState();
    const foe = { kind: 'foe', id: 'moncal-1' };
    const grid = { kind: 'grid', id: null, shipAt: [100, 0, -200] };
    // nothing chosen: a press chooses; a second press on the chosen ship lays the guns on her
    expect(pickMeans(rts, foe)).toEqual({ unit: { type: 'foe', id: 'moncal-1' } });
    expect(pickMeans(rts, grid)).toEqual({ unit: null });
    selectUnit(rts, { type: 'foe', id: 'moncal-1' });
    expect(pickMeans(rts, foe)).toEqual({ order: { type: 'focus', foeId: 'moncal-1', subsystem: 'hull' } });
    expect(pickMeans(rts, { kind: 'foe', id: 'corvette-2' })).toEqual({ unit: { type: 'foe', id: 'corvette-2' } });
    expect(pickMeans(rts, { kind: 'flagship', id: 'flagship' })).toEqual({ unit: { type: 'flagship', id: 'flagship' } });
    selectUnit(rts, { type: 'flagship' });
    expect(pickMeans(rts, foe)).toEqual({ order: { type: 'focus', foeId: 'moncal-1', subsystem: 'hull' } });
    // a wing chosen: the same press is its order
    expect(pickMeans(rts, { kind: 'wing', id: 'bombers' })).toEqual({ unit: { type: 'wing', id: 'bombers' } });
    selectUnit(rts, { type: 'wing', id: 'bombers' });
    expect(pickMeans(rts, foe)).toEqual({ order: { type: 'wing-attack', wingId: 'bombers', targetId: 'moncal-1' } });
    expect(pickMeans(rts, grid)).toEqual({ order: { type: 'wing-move', wingId: 'bombers', at: [100, 0, -200] } });
    expect(pickMeans(rts, { kind: 'flagship', id: 'flagship' })).toEqual({ order: { type: 'wing-escort', wingId: 'bombers' } });
    expect(pickMeans(rts, { kind: 'wing', id: 'fighters' })).toEqual({ unit: { type: 'wing', id: 'fighters' } });
    expect(pickMeans(rts, null)).toBe(null);
  });

  it('gives every order without a pointer: the hands’ actions on the helm’s own target', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = fleet();
    wing(battle, 'bombers', 3);
    wing(battle, 'fighters', 2);
    const ship = shipState({ target: 'moncal-1' });
    const ctx = { battle, ship, shipPose: POSE };
    // the units in turn: the flagship, then each wing that is out
    const seen = [];
    for (let i = 0; i < 4; i++) {
      const m = actionMeans(rts, 'unitNext', ctx);
      selectUnit(rts, m.unit);
      seen.push(m.unit.id);
    }
    expect(seen).toEqual(['flagship', 'fighters', 'bombers', 'flagship']);
    expect(actionMeans(rts, 'unitLast', ctx)).toEqual({ unit: { type: 'wing', id: 'bombers' } });
    // the order: the flagship’s guns, or the chosen wing, at the ship’s target
    expect(actionMeans(rts, 'order', ctx)).toEqual({ order: { type: 'focus', foeId: 'moncal-1', subsystem: 'hull' } });
    expect(actionMeans(rts, 'recall', ctx)).toBe(null);
    selectUnit(rts, { type: 'wing', id: 'bombers' });
    expect(actionMeans(rts, 'order', ctx)).toEqual({ order: { type: 'wing-attack', wingId: 'bombers', targetId: 'moncal-1' } });
    expect(actionMeans(rts, 'recall', ctx)).toEqual({ order: { type: 'wing-escort', wingId: 'bombers' } });
    expect(actionMeans(rts, 'order', { ...ctx, ship: shipState() })).toBe(null);
    // a flank: the wing’s waypoint stepped round the target, FLANK.off from her, in the ship’s frame
    const first = actionMeans(rts, 'flank', ctx).order;
    expect(first).toMatchObject({ type: 'wing-move', wingId: 'bombers', flank: 0 });
    expect(dist(first.at, [5000, 0, 0])).toBeCloseTo(FLANK.off, 6);
    issueOrder(rts, first, { battle });
    const second = actionMeans(rts, 'flank', ctx).order;
    expect(second.flank).toBe(1);
    expect(dist(second.at, first.at)).toBeGreaterThan(FLANK.off);
    expect(actionMeans(rts, 'flank', { ...ctx, ship: shipState() })).toBe(null);
    // the manoeuvres in turn, and the subsystems she can be laid on
    expect(actionMeans(rts, 'maneuver', ctx)).toEqual({ order: { type: 'maneuver', mode: 'evasive' } });
    issueOrder(rts, { type: 'focus', foeId: 'moncal-1' }, { battle });
    expect(actionMeans(rts, 'subsystem', ctx)).toEqual({ order: { type: 'focus', foeId: 'moncal-1', subsystem: 'turrets' } });
    expect(actionMeans(rts, 'warp', ctx)).toBe(null);
  });
});

describe('an order given', () => {
  it('lays the guns on a ship, or on her guns, and says why not', () => {
    const rts = createRtsState();
    const battle = fleet();
    expect(subsystemsOn(battle.foes[0])).toEqual(['hull', 'turrets']);
    expect(subsystemsOn(battle.foes[1])).toEqual(['hull']);
    expect(issueOrder(rts, { type: 'focus', foeId: 'moncal-1', subsystem: 'turrets' }, { battle })).toEqual({ ok: true, why: null });
    expect(rts.focus).toEqual({ foeId: 'moncal-1', subsystem: 'turrets' });
    expect(issueOrder(rts, { type: 'focus', foeId: 'corvette-2' }, { battle }).ok).toBe(true);
    expect(rts.focus).toEqual({ foeId: 'corvette-2', subsystem: 'hull' });
    expect(issueOrder(rts, { type: 'focus', foeId: 'moncal-1', subsystem: 'bridge' }, { battle })).toEqual({ ok: false, why: 'subsystem' });
    expect(issueOrder(rts, { type: 'focus', foeId: 'nobody' }, { battle })).toEqual({ ok: false, why: 'target' });
    expect(issueOrder(rts, { type: 'focus', foeId: 'xwing-f1' }, { battle })).toEqual({ ok: false, why: 'size' });
    // (nothing of hers to lay on: the corvette has no gun of her own, and no foe has a shield generator or a drive in battle.js)
    expect(issueOrder(rts, { type: 'focus', foeId: 'corvette-2', subsystem: 'turrets' }, { battle })).toEqual({ ok: false, why: 'parts' });
    expect(issueOrder(rts, { type: 'focus', foeId: 'moncal-1', subsystem: 'engines' }, { battle })).toEqual({ ok: false, why: 'parts' });
    expect(issueOrder(rts, { type: 'focus', foeId: 'moncal-1', subsystem: 'shields' })).toEqual({ ok: false, why: 'parts' });
    expect(rts.focus.foeId).toBe('corvette-2');
    expect(rts.last).toEqual({ type: 'focus', ok: false, why: 'parts' });
    expect(issueOrder(rts, { type: 'focus', foeId: null }).ok).toBe(true);
    expect(rts.focus).toBe(null);
  });

  it('refuses a wing that is not out, a target that is gone and a waypoint that is no place', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = fleet();
    expect(issueOrder(rts, { type: 'wing-attack', wingId: 'bombers', targetId: 'moncal-1' }, { battle })).toEqual({ ok: false, why: 'undeployed' });
    wing(battle, 'bombers', 3);
    expect(issueOrder(rts, { type: 'wing-attack', wingId: 'gunboats', targetId: 'moncal-1' }, { battle })).toEqual({ ok: false, why: 'wing' });
    expect(issueOrder(rts, { type: 'wing-attack', wingId: 'bombers', targetId: 'nobody' }, { battle })).toEqual({ ok: false, why: 'target' });
    expect(issueOrder(rts, { type: 'wing-move', wingId: 'bombers', at: [0, NaN, 0] }, { battle })).toEqual({ ok: false, why: 'at' });
    expect(issueOrder(rts, { type: 'wing-move', wingId: 'bombers', at: [1, 2] }, { battle })).toEqual({ ok: false, why: 'at' });
    expect(issueOrder(rts, { type: 'wing-escort', wingId: 'fighters' }, { battle })).toEqual({ ok: false, why: 'undeployed' });
    expect(rts.wings.bombers).toBe(null);
    expect(issueOrder(rts, { type: 'wing-attack', wingId: 'bombers', targetId: 'moncal-1' }, { battle }).ok).toBe(true);
    expect(rts.wings.bombers).toEqual({ type: 'attack', targetId: 'moncal-1' });
    expect(issueOrder(rts, { type: 'wing-move', wingId: 'bombers', at: [0, 0, -40000] }, { battle }).ok).toBe(true);
    // (a waypoint past the plot’s widest ring is brought in to it)
    expect(rts.wings.bombers).toMatchObject({ type: 'move', at: [0, 0, -WAYPOINT.far], arrived: false });
    expect(issueOrder(rts, { type: 'wing-escort', wingId: 'bombers' }, { battle }).ok).toBe(true);
    expect(rts.wings.bombers).toEqual({ type: 'escort' });
    expect(issueOrder(rts, { type: 'retreat' })).toEqual({ ok: false, why: 'type' });
    expect(issueOrder(rts, null)).toEqual({ ok: false, why: 'type' });
  });

  it('routes the reactor and sets the helm’s manoeuvre', () => {
    const rts = createRtsState();
    expect(issueOrder(rts, { type: 'power', mode: 'weapons' }).ok).toBe(true);
    expect(issueOrder(rts, { type: 'power', mode: 'cloak' })).toEqual({ ok: false, why: 'mode' });
    expect(rts.power).toBe('weapons');
    expect(issueOrder(rts, { type: 'maneuver', mode: 'evasive' }).ok).toBe(true);
    expect(issueOrder(rts, { type: 'maneuver', mode: 'ram' })).toEqual({ ok: false, why: 'mode' });
    expect(rts.maneuver).toBe('evasive');
  });

  it('hands an ability to the rule that owns it, and keeps its answer', () => {
    const rts = createRtsState();
    const asked = [];
    // (attackRules.js’s readyAttack and #3477’s orderWingLaunch, as Wave 2 hands them: their cooldowns, their refusals)
    const ctx = { attack: (id) => (asked.push(`attack ${id}`), id === 'tractor' ? { ok: false, why: 'cooldown' } : { ok: true, why: null }), launch: (id) => (asked.push(`launch ${id}`), { ok: true, why: null, count: 3 }) };
    expect(issueOrder(rts, { type: 'ability', id: 'deathray' }, ctx)).toEqual({ ok: false, why: 'unknown' });
    expect(issueOrder(rts, { type: 'ability', id: 'broadside' }, ctx)).toEqual({ ok: true, why: null });
    expect(issueOrder(rts, { type: 'ability', id: 'tractor' }, ctx)).toEqual({ ok: false, why: 'cooldown' });
    expect(rts.abilities.last).toEqual({ id: 'tractor', ok: false, why: 'cooldown' });
    expect(issueOrder(rts, { type: 'ability', id: 'bombers' }, ctx)).toEqual({ ok: true, why: null });
    expect(asked).toEqual(['attack broadside', 'attack tractor', 'launch bombers']);
    expect(takeAbilities(rts)).toEqual([]);
  });

  it('queues an ability for the scene where no rule is handed in, once', () => {
    const rts = createRtsState();
    expect(issueOrder(rts, { type: 'ability', id: 'bombers' }).ok).toBe(true);
    expect(issueOrder(rts, { type: 'ability', id: 'broadside' }).ok).toBe(true);
    expect(issueOrder(rts, { type: 'ability', id: 'broadside' })).toEqual({ ok: false, why: 'queued' });
    expect(takeAbilities(rts)).toEqual([{ id: 'bombers', kind: 'launch' }, { id: 'broadside', kind: 'attack' }]);
    expect(takeAbilities(rts)).toEqual([]);
    abilityResult(rts, 'broadside', { ok: false, why: 'heavy' });
    expect(rts.abilities.last).toEqual({ id: 'broadside', ok: false, why: 'heavy' });
    expect(issueOrder(rts, { type: 'ability', id: 'broadside' }).ok).toBe(true);
  });
});

describe('the engagement’s books', () => {
  it('count what the battle says is destroyed, once, and score it', () => {
    const rts = createRtsState();
    const battle = fleet();
    const first = dead(battle, 'xwing-f1');
    expect(stepRts(rts, { battle, dt: 0.05, events: [first] }).events).toEqual([{ type: 'kill', id: 'xwing-f1', kind: 'xwing', small: true, points: SCORE.fighter }]);
    // (the same event handed in again counts nothing; a hit is no kill)
    stepRts(rts, { battle, dt: 0.05, events: [first, { type: 'hit', foe: battle.foes[0] }] });
    expect(rts.kills).toEqual({ fighters: 1, capitals: 0 });
    stepRts(rts, { battle, dt: 0.05, events: [dead(battle, 'corvette-2')] });
    expect(rts).toMatchObject({ kills: { fighters: 1, capitals: 1 }, score: SCORE.fighter + 150 * SCORE.metre });
    // (a new battle is a new engagement: its ships are counted afresh, the tally kept)
    const next = fleet();
    stepRts(rts, { battle: next, dt: 0.05, events: [dead(next, 'corvette-2')] });
    expect(rts.kills).toEqual({ fighters: 1, capitals: 2 });
  });

  it('read the end off the fight’s own, and never call one themselves', () => {
    const rts = createRtsState();
    const battle = fleet();
    const ship = shipState();
    battle.foes = [];
    stepRts(rts, { battle, ship, dt: 0.05 });
    expect(rts.status).toBe('active');
    ship.end = { how: 'won', why: 'broken', t: 3 };
    expect(stepRts(rts, { battle, ship, dt: 0.05 }).events).toEqual([{ type: 'wave-clear', wave: 1, bonus: SCORE.wave }]);
    expect(rts).toMatchObject({ status: 'victory', score: SCORE.wave });
    expect(stepRts(rts, { battle, ship, dt: 0.05 }).events).toEqual([]);
    // (a new engagement takes the end off the ship: fight.js’s createFight)
    ship.end = null;
    stepRts(rts, { battle, ship, dt: 0.05 });
    expect(rts.status).toBe('active');
    ship.end = { how: 'broken-off', why: 'range', t: 9 };
    expect(stepRts(rts, { battle, ship, dt: 0.05 }).events).toEqual([]);
    expect(rts).toMatchObject({ status: 'broken-off', score: SCORE.wave });
  });

  it('keep time while the engagement is fought, and not after', () => {
    const rts = createRtsState();
    const battle = fleet();
    const ship = shipState();
    run(rts, battle, 2, { ship, battleToo: false });
    expect(rts.elapsed).toBeCloseTo(2, 6);
    ship.end = { how: 'won', why: 'struck', t: 2 };
    run(rts, battle, 2, { ship, battleToo: false });
    expect(rts.elapsed).toBeCloseTo(2, 6);
  });

  it('end with the flagship: no order is taken, and the wings are their own', () => {
    const rts = createRtsState({ wings: WINGS });
    const battle = fleet();
    const ties = wing(battle, 'fighters', 1);
    issueOrder(rts, { type: 'wing-escort', wingId: 'fighters' }, { battle });
    stepRts(rts, { battle, shipPose: POSE, dt: 0.05 });
    expect(ties[0].role).toBe(null);
    const { events, orders } = stepRts(rts, { battle, ship: shipState({ end: { how: 'lost', why: 'sections', t: 9 } }), shipPose: POSE, dt: 0.05 });
    expect(events).toEqual([{ type: 'defeat', why: 'sections' }]);
    expect(orders).toEqual([]);
    expect(rts).toMatchObject({ status: 'defeat', wings: { fighters: null } });
    expect([ties[0].role, 'plot' in ties[0]]).toEqual(['escort', false]);
    expect(issueOrder(rts, { type: 'power', mode: 'shields' })).toEqual({ ok: false, why: 'lost' });
    expect(nextWave(rts, POSE)).toBe(null);
  });
});
