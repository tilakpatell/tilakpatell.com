import { describe, expect, it } from 'vitest';
import {
  BARRICADE,
  ENEMY_KINDS,
  MEGATRON,
  MEND,
  ROBOT,
  SHOT,
  TRANSFORM,
  VEHICLE,
  available,
  buildWorld,
  canTransform,
  crossPoint,
  damage,
  feedMission,
  fire,
  hurtEnemy,
  newEnemy,
  newMissions,
  newPlayer,
  segmentClear,
  startMission,
  stepEnemies,
  stepPickups,
  stepPlayer,
  stepShots,
  nearby,
  overlap,
} from './rules';

// a little test yard: a tall wall at x = 10, a low platform at x = -10
const AREA = {
  id: 'yard',
  bounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 },
  spawn: { x: 0, z: 0, yaw: 0 },
  solids: [
    { kind: 'box', x: 10, z: 0, hw: 1, hd: 20, top: 30, tag: 'wall' },
    { kind: 'box', x: -10, z: 0, hw: 3, hd: 3, top: 1, tag: 'step' },
  ],
  people: [{ id: 'bee', kind: 'bumblebee-wfc', name: 'Bumblebee', x: 0, z: 6, lines: ['Hi.'] }],
  exits: [{ id: 'bridge', x: 0, z: -50, r: 8, to: 'base', label: 'Space bridge' }],
  missions: [],
};

const still = { moveX: 0, moveZ: 0, run: false, jump: false, throttle: 0, steer: 0, boost: false, fire: false, transform: false, use: false, aimYaw: 0, aimPitch: 0 };
const run = (p, input, seconds, world, dt = 1 / 60) => {
  const events = [];
  for (let t = 0; t < seconds; t += dt) events.push(...stepPlayer(p, { ...still, ...input }, dt, world));
  return events;
};
const settle = (p, world) => run(p, {}, 0.5, world);

describe('the robot', () => {
  it('walks into a wall and stops at it', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    settle(p, world);
    run(p, { moveX: 1 }, 4, world);
    expect(p.x).toBeLessThanOrEqual(10 - 1 - ROBOT.radius + 1e-6);
    expect(p.x).toBeGreaterThan(10 - 1 - ROBOT.radius - 0.5);
  });

  it('steps up onto a low platform', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    settle(p, world);
    run(p, { moveX: -1 }, 1.45, world);
    expect(p.x).toBeLessThan(-8);
    expect(p.x).toBeGreaterThan(-12);
    expect(p.y).toBeCloseTo(1, 3);
  });

  it('jumps and lands', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    settle(p, world);
    const up = stepPlayer(p, { ...still, jump: true }, 1 / 60, world);
    expect(up.some((e) => e.type === 'jump')).toBe(true);
    expect(p.vy).toBeGreaterThan(0);
    const after = run(p, {}, 2, world);
    expect(after.some((e) => e.type === 'land')).toBe(true);
    expect(p.grounded).toBe(true);
  });

  it('jumps when the feet touch, if pressed a moment before (the buffer)', () => {
    const world = buildWorld(AREA);
    const drop = (early) => {
      // from 2 m up: down in √(2·2/32) ≈ 0.354 s
      const p = newPlayer(AREA, { x: 0, y: 2, z: 0 });
      run(p, {}, 0.354 - early - 1 / 120, world);
      expect(p.grounded).toBe(false);
      const events = [...stepPlayer(p, { ...still, jump: true }, 1 / 60, world), ...run(p, {}, 0.3, world)];
      return events.map((e) => e.type);
    };
    const soon = drop(0.08);
    expect(soon).toContain('land');
    expect(soon.indexOf('jump')).toBeGreaterThan(soon.indexOf('land'));
    expect(drop(0.25)).not.toContain('jump');
  });

  it('jumps a moment after walking off an edge (coyote time), and not later', () => {
    const world = buildWorld(AREA);
    const off = (late) => {
      const p = newPlayer(AREA, { x: -10, y: 1, z: 0 });
      settle(p, world);
      for (let i = 0; i < 300 && p.grounded; i++) stepPlayer(p, { ...still, moveX: -1 }, 1 / 60, world);
      expect(p.grounded).toBe(false);
      run(p, { moveX: -1 }, late - 1 / 120, world);
      return stepPlayer(p, { ...still, moveX: -1, jump: true }, 1 / 60, world).some((e) => e.type === 'jump');
    };
    expect(off(0.05)).toBe(true);
    expect(off(0.15)).toBe(false);
  });

  it('jumps once a press, however long the feet stay down', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    settle(p, world);
    stepPlayer(p, { ...still, jump: true }, 1 / 60, world);
    const after = run(p, {}, 2, world);
    expect(after.filter((e) => e.type === 'jump')).toHaveLength(0);
  });

  it('lands with a force, harder from higher', () => {
    const world = buildWorld(AREA);
    const land = (y) => {
      const p = newPlayer(AREA, { x: 0, y, z: 0 });
      return run(p, {}, 2, world).find((e) => e.type === 'land');
    };
    const low = land(1);
    const high = land(8);
    expect(high.force).toBeCloseTo(high.speed * ROBOT.mass, 6);
    expect(high.force).toBeGreaterThan(low.force);
  });

  it("doesn't pass through a wall on a huge frame", () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA, { x: 7, z: 0, yaw: 0 });
    settle(p, world);
    stepPlayer(p, { ...still, moveX: 1, run: true }, 30, world);
    expect(p.x).toBeLessThan(10 - 1);
  });
});

