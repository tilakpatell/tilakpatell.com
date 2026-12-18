import { describe, expect, it } from 'vitest';
import { applyPose, turnToward, TURN_HALF_LIFE } from './duelFighter';

const near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('a fighter drawn', () => {
  it('turns round over a few frames, never snapped, the short way', () => {
    let yaw = 0, spin = 0, most = 0;
    const target = Math.PI - 0.01; // half a turn, as the rules can step in a frame
    for (let k = 0; k < 60; k++) {
      const [y, s] = turnToward(yaw, spin, target, 1 / 60);
      most = Math.max(most, near(y, yaw));
      yaw = y;
      spin = s;
    }
    // (at most e⁻¹·2ln2/h of the gap a second: under 0.2 rad a frame for half a turn)
    expect(most).toBeLessThan(((2 * Math.LN2) / TURN_HALF_LIFE / Math.E) * Math.PI / 60 + 1e-6);
    expect(near(yaw, target)).toBeLessThan(0.01);
    // across ±π it goes the short way: from 3.0 to −3.0 is 0.28 rad, not 6
    const [y] = turnToward(3.0, 0, -3.0, 1 / 60);
    expect(y > 3.0 || y < -3.0).toBe(true);
  });

  it('stays still on a still frame', () => {
    expect(turnToward(0.4, 2, 1.2, 0)).toEqual([0.4, 2]);
  });

  it('sets each bone and lifts only the hips', () => {
    const bone = () => ({ quaternion: { set(...q) { this.q = q; } }, position: { set(...p) { this.p = p; } } });
    const bones = [bone(), null, bone()];
    const hips = bone();
    applyPose(bones, { q: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0.5, 0.5, 0.5, 0.5]), hip: Float32Array.from([0.3, 0.98, -0.2]) }, hips);
    expect(bones[2].quaternion.q).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(hips.position.p).toEqual([0, Math.fround(0.98), 0]);
  });
});
