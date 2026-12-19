import { describe, expect, it } from 'vitest';
import { BAY, landingOk } from '../../../lib/capital/hangar';
import { createShip, order, stepShip } from '../../../lib/capital/orders';
import {
  approach,
  CHASE_CAMERA,
  createFighter,
  dockAt,
  FIGHTER,
  ionFillIntensity,
  launchCameraState,
  launchTimings,
  magFieldPulse,
  MOUTH,
  releaseAt,
  smootherstep,
  stepFighter,
} from './sortieRules';
import { fromShip } from './space';

const level = { at: [0, 0, 0], yaw: 0, pitch: 0 };

describe('the TIE Advanced let go from the bay', () => {
  it('starts inside the bay, over its own mouth, and only ever drops', () => {
    const p = releaseAt(0);
    expect(p.phase).toBe('bay');
    expect(p.at[0]).toBe(0);
    expect(p.at[2]).toBeCloseTo(MOUTH.at[2], 9);
    expect(p.at[1]).toBeGreaterThan(MOUTH.at[1]);
    let last = p;
    const seen = new Set();
    for (let t = 0; t < 14; t += 0.05) {
      const q = releaseAt(t);
      seen.add(q.phase);
      expect(q.at[1]).toBeLessThanOrEqual(last.at[1] + 1e-9);
      if (q.engines) expect(q.at[1]).toBeLessThan(MOUTH.at[1]);
      last = q;
    }
    expect([...seen]).toEqual(['bay', 'drop', 'away']);
    expect(last.handOver).toBe(true);
    // away is toward the bow
    expect(last.at[2]).toBeLessThan(MOUTH.at[2]);
  });

  it('is handed over where the release left it, whichever way the ship heads', () => {
    const pose = { at: [500, 40, -900], yaw: 1.1, pitch: 0.2 };
    const r = releaseAt(9);
    const f = createFighter(r, pose, 80);
    fromShip(pose, r.at).forEach((v, i) => expect(f.at[i]).toBeCloseTo(v, 9));
    expect(f.yaw).toBe(pose.yaw);
    expect(f.speed).toBeGreaterThanOrEqual(FIGHTER.least);
    expect(f.speed).toBeLessThanOrEqual(FIGHTER.boost);
  });
});

describe('the fighter flown', () => {
  it('builds its turn, never past its rate, and banks into it', () => {
    let f = createFighter(releaseAt(9), level);
    const first = stepFighter(f, { yaw: 1 }, 0.016);
    expect(first.yawRate).toBeLessThan(FIGHTER.turn);
    for (let i = 0; i < 120; i++) f = stepFighter(f, { yaw: 1 }, 0.016);
    expect(f.yawRate).toBeCloseTo(FIGHTER.turn, 9);
    expect(f.bank).toBeLessThan(0);
  });

  it('keeps flying speed, cruises on a full throttle and goes faster only on boost', () => {
    let f = createFighter(releaseAt(9), level);
    for (let i = 0; i < 600; i++) f = stepFighter(f, { throttle: 0 }, 0.016);
    expect(f.speed).toBeCloseTo(FIGHTER.least, 9);
    for (let i = 0; i < 600; i++) f = stepFighter(f, { throttle: 1 }, 0.016);
    expect(f.speed).toBeCloseTo(FIGHTER.cruise, 9);
    for (let i = 0; i < 600; i++) f = stepFighter(f, { throttle: 1, boost: true }, 0.016);
    expect(f.speed).toBeCloseTo(FIGHTER.boost, 9);
  });
});