describe('transforming', () => {
  it('is refused in the air', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    settle(p, world);
    stepPlayer(p, { ...still, jump: true }, 1 / 60, world);
    run(p, {}, 0.1, world);
    expect(p.grounded).toBe(false);
    expect(canTransform(p)).toBe(false);
    const events = stepPlayer(p, { ...still, transform: true }, 1 / 60, world);
    expect(events.some((e) => e.type === 'transform')).toBe(false);
  });

  it('is refused while already transforming', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    settle(p, world);
    const first = stepPlayer(p, { ...still, transform: true }, 1 / 60, world);
    expect(first).toContainEqual(expect.objectContaining({ type: 'transform', to: 'vehicle' }));
    expect(canTransform(p)).toBe(false);
    const again = stepPlayer(p, { ...still, transform: true }, 1 / 60, world);
    expect(again.some((e) => e.type === 'transform')).toBe(false);
  });

  it('flips the mode once the transformation is done', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    settle(p, world);
    stepPlayer(p, { ...still, transform: true }, 1 / 60, world);
    expect(p.mode).toBe('robot');
    const events = run(p, {}, TRANSFORM.time + 0.1, world);
    expect(events).toContainEqual(expect.objectContaining({ type: 'transformed', to: 'vehicle' }));
    expect(p.mode).toBe('vehicle');
  });

  it('pushes the truck clear of a wall it would overlap', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA, { x: 10 - 1 - ROBOT.radius - 0.2, z: 0, yaw: 0 });
    settle(p, world);
    stepPlayer(p, { ...still, transform: true }, 1 / 60, world);
    run(p, {}, TRANSFORM.time + 0.2, world);
    expect(p.mode).toBe('vehicle');
    expect(p.x).toBeLessThanOrEqual(10 - 1 - VEHICLE.radius + 1e-6);
  });
});

