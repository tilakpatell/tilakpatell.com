import { describe, expect, it } from 'vitest';
import {
  BAY_LAUNCH_SPEED,
  BAY_SHIPS,
  DESTROYER_LENGTH,
  ESCORT_CAP,
  ESCORT_COOLDOWN,
  ESCORT_WINGS,
  FLAGSHIP_DOCK_REACH,
  canDockFlagship,
  canLaunchKind,
  createFlagshipState,
  escortOrderState,
  escortWingOf,
  flagshipPatrolStep,
  ventralLaunchPose,
} from './bayLaunch';
import { sizeOf } from '../scale';

describe('bayLaunch', () => {
  it('allows launching Imperial TIE craft and every character craft except the Star Destroyer itself', () => {
    for (const s of BAY_SHIPS) {
      expect(canLaunchKind(s.id)).toBe(true);
      expect(sizeOf(s.id)).toBeGreaterThan(0);
    }
    expect(canLaunchKind('tieadvanced')).toBe(true);
    expect(canLaunchKind('tie')).toBe(true);
    expect(canLaunchKind('interceptor')).toBe(true);
    expect(canLaunchKind('destroyer')).toBe(false);
    expect(canLaunchKind('unknown')).toBe(false);
    expect(canLaunchKind(null)).toBe(false);
  });

  it('launches a craft clear below and ahead of the Star Destroyer ventral bay', () => {
    const flagship = createFlagshipState({ x: 100, y: 20, z: -50, heading: 0, pitch: 0, bank: 0 });
    const pose = ventralLaunchPose(flagship, 'falcon');
    expect(pose).not.toBeNull();
    // Heading 0 points along −z, so launched ship sits ahead (−z) and below (−y)
    expect(pose.z).toBeLessThan(flagship.z - DESTROYER_LENGTH * 0.2);
    expect(pose.y).toBeLessThan(flagship.y - DESTROYER_LENGTH * 0.14);
    expect(pose.speed).toBe(BAY_LAUNCH_SPEED);
    expect(pose.heading).toBe(0);
    expect(ventralLaunchPose(flagship, 'destroyer')).toBeNull();
  });

  it('rotates the ventral launch vector with the flagship heading', () => {
    const flagship = createFlagshipState({ x: 0, y: 0, z: 0, heading: Math.PI / 2, pitch: 0, bank: 0 });
    const pose = ventralLaunchPose(flagship, 'xwing');
    // Heading +pi/2 points along −x
    expect(pose.x).toBeLessThan(-DESTROYER_LENGTH * 0.2);
    expect(Math.abs(pose.z)).toBeLessThan(1e-3);
    expect(pose.y).toBeLessThan(0);
  });

  it('keeps the parked flagship holding a smooth station-keeping patrol orbit', () => {
    const start = createFlagshipState({ x: 10, y: 5, z: 20, heading: 0.4, pitch: 0.1, bank: 0 });
    const same = flagshipPatrolStep(start, 0);
    expect(same.x).toBeCloseTo(start.x);
    expect(same.z).toBeCloseTo(start.z);

    let cur = start;
    for (let i = 0; i < 60; i++) cur = flagshipPatrolStep(cur, 0.1);
    const radiusFromAnchor = Math.hypot(cur.x - start.anchorX, cur.z - start.anchorZ);
    expect(radiusFromAnchor).toBeCloseTo(Math.hypot(start.x - start.anchorX, start.z - start.anchorZ), 3);
    expect(Number.isFinite(cur.heading)).toBe(true);
    expect(cur.y).toBe(start.y);
  });

  it('detects docking proximity to the parked Star Destroyer flagship', () => {
    const flagship = createFlagshipState({ x: 0, y: 0, z: 0, heading: 0 });
    const near = canDockFlagship({ x: 0, y: -5, z: -15, heading: 0 }, flagship, 'falcon');
    expect(near.canDock).toBe(true);
    expect(near.near).toBe(true);
    expect(near.distance).toBeLessThan(FLAGSHIP_DOCK_REACH);

    const far = canDockFlagship({ x: 500, y: 0, z: 0, heading: 0 }, flagship, 'falcon');
    expect(far.canDock).toBe(true);
    expect(far.near).toBe(false);

    const alreadyDestroyer = canDockFlagship({ x: 0, y: 0, z: 0, heading: 0 }, flagship, 'destroyer');
    expect(alreadyDestroyer.canDock).toBe(false);
    expect(alreadyDestroyer.near).toBe(false);
  });

  it('enforces cooldown and squadron cap on TIE escort launches', () => {
    expect(ESCORT_WINGS.length).toBeGreaterThanOrEqual(3);
    expect(escortWingOf('interceptor').id).toBe('interceptor');
    expect(escortWingOf('unknown').id).toBe('tie');

    const ready = escortOrderState({ activeCount: 0, lastLaunchAt: -Infinity, now: 10, wingId: 'tie' });
    expect(ready.ready).toBe(true);
    expect(ready.count).toBe(3);
    expect(ready.reason).toBe('ready');

    const cooling = escortOrderState({ activeCount: 3, lastLaunchAt: 10, now: 12, wingId: 'tie' });
    expect(cooling.ready).toBe(false);
    expect(cooling.reason).toBe('cooldown');
    expect(cooling.remaining).toBeCloseTo(ESCORT_COOLDOWN - 2);

    const capped = escortOrderState({ activeCount: ESCORT_CAP, lastLaunchAt: 0, now: 100, wingId: 'tie' });
    expect(capped.ready).toBe(false);
    expect(capped.reason).toBe('cap');
    expect(capped.slots).toBe(0);

    const partial = escortOrderState({ activeCount: ESCORT_CAP - 1, lastLaunchAt: 0, now: 100, wingId: 'tie' });
    expect(partial.ready).toBe(true);
    expect(partial.count).toBe(1);
  });
});
