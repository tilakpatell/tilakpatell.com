import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { closeLoop, loopGap } from './loopSeam';

// a clip of one bone's turn: 0° at the start, a swing, and `end`° at its last key (about y)
const turn = (end, n = 31, dur = 1) => {
  const times = [], values = [];
  const q = new THREE.Quaternion();
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const deg = i === n - 1 ? end : 30 * Math.sin(t * Math.PI * 2) + end * t ** 8;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (deg * Math.PI) / 180);
    times.push(t * dur);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.AnimationClip('walk', dur, [new THREE.QuaternionKeyframeTrack('LeftLeg.quaternion', times, values), new THREE.VectorKeyframeTrack('Hips.position', [0, dur], [0, 1, 0, 0.2, 1, 0])]);
};

describe('loopSeam', () => {
  it('measures the worst bone gap between a clip’s first and last frame', () => {
    const g = loopGap(turn(17));
    expect(g.bone).toBe('LeftLeg');
    expect(g.degrees).toBeCloseTo(17, 0);
  });

  it('eases a looping clip’s tail onto its first frame (the Invincible walk’s 17° hitch at the knee)', () => {
    const clip = turn(17);
    const before = clip.tracks[0].values.slice();
    expect(closeLoop(clip)).toBe(true);
    expect(loopGap(clip).degrees).toBeLessThan(0.01);
    // the start of the cycle is as it was: only the tail moves
    expect(Array.from(clip.tracks[0].values.slice(0, 40))).toEqual(Array.from(before.slice(0, 40)));
  });

  it('leaves a clip that already loops, and positions (a clip that travels), alone', () => {
    const clip = turn(1); // (the game's clips wrap frame to frame about 1° apart: no seam)
    const q = clip.tracks[0].values.slice();
    const p = clip.tracks[1].values.slice();
    expect(closeLoop(clip)).toBe(false);
    expect(Array.from(clip.tracks[0].values)).toEqual(Array.from(q));
    expect(Array.from(clip.tracks[1].values)).toEqual(Array.from(p));
  });

  it('leaves a sparse track alone (two keys: a move, not a cycle with a seam)', () => {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2).toArray();
    const clip = new THREE.AnimationClip('wave', 1, [new THREE.QuaternionKeyframeTrack('LeftArm.quaternion', [0, 1], [0, 0, 0, 1, ...q])]);
    expect(closeLoop(clip)).toBe(false);
  });

  it('plays a cycle whose bone ends half a turn away forward then back (the B2’s idle hand, 178°): no seam, no spin', () => {
    const clip = turn(178);
    const mid = clip.tracks[0].values.slice(0, 60);
    expect(closeLoop(clip)).toBe(true);
    expect(clip.duration).toBeCloseTo(2, 6);
    expect(loopGap(clip).degrees).toBeLessThan(0.01);
    // the first half is the clip as it was, and every step of the way back is one it took going
    expect(Array.from(clip.tracks[0].values.slice(0, 60))).toEqual(Array.from(mid));
    const v = clip.tracks[0].values;
    const n = v.length / 4;
    const p = new THREE.Quaternion();
    const q = new THREE.Quaternion();
    let worst = 0;
    for (let i = 1; i < n; i++) worst = Math.max(worst, p.fromArray(v, (i - 1) * 4).angleTo(q.fromArray(v, i * 4)));
    expect((worst * 180) / Math.PI).toBeLessThan(60);
    // (and it stays so: a second call finds nothing to do)
    expect(closeLoop(clip)).toBe(false);
  });

  it('closes a shared clip once (a second call finds nothing to do)', () => {
    const clip = turn(9);
    expect(closeLoop(clip)).toBe(true);
    expect(closeLoop(clip)).toBe(false);
  });

  it('turns no keyframe the long way round (a quaternion and its negative are one turn)', () => {
    const clip = turn(12);
    const v = clip.tracks[0].values;
    const n = v.length;
    for (let k = 0; k < 4; k++) v[n - 4 + k] = -v[n - 4 + k];
    closeLoop(clip);
    const a = new THREE.Quaternion().fromArray(v, n - 8), b = new THREE.Quaternion().fromArray(v, n - 4);
    expect((a.angleTo(b) * 180) / Math.PI).toBeLessThan(15);
  });
});