describe('the truck', () => {
  const truck = (at) => {
    const world = buildWorld({ ...AREA, solids: AREA.solids.slice(0, 1) });
    const p = newPlayer(AREA, at);
    settle(p, world);
    stepPlayer(p, { ...still, transform: true }, 1 / 60, world);
    run(p, {}, TRANSFORM.time + 0.1, world);
    return { p, world };
  };

  it('reaches its top speed and no more', () => {
    const { p, world } = truck({ x: -60, z: -95, yaw: 0 });
    run(p, { throttle: 1 }, 4, world);
    expect(p.speed).toBeGreaterThan(VEHICLE.top * 0.9);
    expect(p.speed).toBeLessThanOrEqual(VEHICLE.top + 1e-6);
  });

  it('goes faster on boost, and boost runs down', () => {
    const { p, world } = truck({ x: -60, z: -95, yaw: 0 });
    run(p, { throttle: 1 }, 3, world);
    const before = p.boost;
    let top = 0;
    for (let t = 0; t < 2; t += 1 / 60) {
      stepPlayer(p, { ...still, throttle: 1, boost: true }, 1 / 60, world);
      top = Math.max(top, p.speed);
    }
    expect(top).toBeGreaterThan(VEHICLE.top + 2);
    expect(top).toBeLessThanOrEqual(VEHICLE.boost + 1e-6);
    expect(p.boost).toBeLessThan(before);
  });

  it('bumps off a wall and never goes through it', () => {
    const { p, world } = truck({ x: -40, z: 0, yaw: Math.PI / 2 });
    const events = run(p, { throttle: 1 }, 5, world);
    expect(events.some((e) => e.type === 'bump')).toBe(true);
    expect(p.x).toBeLessThanOrEqual(10 - 1 - VEHICLE.radius + 1e-6);
    expect(Math.abs(p.speed)).toBeLessThan(VEHICLE.top * 0.5);
  });

  it('says how hard it bumped, as a force, and where', () => {
    const hit = (speed) => {
      const { p, world } = truck({ x: 10 - 1 - VEHICLE.radius - 0.3, z: 0, yaw: Math.PI / 2 });
      p.speed = speed;
      p.vx = speed;
      return run(p, {}, 0.2, world).find((e) => e.type === 'bump');
    };
    const soft = hit(8);
    const hard = hit(30);
    expect(hard.force).toBeCloseTo(hard.speed * VEHICLE.mass, 6);
    expect(hard.force).toBeGreaterThan(soft.force);
    expect(hard.x).toBeCloseTo(10 - 1, 0);
    expect(Number.isFinite(hard.y) && Number.isFinite(hard.z)).toBe(true);
  });

  // (found by the fuzz in the base: a crate 4.9 m from the wall, a truck 5.2 m wide)
  it('is turned back from a gap narrower than itself, not left inside what makes it', () => {
    const world = buildWorld({ id: 't', solids: [{ kind: 'box', x: 26, z: 36, hw: 3, hd: 3, top: 6, yaw: 0.5 }], bounds: { minX: -70, maxX: 70, minZ: -45, maxZ: 45 } });
    const p = newPlayer({ spawn: { x: 8, z: 42.2, yaw: Math.PI / 2 } });
    p.mode = 'vehicle';
    settle(p, world);
    let worst = 0;
    for (let f = 0; f < 240; f++) {
      stepPlayer(p, { ...still, throttle: 1, steer: f % 40 < 20 ? 0.3 : -0.3 }, 1 / 60, world);
      const o = overlap(world.solids[0], p.x, p.z, VEHICLE.radius);
      worst = Math.max(worst, o?.depth ?? 0);
    }
    expect(worst).toBeLessThan(0.05);
  });

  it('steers', () => {
    const { p, world } = truck({ x: -60, z: -60, yaw: 0 });
    run(p, { throttle: 1 }, 1.5, world);
    const yaw = p.yaw;
    run(p, { throttle: 1, steer: 1 }, 0.6, world);
    expect(p.yaw).toBeGreaterThan(yaw + 0.3);
  });
});

describe('health and sight', () => {
  it('dies at zero', () => {
    const p = newPlayer(AREA);
    expect(damage(p, 40)).toContainEqual(expect.objectContaining({ type: 'hurt' }));
    expect(damage(p, 100)).toContainEqual(expect.objectContaining({ type: 'dead' }));
    expect(p.dead).toBe(true);
    expect(damage(p, 10)).toEqual([]);
  });

  it('sees past a wall only from above it', () => {
    const world = buildWorld(AREA);
    expect(segmentClear(world, 0, 5, 0, 20, 5, 0)).toBe(false);
    expect(segmentClear(world, 0, 40, 0, 20, 40, 0)).toBe(true);
    expect(segmentClear(world, 0, 5, 0, 0, 5, 50)).toBe(true);
  });
});

