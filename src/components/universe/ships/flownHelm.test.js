import { afterEach, describe, expect, it } from 'vitest';
import { flown, release } from '../../../lib/capital/flown';
import { createWatch } from '../../../runtime/imperial/capital/watch';
import { createFlownHelm, destroyerShip, holdsOne } from './flownHelm';

const run = (helm, input, seconds, dt = 1 / 30) => {
  let out = null;
  for (let t = 0; t < seconds - 1e-9; t += dt) out = helm.drive(input, dt);
  return out;
};

afterEach(() => release('destroyer'));

describe('the map’s flown Star Destroyer holds the one ship', () => {
  it('is the Destroyer’s alone: no other hull is held', () => {
    expect(holdsOne('destroyer')).toBe(true);
    for (const kind of ['xwing', 'falcon', 'cruiser', undefined]) expect(holdsOne(kind), String(kind)).toBe(false);
  });

  it('makes her as the tour does, so whichever asks first makes the same ship', () => {
    const tour = createWatch().ship();
    release('destroyer');
    const map = createFlownHelm().holder.ship();
    expect(map).toEqual(tour);
    expect(destroyerShip()).toEqual(tour);
  });

  it('holds the same ship as the bridge: one holder for the hull', () => {
    const helm = createFlownHelm();
    expect(helm.holder).toBe(flown('destroyer'));
    expect(createWatch().holder).toBe(helm.holder);
  });

  it('gives her wheel and throttle as a course order, from the command station', () => {
    const helm = createFlownHelm();
    helm.drive({ turn: 0.5, climb: -0.25, throttle: 0.8 }, 1 / 30);
    const ship = helm.holder.ship();
    // (the map's turn is to the left positive; the helm's yaw is the map's −turn, as ship.js's stepTurns is given it)
    expect(ship.course).toEqual({ yaw: -0.5, pitch: -0.25, throttle: 0.8, strafe: 0, hover: 0 });
    expect(ship.last).toEqual({ type: 'course', by: 'player' });
  });

  it('a reverse on the map is no throttle to the helm: the map keeps its own reverse', () => {
    const helm = createFlownHelm();
    const out = helm.drive({ turn: 0, climb: 0, throttle: -1 }, 1 / 30);
    expect(helm.holder.ship().course.throttle).toBe(0);
    expect(out.throttle).toBe(-1);
  });

  it('turns at the ship’s own rates, built up over her true seconds', () => {
    const helm = createFlownHelm();
    const { timeToTurn, turnMax } = helm.holder.ship().helm;
    const half = run(helm, { turn: -1, climb: 0, throttle: 0 }, timeToTurn / 2);
    expect(half.motion.yawRate / turnMax).toBeCloseTo(0.5, 1);
    expect(half.motion).toBe(helm.holder.ship().motion);
    const full = run(helm, { turn: -1, climb: 1, throttle: 0 }, timeToTurn * 2);
    expect(full.motion.yawRate).toBeCloseTo(turnMax, 9);
    expect(full.motion.pitchRate).toBeCloseTo(turnMax, 9);
  });

  it('the crew’s agility is a share of the wheel, never past her true turn', () => {
    const helm = createFlownHelm();
    helm.drive({ turn: 0.4, climb: 0, throttle: 0 }, 1 / 30, { agility: 1.5 });
    expect(helm.holder.ship().course.yaw).toBeCloseTo(-0.6, 12);
    helm.drive({ turn: 1, climb: 0, throttle: 0 }, 1 / 30, { agility: 1.5 });
    expect(helm.holder.ship().course.yaw).toBe(-1);
  });

  it('turns slower on what is left of her engines, and cuts map throttle to zero while engines are knocked out', () => {
    const whole = createFlownHelm();
    const { timeToTurn } = whole.holder.ship().helm;
    const a = run(whole, { turn: 1, climb: 0, throttle: 0 }, timeToTurn * 2).motion.yawRate;
    release('destroyer');
    const hurt = createFlownHelm();
    hurt.holder.hurt('engines', 60);
    const b = run(hurt, { turn: 1, climb: 0, throttle: 1 }, timeToTurn * 2);
    expect(Math.abs(b.motion.yawRate)).toBeLessThan(Math.abs(a));
    expect(Math.abs(b.motion.yawRate)).toBeGreaterThan(0);
    expect(b.throttle).toBe(1);
    expect(b.thrust).toBeLessThan(1);
    hurt.holder.hurt('engines', 100);
    const dead = hurt.drive({ turn: 1, climb: 0, throttle: 1 }, 0.05);
    expect(dead.thrust).toBe(0);
    expect(dead.throttle).toBe(0);
  });

  it('a course set on the bridge is her course outside, till the map’s own controls move', () => {
    const watch = createWatch();
    watch.spawn('command');
    expect(watch.give({ type: 'course', yaw: 0.7, pitch: 0, throttle: 0.5 }).ok).toBe(true);
    const helm = createFlownHelm();
    const idle = { turn: 0, climb: 0, throttle: 0 };
    let out = run(helm, idle, 2);
    expect(helm.holder.ship().course).toEqual({ yaw: 0.7, pitch: 0, throttle: 0.5, strafe: 0, hover: 0 });
    expect(out.motion.yawRate).toBeGreaterThan(0);
    // (and the map's drive is opened as far as the bridge asked)
    expect(out.throttle).toBe(0.5);
    // the wheel touched on the map: hers from then on
    out = helm.drive({ turn: 0.2, climb: 0, throttle: 0 }, 1 / 30);
    expect(helm.holder.ship().course).toEqual({ yaw: -0.2, pitch: 0, throttle: 0, strafe: 0, hover: 0 });
    expect(out.throttle).toBe(0);
  });

  it('and the other way round: a course given on the map is the bridge’s', () => {
    const helm = createFlownHelm();
    helm.drive({ turn: -0.3, climb: 0.1, throttle: 1 }, 1 / 30);
    const watch = createWatch();
    expect(watch.ship().course).toEqual({ yaw: 0.3, pitch: 0.1, throttle: 1, strafe: 0, hover: 0 });
  });

  it('gives no order while its controls stay where they were', () => {
    const helm = createFlownHelm();
    let heard = 0;
    helm.holder.subscribe(() => heard++);
    run(helm, { turn: 0.5, climb: 0, throttle: 1 }, 1);
    expect(heard).toBe(1);
  });

  it('a course set elsewhere while the map flies her is followed till the map’s controls move', () => {
    const helm = createFlownHelm();
    const held = { turn: 0.5, climb: 0, throttle: 1 };
    helm.drive(held, 1 / 30);
    const watch = createWatch();
    watch.spawn('command');
    watch.give({ type: 'course', yaw: 0, pitch: 0, throttle: 0.2 });
    let out = helm.drive(held, 1 / 30);
    expect(helm.holder.ship().course.throttle).toBe(0.2);
    expect(out.throttle).toBe(0.2);
    out = helm.drive({ ...held, throttle: 0.9 }, 1 / 30);
    expect(helm.holder.ship().course).toEqual({ yaw: -0.5, pitch: 0, throttle: 0.9, strafe: 0, hover: 0 });
    expect(out.throttle).toBe(0.9);
  });

  it('forwards simultaneous strafe and hover thruster vectors and detects external changes', () => {
    const helm = createFlownHelm();
    const out = helm.drive({ turn: 0, climb: 0, throttle: 0.6, strafe: 0.8, hover: -0.5 }, 0.1);
    expect(helm.holder.ship().course).toEqual({ yaw: 0, pitch: 0, throttle: 0.6, strafe: 0.8, hover: -0.5 });
    expect(out.strafe).toBeCloseTo(0.8, 9);
    expect(out.hover).toBeCloseTo(-0.5, 9);
    expect(out.motion.strafeSpeed).toBeGreaterThan(0);
    expect(out.motion.hoverSpeed).toBeLessThan(0);
    // Bridge sets diagonal course while map controls stay put
    const watch = createWatch();
    watch.spawn('command');
    watch.give({ type: 'course', yaw: 0, pitch: 0, throttle: 0.4, strafe: -0.6, hover: 0.7 });
    const held = helm.drive({ turn: 0, climb: 0, throttle: 0.6, strafe: 0.8, hover: -0.5 }, 0.1);
    expect(held.strafe).toBeCloseTo(-0.6, 9);
    expect(held.hover).toBeCloseTo(0.7, 9);
    // Moving strafe/hover on the map reclaims control
    const reclaimed = helm.drive({ turn: 0, climb: 0, throttle: 0.6, strafe: 0.2, hover: -0.5 }, 0.1);
    expect(reclaimed.strafe).toBeCloseTo(0.2, 9);
    // Knocked-out engines cut returned maneuvering vectors to zero
    helm.holder.hurt('engines', 100);
    const dead = helm.drive({ turn: 0, climb: 0, throttle: 1, strafe: 1, hover: 1 }, 0.05);
    expect(dead.strafe).toBe(0);
    expect(dead.hover).toBe(0);
  });

  it('keeps a clock of its own, the map’s whole frame, to a second at most', () => {
    const helm = createFlownHelm();
    helm.drive({ turn: 0, climb: 0, throttle: 0 }, 0.05);
    helm.drive({ turn: 0, climb: 0, throttle: 0 }, 0.025);
    expect(helm.now).toBeCloseTo(0.075, 12);
    helm.drive({ turn: 0, climb: 0, throttle: 0 }, 3);
    expect(helm.now).toBeCloseTo(1.075, 12);
  });

  it('builds her turn over a slow device’s long frames as over short ones', () => {
    const quick = createFlownHelm();
    const { timeToTurn } = quick.holder.ship().helm;
    const a = run(quick, { turn: 1, climb: 0, throttle: 0 }, timeToTurn / 2, 1 / 60).motion.yawRate;
    release('destroyer');
    const slow = createFlownHelm();
    const b = run(slow, { turn: 1, climb: 0, throttle: 0 }, timeToTurn / 2, timeToTurn / 4).motion.yawRate;
    expect(b).toBeCloseTo(a, 3);
  });
});
