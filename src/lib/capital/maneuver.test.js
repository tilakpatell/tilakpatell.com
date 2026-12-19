import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createSalvoState, forwardFromYawPitch, stepCapitalManeuver, stepFighterDogfight, stepSalvo } from './maneuver';

describe('naval capital and fighter maneuver rules', () => {
  it('aligns forward vector with Three.js YXZ Euler(pitch, yaw, -bank) bow at -Z', () => {
    const yaw = 0.72, pitch = -0.18, bank = 0.45;
    const f = forwardFromYawPitch(yaw, pitch);
    const v = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(pitch, yaw, -bank, 'YXZ'));
    expect(f[0]).toBeCloseTo(v.x, 6);
    expect(f[1]).toBeCloseTo(v.y, 6);
    expect(f[2]).toBeCloseTo(v.z, 6);
  });

  it('keeps capital ship velocity aligned with bow and transitions from approach to broadside without crabbing', () => {
    const ship = { at: [6000, 0, 0], velocity: [0, 0, -25] };
    const target = { at: [0, 0, 0] };
    const seen = new Set();
    for (let i = 0; i < 1600; i++) {
      const r = stepCapitalManeuver(ship, target, 0.1, { standOff: 2800, speed: 35, time: i * 0.1 });
      seen.add(r.phase);
      const fwd = forwardFromYawPitch(ship.yaw, ship.pitch);
      const spd = Math.hypot(...ship.velocity);
      const dot = (ship.velocity[0] * fwd[0] + ship.velocity[1] * fwd[1] + ship.velocity[2] * fwd[2]) / spd;
      expect(dot).toBeGreaterThan(0.999);
      expect(Math.abs(ship.bank)).toBeLessThanOrEqual(0.1401);
    }
    expect(seen.has('approach')).toBe(true);
    expect(seen.has('broadside')).toBe(true);
  });

  it('drives fighters through attack runs, firing only when aligned, then high-G break-aways with banking', () => {
    const craft = { at: [0, 0, 1800], velocity: [0, 0, -300], phase: 0 };
    const target = { at: [0, 0, 0], velocity: [0, 0, -20], radius: 60 };
    const phases = new Set();
    let fired = 0;
    let maxBank = 0;
    for (let i = 0; i < 400; i++) {
      const res = stepFighterDogfight(craft, target, [0, 0, 0], 0.05, { maxSpeed: 320, engageRange: 1100, breakRange: 260, time: i * 0.05 });
      phases.add(res.phase);
      if (res.fireReady) fired++;
      maxBank = Math.max(maxBank, Math.abs(craft.bank));
      expect(Math.abs(craft.bank)).toBeLessThanOrEqual(1.1501);
    }
    expect(phases.has('approach')).toBe(true);
    expect(phases.has('attack-run')).toBe(true);
    expect(phases.has('break-away')).toBe(true);
    expect(fired).toBeGreaterThan(0);
    expect(maxBank).toBeGreaterThan(0.15);
  });

  it('flies an escort orbit with banking when no target exists', () => {
    const craft = { at: [680, 0, 0], velocity: [0, 0, -200], phase: 0.5 };
    for (let i = 0; i < 120; i++) {
      const res = stepFighterDogfight(craft, null, [0, 0, 0], 0.05, { maxSpeed: 300, time: i * 0.05 });
      expect(res.phase).toBe('escort');
      expect(res.fireReady).toBe(false);
    }
    const r = Math.hypot(craft.at[0], craft.at[2]);
    expect(r).toBeGreaterThan(200);
    expect(r).toBeLessThan(1200);
  });

  it('emits staggered salvos and waits for reload between volleys', () => {
    const salvo = createSalvoState({ wait: 0.5 });
    const hits = [];
    for (let i = 0; i < 60; i++) {
      const t = (i + 1) * 0.1;
      const r = stepSalvo(salvo, 0.1, { shots: 3, gap: 0.2, reload: 2.0 });
      if (r.fire) hits.push({ t: Number(t.toFixed(2)), index: r.index, last: r.last });
    }
    expect(hits.slice(0, 3)).toEqual([
      { t: 0.5, index: 0, last: false },
      { t: 0.7, index: 1, last: false },
      { t: 0.9, index: 2, last: true },
    ]);
    expect(hits[3]).toEqual({ t: 2.9, index: 0, last: false });
  });
});