describe('shots', () => {
  const target = (x, z, extra = {}) => ({ id: 't', x, y: 0, z, r: 1.2, h: 7, hp: 40, dead: false, ...extra });

  it('hit a target ahead', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    const t = target(0, 50);
    const shots = fire(p, [t], { yaw: 0, pitch: 0 });
    expect(shots.length).toBeGreaterThan(0);
    const hits = [];
    for (let s = 0; s < 0.5; s += 1 / 60) hits.push(...stepShots(shots, 1 / 60, world, [t]));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].target).toBe(t);
  });

  // (found by playing: a foe strafing at its range, 45 m off, was hit by 2
  // shots in 95; the guns aimed themselves at where it was)
  it('lead a target that is moving across, so held fire lands', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    const t = target(-8, 45, { vx: 4.5, vz: 0 });
    const shots = [];
    let hits = 0;
    for (let f = 0; f < 120; f++) {
      p.cooldown = Math.max(0, p.cooldown - 1 / 60);
      t.x += t.vx / 60;
      shots.push(...fire(p, [t], { yaw: Math.atan2(t.x - p.x, t.z - p.z), pitch: 0 }));
      hits += stepShots(shots, 1 / 60, world, [t]).length;
    }
    expect(hits).toBeGreaterThanOrEqual(6);
  });

  // (found by playing: the shot left the shoulder along the camera's line,
  // beside and over whatever the crosshair was on; close to, nothing landed)
  it('go to the point the crosshair is on, from wherever the gun is', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    // a point on the ground, close, down and to one side: nothing there to aim at for him
    const at = [p.x + 6, 0, p.z + 14];
    const [shot] = fire(p, [], { yaw: 0, pitch: 0, at });
    const t = (at[1] - shot.y) / shot.vy;
    expect(shot.x + shot.vx * t).toBeCloseTo(at[0], 1);
    expect(shot.z + shot.vz * t).toBeCloseTo(at[2], 1);
    // and someone stood on that point, 16 m off and well under the gun, is hit
    p.cooldown = 0;
    const foe = target(at[0], at[2]);
    const shots = fire(p, [foe], { yaw: 0, pitch: 0, at: [at[0], 4, at[2]] });
    const hits = [];
    for (let s = 0; s < 0.5; s += 1 / 60) hits.push(...stepShots(shots, 1 / 60, world, [foe]));
    expect(hits).toHaveLength(1);
  });

  it('find the point the crosshair is on: on whoever is under it, or well out', () => {
    // a camera 20 m behind and 9 up, level, looking along +z: its matrix's
    // columns are right, up, back, and where it is
    const m = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 2, 9, -20, 1];
    const tan = Math.tan((58 * Math.PI) / 360);
    const out = [0, 0, 0];
    crossPoint(out, m, tan, []);
    expect(out[2]).toBeGreaterThan(80);
    expect(out[0]).toBeCloseTo(2, 5);
    expect(out[1]).toBeGreaterThan(9); // (the crosshair is above the middle)
    // someone tall on that line, 40 m out: the point is on him
    const foe = target(2, 20, { h: 11 });
    crossPoint(out, m, tan, [foe]);
    expect(out[2]).toBeCloseTo(20, 0);
    // off the line, or down: as if he were not there
    crossPoint(out, m, tan, [target(12, 20, { h: 11 }), target(2, 20, { h: 11, dead: true })]);
    expect(out[2]).toBeGreaterThan(80);
  });

  it('says how fast each Decepticon is going, for the guns to lead it', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = { ...newPlayer(AREA), grounded: true };
    const e = newEnemy('trooper', 0, 40);
    for (let f = 0; f < 30; f++) stepEnemies([e], p, 1 / 60, world, () => 0.5);
    expect(e.state).toBe('strafe');
    expect(Math.hypot(e.vx, e.vz)).toBeCloseTo(ENEMY_KINDS.trooper.speed * 0.6, 0);
  });

  it('are stopped by a wall', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    settle(p, world);
    const t = target(40, 0);
    const shots = fire(p, [t], { yaw: Math.PI / 2, pitch: 0 });
    const hits = [];
    for (let s = 0; s < 1; s += 1 / 60) hits.push(...stepShots(shots, 1 / 60, world, [t]));
    expect(hits).toEqual([]);
    expect(shots.length).toBe(0);
  });

  it('aim at what is nearly in line, not what is well off it', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    const near = target(Math.sin((8 * Math.PI) / 180) * 60, Math.cos((8 * Math.PI) / 180) * 60, { id: 'near' });
    const [s1] = fire(p, [near], { yaw: 0, pitch: 0 });
    expect(Math.atan2(s1.vx, s1.vz)).toBeGreaterThan((5 * Math.PI) / 180);
    p.cooldown = 0;
    const far = target(Math.sin((20 * Math.PI) / 180) * 60, Math.cos((20 * Math.PI) / 180) * 60, { id: 'far' });
    const [s2] = fire(p, [far], { yaw: 0, pitch: 0 });
    expect(Math.abs(Math.atan2(s2.vx, s2.vz))).toBeLessThan((1 * Math.PI) / 180);
  });

  it('wait for the guns to cool', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    expect(fire(p, [], { yaw: 0, pitch: 0 }).length).toBe(1);
    expect(fire(p, [], { yaw: 0, pitch: 0 }).length).toBe(0);
    run(p, {}, SHOT.cooldownRobot + 0.02, world);
    expect(fire(p, [], { yaw: 0, pitch: 0 }).length).toBe(1);
  });
});