describe('the landing back in the bay', () => {
  const under = (dy, speed, pitch = FIGHTER.pitchMax) => ({ at: [MOUTH.at[0], MOUTH.at[1] - dy, MOUTH.at[2] + 0], yaw: 0, pitch, bank: 0, yawRate: 0, pitchRate: 0, speed });

  it('is allowed slow, under the mouth and flying up into it', () => {
    const a = approach(under(200, 40), level, { speed: 0 });
    expect(landingOk(a.mouth, a.fighter)).toEqual({ ok: true, why: null });
  });

  it('is refused too fast, too far, wide of the mouth or flying across it, each with its reason', () => {
    const why = (f, motion = { speed: 0 }) => {
      const a = approach(f, level, motion);
      return landingOk(a.mouth, a.fighter).why;
    };
    expect(why(under(200, 200))).toBe('fast');
    expect(why(under(BAY.reach + 50, 40))).toBe('far');
    expect(why({ ...under(200, 40), at: [400, MOUTH.at[1] - 200, MOUTH.at[2]] })).toBe('wide');
    expect(why(under(200, 40, 0))).toBe('angle');
  });

  it('reads the fighter’s speed against the ship’s own: matching a ship under way is slow', () => {
    const pose = { at: [0, 0, 0], yaw: 0, pitch: 0 };
    // level with the ship at its speed, rising gently: relative to the bay it is a slow climb
    const f = { at: [0, MOUTH.at[1] - 150, MOUTH.at[2]], yaw: 0, pitch: Math.atan2(40, 200), bank: 0, yawRate: 0, pitchRate: 0, speed: Math.hypot(200, 40) };
    const a = approach(f, pose, { speed: 200 });
    expect(Math.hypot(...a.fighter.velocity)).toBeCloseTo(40, 6);
    expect(landingOk(a.mouth, a.fighter).ok).toBe(true);
  });

  it('goes through the ship’s one order: launch, away, land, docked again', () => {
    let ship = createShip({ length: 1600, fighters: 1 });
    let r = order(ship, { type: 'launch', by: 'player', station: 'hangar' }, 0);
    expect(r.ok).toBe(true);
    ship = stepShip(r.ship, 0.1, BAY.launch + 0.1);
    expect(ship.bay.phase).toBe('flying');
    // out in the fighter the ship is the officer’s: the player’s helm is refused, the officer’s taken
    expect(order(ship, { type: 'course', by: 'player', station: 'command', yaw: 1 }, 5).why).toBe('away');
    expect(order(ship, { type: 'course', by: 'officer', yaw: 1, pitch: 0, throttle: 0.2 }, 5).ok).toBe(true);
    const a = approach(under(200, 40), level, ship.motion);
    r = order(ship, { type: 'land', by: 'player', ...a }, 20);
    expect(r.ok).toBe(true);
    ship = stepShip(r.ship, 0.1, 20 + BAY.land + 0.1);
    expect(ship.bay.phase).toBe('docked');
    expect(ship.bay.ready).toBe(1);
  });

  it('draws the fighter from where it was up into the bay', () => {
    const from = [10, MOUTH.at[1] - 120, MOUTH.at[2] - 5];
    expect(dockAt(0, from)).toEqual(from);
    const end = dockAt(BAY.land, from);
    expect(end[0]).toBeCloseTo(0, 9);
    expect(end[1]).toBeGreaterThan(MOUTH.at[1]);
  });
});

describe('C2 bay launch camera crane, mag-con pulse and ion-ignition light', () => {
  it('evaluates quintic smootherstep cleanly over [0, 1]', () => {
    expect(smootherstep(-1)).toBe(0);
    expect(smootherstep(0)).toBe(0);
    expect(smootherstep(0.5)).toBeCloseTo(0.5, 9);
    expect(smootherstep(1)).toBe(1);
    expect(smootherstep(2)).toBe(1);
  });

  it('converges continuously onto the exact battle chase offset and FOV at hand-over', () => {
    const { holdEnd, ignite, handOver } = launchTimings(FIGHTER);
    expect(holdEnd).toBeGreaterThan(0);
    expect(ignite).toBeGreaterThan(holdEnd);
    expect(handOver).toBeGreaterThan(ignite);

    // Continuity at stage boundaries (zero camera snap).
    const beforeHold = launchCameraState('release', holdEnd - 1e-4, FIGHTER);
    const afterHold = launchCameraState('release', holdEnd + 1e-4, FIGHTER);
    for (let i = 0; i < 3; i++) expect(afterHold.offset[i]).toBeCloseTo(beforeHold.offset[i], 2);

    const beforeIgnite = launchCameraState('release', ignite - 1e-4, FIGHTER);
    const afterIgnite = launchCameraState('release', ignite + 1e-4, FIGHTER);
    for (let i = 0; i < 3; i++) expect(afterIgnite.offset[i]).toBeCloseTo(beforeIgnite.offset[i], 2);
    expect(afterIgnite.fov).toBeCloseTo(CHASE_CAMERA.dropPeakFov, 2);

    const atHand = launchCameraState('release', handOver, FIGHTER);
    const flyCruise = launchCameraState('fly', 0, FIGHTER, { throttle: 1, boost: false });
    const flyBoost = launchCameraState('fly', 0, FIGHTER, { throttle: 1, boost: true });
    for (let i = 0; i < 3; i++) {
      expect(atHand.offset[i]).toBeCloseTo(flyCruise.offset[i], 6);
      expect(atHand.target[i]).toBeCloseTo(flyCruise.target[i], 6);
    }
    expect(atHand.fov).toBeCloseTo(CHASE_CAMERA.fov, 6);
    expect(flyBoost.fov).toBe(CHASE_CAMERA.boostFov);
  });

  it('spikes mag-con field pulse right at the ventral opening and spools ion fill light on ignition', () => {
    expect(magFieldPulse(-58.5)).toBeCloseTo(1, 9);
    expect(magFieldPulse(-120)).toBeLessThan(0.01);
    expect(magFieldPulse(0)).toBeLessThan(0.01);

    const { ignite, handOver } = launchTimings(FIGHTER);
    expect(ionFillIntensity('held', 0, FIGHTER)).toBe(0);
    expect(ionFillIntensity('release', 0.2, FIGHTER)).toBe(0);
    expect(ionFillIntensity('release', ignite + 0.42, FIGHTER)).toBeCloseTo(38, 1);
    expect(ionFillIntensity('release', handOver, FIGHTER)).toBeCloseTo(0, 2);
    expect(ionFillIntensity('fly', 5, FIGHTER)).toBe(0);
  });
});