describe('getting his strength back', () => {
  it('mends out of the fight, and not while he is being shot', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    damage(p, 60);
    run(p, {}, MEND.after - 0.5, world);
    expect(p.hp).toBe(40);
    run(p, {}, 2, world);
    expect(p.hp).toBeGreaterThan(40);
    run(p, {}, 20, world);
    expect(p.hp).toBe(p.maxHp);
    // (hit again: the wait starts over)
    damage(p, 30);
    run(p, {}, MEND.after - 0.5, world);
    expect(p.hp).toBe(p.maxHp - 30);
  });

  it("doesn't mend once he's down", () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    damage(p, p.maxHp);
    run(p, {}, MEND.after + 5, world);
    expect(p.hp).toBe(0);
  });
});

describe('the Decepticons', () => {
  const rand = (() => {
    let s = 7;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  })();

  it('advance from far off, then strafe and fire in range', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    const e = newEnemy('trooper', 0, 100, { id: 'e1' });
    stepEnemies([e], p, 0.5, world, rand);
    expect(e.state).toBe('advance');
    expect(e.z).toBeLessThan(100);
    const near = newEnemy('trooper', 0, 40, { id: 'e2' });
    let shots = 0;
    for (let t = 0; t < 3; t += 1 / 30) shots += stepEnemies([near], p, 1 / 30, world, rand).shots.length;
    expect(near.state).toBe('strafe');
    expect(shots).toBeGreaterThan(0);
  });

  it('Megatron turns into his tank after a while, charges and shells, and turns back', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    const m = newEnemy('megatron', 0, 50, { id: 'meg' });
    expect(m.form).toBe('robot');
    const seen = [];
    let shells = 0;
    let fastest = 0;
    let lowest = Infinity;
    for (let t = 0; t < MEGATRON.robot + MEGATRON.shift + MEGATRON.tank + MEGATRON.back + 1; t += 1 / 30) {
      p.hp = p.maxHp;
      const x = m.x;
      const z = m.z;
      const r = stepEnemies([m], p, 1 / 30, world, rand);
      seen.push(...r.events.filter((e) => e.type === 'enemyShift').map((e) => `${e.to}@${Math.round(t)}`));
      if (m.form === 'tank' && !m.shift) {
        fastest = Math.max(fastest, Math.hypot(m.x - x, m.z - z) * 30);
        lowest = Math.min(lowest, m.h);
        shells += r.shots.filter((s) => s.damage === MEGATRON.damage).length;
      }
    }
    expect(seen.map((s) => s.split('@')[0])).toEqual(['tank', 'robot']);
    expect(fastest).toBeGreaterThan(ENEMY_KINDS.megatron.speed * 2);
    expect(lowest).toBeLessThan(ENEMY_KINDS.megatron.h);
    expect(shells).toBeGreaterThan(0);
    expect(m.form).toBe('robot');
    expect(m.h).toBe(ENEMY_KINDS.megatron.h);
  });

  it('Barricade turns into his car, rams Optimus once a pass, and turns back', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    const b = newEnemy('barricade', 0, 60, { id: 'bar' });
    b.span = BARRICADE.robot;
    const seen = [];
    let rams = 0;
    let fastest = 0;
    for (let t = 0; t < BARRICADE.shift + BARRICADE.car + BARRICADE.back + 0.5; t += 1 / 60) {
      p.hp = p.maxHp;
      const x = b.x;
      const z = b.z;
      const r = stepEnemies([b], p, 1 / 60, world, rand);
      seen.push(...r.events.filter((e) => e.type === 'enemyShift').map((e) => e.to));
      rams += r.shots.filter((s) => s.ram).length;
      if (b.form === 'car' && !b.shift) fastest = Math.max(fastest, Math.hypot(b.x - x, b.z - z) * 60);
    }
    expect(seen).toEqual(['car', 'robot']);
    expect(fastest).toBeGreaterThan(BARRICADE.speed * 0.9);
    // (5.5 s at 26 m/s, from 60 m off: through him a few times, each once)
    expect(rams).toBeGreaterThan(0);
    expect(rams).toBeLessThan(6);
    expect(b.h).toBe(ENEMY_KINDS.barricade.h);
  });

  it('Megatron stands still and holds fire while he changes', () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    settle(p, world);
    const m = newEnemy('megatron', 0, 40, { id: 'meg2' });
    m.span = MEGATRON.robot;
    const first = stepEnemies([m], p, 1 / 30, world, rand);
    expect(first.events).toContainEqual(expect.objectContaining({ type: 'enemyShift', id: 'meg2', to: 'tank' }));
    const at = [m.x, m.z];
    let shots = 0;
    for (let t = 0; t < MEGATRON.shift - 0.1; t += 1 / 30) shots += stepEnemies([m], p, 1 / 30, world, rand).shots.length;
    expect([m.x, m.z]).toEqual(at);
    expect(shots).toBe(0);
  });

  it("don't fire once dead", () => {
    const world = buildWorld({ ...AREA, solids: [] });
    const p = newPlayer(AREA);
    const e = newEnemy('trooper', 0, 30, { id: 'e3' });
    const events = hurtEnemy(e, ENEMY_KINDS.trooper.hp);
    expect(events).toContainEqual(expect.objectContaining({ type: 'kill', id: 'e3', kind: 'trooper' }));
    let shots = 0;
    for (let t = 0; t < 3; t += 1 / 30) shots += stepEnemies([e], p, 1 / 30, world, rand).shots.length;
    expect(shots).toBe(0);
  });
});

describe('pickups and using things', () => {
  it('collects within reach only', () => {
    const p = newPlayer(AREA);
    const pickups = [
      { id: 'a', kind: 'energon', x: 3, y: 0, z: 0 },
      { id: 'b', kind: 'energon', x: 9, y: 0, z: 0 },
    ];
    expect(stepPickups(pickups, p)).toEqual(['a']);
    expect(stepPickups(pickups, p)).toEqual([]);
  });

  it('talks to someone close on foot; in the truck, says to get out first', () => {
    const world = buildWorld(AREA);
    const p = newPlayer(AREA);
    expect(nearby(p, AREA)).toEqual(expect.objectContaining({ type: 'talk', id: 'bee' }));
    settle(p, world);
    stepPlayer(p, { ...still, transform: true }, 1 / 60, world);
    run(p, {}, TRANSFORM.time + 0.1, world);
    expect(nearby(p, AREA)).toEqual(expect.objectContaining({ type: 'shift', id: 'bee' }));
  });

  it('drives into an exit', () => {
    const p = newPlayer(AREA, { x: 0, z: -48, yaw: 0 });
    p.mode = 'vehicle';
    expect(nearby(p, AREA)).toEqual(expect.objectContaining({ type: 'exit', id: 'bridge' }));
  });
});

describe('missions', () => {
  const MISSION = {
    id: 'run',
    title: 'Energon run',
    giver: 'bee',
    area: 'yard',
    steps: [
      { type: 'talk', target: 'bee', text: 'Talk to Bumblebee' },
      { type: 'collect', kind: 'energon', count: 3, text: 'Collect energon', within: 30 },
      { type: 'drive', gates: [{ x: 0, z: 20, r: 6 }, { x: 0, z: 60, r: 6 }], text: 'Drive the gates' },
    ],
  };
  const area = { ...AREA, missions: [MISSION, { id: 'later', giver: 'bee', requires: ['run'], steps: [{ type: 'talk', target: 'bee' }] }] };

  it('walks through its steps', () => {
    const ms = newMissions();
    startMission(ms, MISSION);
    expect(feedMission(ms, area, { type: 'talk', id: 'bee' }).advanced).toBe(true);
    feedMission(ms, area, { type: 'pickup', kind: 'energon', id: 'a' });
    feedMission(ms, area, { type: 'pickup', kind: 'energon', id: 'b' });
    expect(ms.step).toBe(1);
    expect(feedMission(ms, area, { type: 'pickup', kind: 'energon', id: 'c' }).advanced).toBe(true);
    // gates in order: the second first doesn't count
    expect(feedMission(ms, area, { type: 'move', x: 0, z: 60 }).advanced).toBe(false);
    expect(ms.count).toBe(0);
    feedMission(ms, area, { type: 'move', x: 0, z: 20 });
    expect(ms.count).toBe(1);
    const last = feedMission(ms, area, { type: 'move', x: 1, z: 59 });
    expect(last.completed).toBe('run');
    expect(ms.active).toBe(null);
    expect(ms.done).toContain('run');
  });

  it('runs out of time and starts the step over', () => {
    const ms = newMissions();
    startMission(ms, MISSION);
    feedMission(ms, area, { type: 'talk', id: 'bee' });
    feedMission(ms, area, { type: 'pickup', kind: 'energon', id: 'a' });
    const out = feedMission(ms, area, { type: 'tick', dt: 31 });
    expect(out.failed).toBe(true);
    expect(ms.step).toBe(1);
    expect(ms.count).toBe(0);
    expect(ms.timer).toBeCloseTo(30);
  });

  it('keeps its progress through a trip to another area', () => {
    const ms = newMissions();
    startMission(ms, MISSION);
    feedMission(ms, area, { type: 'talk', id: 'bee' });
    feedMission(ms, area, { type: 'pickup', kind: 'energon', id: 'a' });
    feedMission(ms, area, { type: 'exit', to: 'base' });
    const elsewhere = { id: 'base', missions: [] };
    feedMission(ms, elsewhere, { type: 'pickup', kind: 'energon', id: 'x' });
    expect(ms.active).toBe('run');
    expect(ms.step).toBe(1);
    expect(ms.count).toBe(1);
  });

  it('counts only what happens where the step is played', () => {
    const ms = newMissions();
    const there = { ...MISSION, area: 'yard', steps: [{ type: 'collect', kind: 'energon', count: 2 }] };
    startMission(ms, there);
    const all = { missions: [there] };
    feedMission(ms, all, { type: 'pickup', kind: 'energon', area: 'base' });
    expect(ms.count).toBe(0);
    feedMission(ms, all, { type: 'pickup', kind: 'energon', area: 'yard' });
    expect(ms.count).toBe(1);
  });

  it('offers a mission only once what it needs is done', () => {
    const ms = newMissions();
    expect(available(area, ms).map((m) => m.id)).toEqual(['run']);
    ms.done.push('run');
    expect(available(area, ms).map((m) => m.id)).toEqual(['later']);
  });
});

describe('a Decepticon with a wall in the way', () => {
  // (found by playing: the last of Zeta Prime's guard stood behind the pit's
  // wall, its guess of him gone, while he fired at the wall from the gate)
  it('comes to the sound of his guns once it has lost him', () => {
    // (a wall too long to be round before what it knew of him has faded)
    const world = buildWorld({ id: 't', solids: [{ kind: 'box', x: 0, z: 0, hw: 70, hd: 5, top: 40 }], bounds: { minX: -200, maxX: 200, minZ: -200, maxZ: 200 } });
    const p = { ...newPlayer({ spawn: { x: 0, z: -60 } }), grounded: true };
    const e = newEnemy('trooper', 0, 30);
    // never seen him, and what it knew as it came has faded: it holds
    for (let f = 0; f < 60 * 12; f++) stepEnemies([e], p, 1 / 60, world, () => 0.5);
    expect(e.state).toBe('hold');
    // he fires (the guns' cooldown is what says so): it comes round the wall
    let seen = false;
    for (let f = 0; f < 60 * 40 && !seen; f++) {
      p.cooldown = 0.1;
      stepEnemies([e], p, 1 / 60, world, () => 0.5);
      seen = e.sees;
    }
    expect(seen).toBe(true);
    expect(Math.abs(e.x)).toBeGreaterThan(70); // (round the wall's end)
  });

  it('goes round it rather than pressing on it', () => {
    // (dead ahead of the middle of a wall's face: nothing to slide it off)
    const world = buildWorld({ id: 't', solids: [{ kind: 'box', x: 0, z: 0, hw: 14, hd: 5, top: 40 }], bounds: { minX: -200, maxX: 200, minZ: -200, maxZ: 200 } });
    const p = { ...newPlayer({ spawn: { x: 0, z: -90 } }), grounded: true };
    const e = newEnemy('trooper', 0, 12);
    let seen = false;
    // (within what it remembers of him: its guess gone, it holds and scans)
    for (let f = 0; f < 60 * 6 && !seen; f++) {
      stepEnemies([e], p, 1 / 60, world, () => 0.5);
      seen = segmentClear(world, e.x, e.y + 5, e.z, p.x, p.y + 5, p.z);
    }
    expect(seen).toBe(true);
  });
});
