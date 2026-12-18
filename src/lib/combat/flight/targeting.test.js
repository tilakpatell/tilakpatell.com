import { describe, expect, it } from 'vitest';
import { mapLength } from '../../../data/hulls';
import { AIM, ASSIST_BY, FRICTION, HELP_BY, REACH, aimFriction, cycleSubtarget, helpCone, leadQuality, solve, aimPoint, convergeFrom, aimHand, helpAt, trackNudge, aimAngles, assist, assistAmount, bearing, dirTo, edgeOf, intercept, nose, onScreen, sideOf, sweptHit, track } from './targeting';

const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, speed: 0 }; // nose along −z
const hunter = (id, at, vel = [0, 0, 0]) => ({ id, at, vel, size: 0.3 });
// a lock followed for `seconds`, the same scene each step
const follow = (s, cands, lock, seconds, opts) => {
  for (let t = 0; t < seconds; t += 1 / 60) lock = track(s, cands, lock, 1 / 60, opts);
  return lock;
};

describe('where the guns meet (aimPoint, convergeFrom)', () => {
  it('is AIM.converge out along the nose, inside the bolts’ own reach', () => {
    expect(aimPoint(ship).map((v) => v + 0)).toEqual([0, 0, -AIM.converge]);
    expect(aimPoint({ x: 1, y: 2, z: 3, heading: 0, pitch: 0 }, 10)).toEqual([1, 2, -7]);
    expect(AIM.converge).toBeLessThan(AIM.bolt * AIM.life);
    expect(AIM.converge).toBeLessThanOrEqual(AIM.range);
  });
  it('sends a bolt from any muzzle through that point, and one from the middle straight down the nose', () => {
    for (const m of [[0.3, 0, 0], [-0.3, 0.05, -0.1], [0, -0.2, 0.2]]) {
      const d = convergeFrom(m, ship);
      expect(Math.hypot(...d)).toBeCloseTo(1, 9);
      const t = (-AIM.converge - m[2]) / d[2];
      expect(m[0] + d[0] * t).toBeCloseTo(0, 9);
      expect(m[1] + d[1] * t).toBeCloseTo(0, 9);
    }
    const d = convergeFrom({ x: 0, y: 0, z: -0.16 }, ship);
    expect(d[0]).toBeCloseTo(0, 12);
    expect(d[2]).toBeCloseTo(-1, 12);
  });
});

describe('the nose', () => {
  it('points along the heading, tipped by the pitch', () => {
    expect(nose(ship)).toEqual([-0, 0, -1]);
    const [x, y, z] = nose({ heading: Math.PI / 2, pitch: 0.5 });
    expect(x).toBeCloseTo(-Math.cos(0.5), 6);
    expect(y).toBeCloseTo(Math.sin(0.5), 6);
    expect(z).toBeCloseTo(0, 6);
  });

  it('measures how far something is off it', () => {
    expect(bearing(ship, [0, 0, -10]).off).toBeCloseTo(0, 6);
    expect(bearing(ship, [10, 0, 0]).off).toBeCloseTo(Math.PI / 2, 6);
    expect(bearing(ship, { x: 0, y: 0, z: 10 }).off).toBeCloseTo(Math.PI, 6);
    expect(bearing(ship, [3, 4, 0]).dist).toBe(5);
    expect(dirTo(ship, [0, 0, -7])).toEqual([0, 0, -1]);
  });
});

describe('the lock', () => {
  it('picks up the hunter nearest the nose, within range, and nothing far off it', () => {
    const near = hunter('a', [1, 0, -20]); // just off the nose
    const wide = hunter('b', [15, 0, -10]); // well off to the side
    const far = hunter('c', [0, 0, -(AIM.range + 10)]);
    expect(track(ship, [wide, near, far], null, 1 / 60)?.id).toBe('a');
    expect(track(ship, [wide], null, 1 / 60)).toBeNull();
    expect(track(ship, [far], null, 1 / 60)).toBeNull();
    expect(track(ship, [], null, 1 / 60)).toBeNull();
  });

  it('holds on while the target swings out past the pick-up cone, and drops it once it is well away', () => {
    const lock = track(ship, [hunter('a', [0, 0, -20])], null, 1 / 60);
    // out past the pick-up cone but inside the hold: kept
    const swung = hunter('a', [20 * Math.sin(0.6), 0, -20 * Math.cos(0.6)]);
    expect(track(ship, [swung], lock, 1 / 60)).toMatchObject({ id: 'a', out: 0 });
    expect(follow(ship, [swung], lock, 3)?.id).toBe('a'); // (for as long as there's nothing better ahead)
    expect(track(ship, [swung], null, 1 / 60)).toBeNull(); // (it would not be picked up from there)
    // behind: a moment's grace, then gone
    const behind = hunter('a', [0, 0, 20]);
    expect(track(ship, [behind], lock, 1 / 60)?.id).toBe('a');
    expect(follow(ship, [behind], lock, AIM.lose * 0.5)?.id).toBe('a');
    expect(follow(ship, [behind], lock, AIM.lose + 0.2)).toBeNull();
    // back in before the grace runs out: held, the clock reset
    const half = follow(ship, [behind], lock, AIM.lose * 0.5);
    expect(track(ship, [hunter('a', [0, 0, -20])], half, 1 / 60)).toEqual({ id: 'a', out: 0 });
  });

  it('lets go when the target is gone, and picks up another', () => {
    const lock = track(ship, [hunter('a', [0, 0, -20])], null, 1 / 60);
    expect(track(ship, [], lock, 1 / 60)).toBeNull();
    expect(track(ship, [hunter('b', [2, 0, -15])], lock, 1 / 60)?.id).toBe('b');
  });

  it('cycles round the hunters ahead, nearest the nose first', () => {
    const cands = [hunter('a', [0, 0, -20]), hunter('b', [5, 0, -20]), hunter('c', [-9, 0, -20]), hunter('d', [0, 0, 20])];
    let lock = track(ship, cands, null, 1 / 60);
    expect(lock.id).toBe('a');
    lock = track(ship, cands, lock, 1 / 60, { cycle: true });
    expect(lock.id).toBe('b');
    lock = track(ship, cands, lock, 1 / 60, { cycle: true });
    expect(lock.id).toBe('c');
    lock = track(ship, cands, lock, 1 / 60, { cycle: true }); // round again (never the one behind)
    expect(lock.id).toBe('a');
  });

  it('prefers the hunter coming at you over one as near the nose that is not', () => {
    const calm = { ...hunter('a', [1.5, 0, -20]) };
    const coming = { ...hunter('b', [-1.6, 0, -20]), threat: 1 };
    expect(track(ship, [calm, coming], null, 1 / 60)?.id).toBe('b');
  });

  it('moves straight on to the next one round the nose when its target goes down', () => {
    const lock = track(ship, [hunter('a', [0, 0, -20])], null, 1 / 60);
    // the next is out past the pick-up cone, but well inside the hold
    const next = hunter('b', [20 * Math.sin(0.6), 0, -20 * Math.cos(0.6)]);
    expect(track(ship, [next], lock, 1 / 60)?.id).toBe('b');
    // (a fresh look from nothing would not have picked it up)
    expect(track(ship, [next], null, 1 / 60)).toBeNull();
  });

  it('gives up one that has swung wide for another squarely ahead, after a moment', () => {
    const lock = track(ship, [hunter('a', [0, 0, -20])], null, 1 / 60);
    const swung = hunter('a', [20 * Math.sin(0.6), 0, -20 * Math.cos(0.6)]); // inside the hold, off the nose
    const ahead = hunter('b', [0.5, 0, -12]);
    // not at once (a dogfight swings about)
    expect(follow(ship, [swung, ahead], lock, AIM.swap * 0.5)?.id).toBe('a');
    expect(follow(ship, [swung, ahead], lock, AIM.swap + 0.1)).toEqual({ id: 'b', out: 0 });
    // and the same for one that's flown out of the bolts' reach, dead ahead
    const far = hunter('a', [0, 0, -(AIM.range + 8)]);
    expect(follow(ship, [far, ahead], lock, AIM.swap + 0.1)?.id).toBe('b');
    // back onto the nose in time: the moment starts over
    const nearly = follow(ship, [swung, ahead], lock, AIM.swap * 0.8);
    const back = track(ship, [hunter('a', [0, 0, -20]), ahead], nearly, 1 / 60);
    expect(back).toEqual({ id: 'a', out: 0 });
    // one picked by hand stays, whatever else is ahead
    expect(follow(ship, [swung, ahead], { id: 'a', out: 0, manual: true }, 3)).toEqual({ id: 'a', out: 0, manual: true });
  });

  it('holds a lock picked by hand for longer before letting it go', () => {
    const lock = { id: 'a', out: 0, manual: true };
    const behind = hunter('a', [0, 0, 20]);
    expect(follow(ship, [behind], lock, AIM.lose + 0.2)?.id).toBe('a');
    expect(follow(ship, [behind], lock, AIM.loseManual + 0.2)).toBeNull();
  });

  it('keeps a lock picked by hand past 78 for its grace; one the guns picked goes at once', () => {
    const far = hunter('a', [0, 0, -79]); // (past AIM.range × 1.3, 78)
    const lock = { id: 'a', out: 0, manual: true };
    expect(track(ship, [far], lock, 1 / 60)).toEqual({ id: 'a', out: 1 / 60, manual: true });
    expect(follow(ship, [far], lock, AIM.loseManual - 0.2)?.id).toBe('a');
    expect(follow(ship, [far], lock, AIM.loseManual + 0.2)).toBeNull();
    // (back in before it runs out: the clock reset)
    expect(track(ship, [hunter('a', [0, 0, -20])], follow(ship, [far], lock, 2), 1 / 60)).toEqual({ id: 'a', out: 0, manual: true });
    expect(track(ship, [far], { id: 'a', out: 0 }, 1 / 60)).toBeNull();
  });

  it('cycles the other way round too', () => {
    const cands = [hunter('a', [0, 0, -20]), hunter('b', [5, 0, -20]), hunter('c', [-9, 0, -20])];
    let lock = track(ship, cands, null, 1 / 60);
    lock = track(ship, cands, lock, 1 / 60, { cycle: -1 });
    expect(lock.id).toBe('c');
    lock = track(ship, cands, lock, 1 / 60, { cycle: -1 });
    expect(lock.id).toBe('b');
  });

  it('marks a lock moved on to by hand as picked by hand', () => {
    const cands = [hunter('a', [0, 0, -20]), hunter('b', [5, 0, -20])];
    const lock = track(ship, cands, track(ship, cands, null, 1 / 60), 1 / 60, { cycle: true });
    expect(lock).toMatchObject({ id: 'b', manual: true });
  });
});

describe('the sight is never empty while something is on you (the space combat design, §3.2 and §3.3)', () => {
  const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
  const behind = (o = {}) => ({ id: 'b', at: { x: 0, y: 0, z: 20 }, vel: { x: 0, y: 0, z: 0 }, size: 0.3, ...o });
  it('takes the nearest one after you when nothing is ahead to pick up, as the guns’ own pick', () => {
    const far = behind({ id: 'far', at: { x: 0, y: 0, z: 40 }, after: true });
    const near = behind({ id: 'near', at: { x: 5, y: 0, z: 12 }, threat: 1 });
    const lock = track(ship, [far, near], null, 0.016);
    expect(lock).toEqual({ id: 'near', out: 0 });
    expect(lock.manual).toBeUndefined();
  });
  it('takes nothing behind that is not after you: a pack after someone else, a friend, a rock', () => {
    expect(track(ship, [behind()], null, 0.016)).toBeNull();
    expect(track(ship, [behind({ after: true, side: 'neutral' })], null, 0.016)).toBeNull();
    expect(track(ship, [behind({ threat: 1, side: 'friend' })], null, 0.016)).toBeNull();
  });
  it('still picks up what is ahead first', () => {
    const ahead = { id: 'a', at: { x: 0, y: 0, z: -30 }, vel: { x: 0, y: 0, z: 0 }, size: 0.3 };
    expect(track(ship, [behind({ threat: 1 }), ahead], null, 0.016).id).toBe('a');
  });
  it('takes nothing after you that is past the look’s range', () => {
    expect(track(ship, [behind({ after: true, at: { x: 0, y: 0, z: AIM.range * 1.3 + 1 } })], null, 0.016)).toBeNull();
  });
  it('keeps one after you behind the ship for as long as it stays after you, and lets go by the old grace once it is not', () => {
    const b = behind({ after: true });
    let lock = track(ship, [b], null, 0.016);
    for (let i = 0; i < 400; i++) lock = track(ship, [b], lock, 0.016); // (over six seconds: three times the grace)
    expect(lock).toMatchObject({ id: 'b', out: 0 });
    b.after = false;
    for (let i = 0; i < 200 && lock; i++) lock = track(ship, [b], lock, 0.016);
    expect(lock).toBeNull();
  });
  it('gives one kept behind up for another squarely ahead, after the swap’s moment', () => {
    const b = behind({ after: true });
    const ahead = { id: 'a', at: { x: 0, y: 0, z: -30 }, vel: { x: 0, y: 0, z: 0 }, size: 0.3 };
    let lock = track(ship, [b], null, 0.016);
    for (let t = 0; t < AIM.swap + 0.1; t += 0.016) lock = track(ship, [b, ahead], lock, 0.016);
    expect(lock.id).toBe('a');
  });
  it('weighs a near ship that fills the sight over a dot nearer the nose’s line', () => {
    const big = { id: 'big', at: { x: 1.2, y: 0, z: -4 }, vel: { x: 0, y: 0, z: 0 }, size: 3 };
    const dot = { id: 'dot', at: { x: 9, y: 0, z: -36 }, vel: { x: 0, y: 0, z: 0 }, size: 0.3 };
    expect(track(ship, [dot, big], null, 0.016).id).toBe('big');
  });
});

describe('the guns', () => {
  it('reach well past where the hunters open fire (16 out)', () => {
    expect(AIM.bolt * AIM.life).toBeGreaterThan(30);
    expect(AIM.range).toBeGreaterThanOrEqual(AIM.bolt * AIM.life);
  });

  it('are fast enough to catch the quickest hunter crossing the nose, soon', () => {
    const p = intercept(ship, AIM.bolt, [0, 0, -20], [26, 0, 0]);
    expect(p).not.toBeNull();
    expect(p.t).toBeLessThan(AIM.life);
    // and the lead is a modest angle off the target, not a wild guess
    expect(Math.atan2(p.x, -p.z)).toBeLessThan(0.5);
  });
});

describe('the lead', () => {
  it('is the target itself when it sits still', () => {
    const p = intercept(ship, 20, [0, 0, -10], [0, 0, 0]);
    expect(p.x).toBeCloseTo(0, 6);
    expect(p.z).toBeCloseTo(-10, 6);
    expect(p.t).toBeCloseTo(0.5, 6);
  });

  it('is out ahead of a target crossing the nose, where the bolt meets it', () => {
    const vel = [6, 0, 0];
    const p = intercept(ship, 20, [0, 0, -10], vel);
    expect(p.x).toBeGreaterThan(0);
    // the bolt and the target get there together
    expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(20 * p.t, 6);
    expect(p.x).toBeCloseTo(vel[0] * p.t, 6);
  });

  it('has no answer for a target it can never catch', () => {
    expect(intercept(ship, 20, [0, 0, -10], [0, 0, -30])).toBeNull();
    expect(intercept(ship, 20, [0, 0, -10], [0, 0, -20])).toBeNull(); // (exactly as fast: never closes)
  });

  it('catches a target running away slower than the bolt', () => {
    const p = intercept(ship, 20, [0, 0, -10], [0, 0, -10]);
    expect(p.t).toBeCloseTo(1, 6);
    expect(p.z).toBeCloseTo(-20, 6);
  });
});

describe('the lead round a turn (solve, the space combat design §3.4)', () => {
  const from = { x: 0, y: 0, z: 0 };
  // a fighter 30 out, crossing at 9 a second and turning at 2.5 rad/s toward the ship: where it truly is `t` on
  const R = 9 / 2.5;
  const truth = (t) => ({ x: R * Math.sin(2.5 * t), y: 0, z: -30 + R * (1 - Math.cos(2.5 * t)) });
  const at = truth(0);
  const vel = { x: 9, y: 0, z: 0 };
  const acc = { x: 0, y: 0, z: 9 * 2.5 }; // (toward the middle of its circle)
  const missOf = (lead) => {
    const p = truth(lead.t);
    return Math.hypot(lead.x - p.x, lead.y - p.y, lead.z - p.z);
  };
  it('is the straight line’s answer, to the last bit, for a target that is not turning', () => {
    expect(solve(from, AIM.bolt, at, vel)).toEqual(intercept(from, AIM.bolt, at, vel));
    expect(solve(from, AIM.bolt, at, vel, { x: 0, y: 0, z: 0 })).toEqual(intercept(from, AIM.bolt, at, vel));
    expect(solve(from, 5, at, { x: 0, y: 0, z: -20 }, acc)).toBeNull(); // (one it can never catch: no answer, as before)
  });
  it('meets a turning fighter inside its own length where the straight line misses it by more than that', () => {
    const straight = missOf(intercept(from, AIM.bolt, at, vel));
    const round = missOf(solve(from, AIM.bolt, at, vel, acc));
    expect(straight).toBeGreaterThan(0.6); // (a TIE is 0.3 long, and hit within 0.39 of its middle)
    expect(round).toBeLessThan(0.3);
    expect(round).toBeLessThan(straight / 2);
  });
  it('is a point a bolt fired now reaches as the target does', () => {
    const lead = solve(from, AIM.bolt, at, vel, acc);
    expect(Math.hypot(lead.x, lead.y, lead.z) / AIM.bolt).toBeCloseTo(lead.t, 2);
  });
});

describe('how far a lead is to be trusted (leadQuality)', () => {
  it('is whole with no miss, nothing once the miss is as big as the shot’s forgiveness, and never outside 0 to 1', () => {
    expect(leadQuality(0, 0.3)).toBe(1);
    expect(leadQuality(0.27, 0.3)).toBe(0);
    expect(leadQuality(0.1, 0.3)).toBeLessThan(leadQuality(0.05, 0.3));
    expect(leadQuality(0.2, 3)).toBeGreaterThan(leadQuality(0.2, 0.3)); // (a big ship forgives more)
    for (const m of [0, 0.01, 1, 1e6, -3, NaN]) expect(leadQuality(m, 0.3) >= 0 && leadQuality(m, 0.3) <= 1).toBe(true);
  });
});

describe('the help measured in the target (helpCone, the design’s §3.5)', () => {
  const deg = (d) => (d * Math.PI) / 180;
  it('keeps each hand’s old answer at 20 units: a mouse 0.5° and not 3°, a pad 2.5° and not 7°, touch 4.5° and not 11°', () => {
    for (const [hand, yes, no] of [['mouse', 0.5, 3], ['pad', 2.5, 7], ['touch', 4.5, 11]]) {
      const c = helpCone(hand, 0.3, 20);
      expect(c.assist, hand).toBeGreaterThan(deg(yes));
      expect(c.edge, hand).toBeLessThan(deg(no));
    }
    // At a TIE's true length on MAP_METRE (7.24 m = 0.1955), a pad at 20 units stays on ASSIST_BY.pad's envelope
    const tie = helpCone('pad', mapLength('tie'), 20);
    expect(tie.assist).toBeGreaterThan(deg(2.8));
    expect(tie.assist).toBeLessThan(deg(3.0));
    expect(tie.edge).toBeLessThan(deg(6.6));
  });
  it('widens as the target fills the sight for a mouse and a pad, and is never under the hand’s floor', () => {
    for (const hand of Object.keys(HELP_BY)) {
      const far = helpCone(hand, 0.3, 50);
      const near = helpCone(hand, 0.3, 7);
      if (hand === 'touch') expect(near.assist, hand).toBe(far.assist); // (a thumb keeps the cone it had: the fight bench holds it)
      else expect(near.assist, hand).toBeGreaterThan(far.assist);
      expect(far.assist, hand).toBeGreaterThanOrEqual(HELP_BY[hand].floor);
      expect(near.edge, hand).toBeGreaterThan(near.assist);
      expect(helpCone(hand, 0, 10).assist, hand).toBe(HELP_BY[hand].floor); // (no size: the floor alone)
    }
    expect(helpCone('touch', 0.3, 7).assist).toBeCloseTo(ASSIST_BY.touch.assist, 9);
  });
  it('gives a mouse onto a fighter at the range the fight is flown a little over its own width, where it had 0.7°', () => {
    const c = helpCone('mouse', 0.3, 7);
    expect(c.assist).toBeGreaterThan(deg(2));
    expect(c.assist).toBeLessThan(deg(2.6));
    expect(c.nudge).toBe(false);
    expect(c.friction).toBe(false);
  });
  it('keeps mouse friction off (1.0) and enables subtle friction for pad and touch', () => {
    for (const [hand, friction] of [['mouse', false], ['pad', true], ['touch', true]]) {
      expect(HELP_BY[hand].friction, hand).toBe(friction);
      expect(ASSIST_BY[hand].friction, hand).toBe(friction);
      expect(helpCone(hand, 0.3, 15).friction, hand).toBe(friction);
    }
    expect(helpCone('stylus', 0.3, 15).friction).toBe(false); // (an unknown hand is a mouse's)
  });
  it('orders the hands: a thumb more than a pad, a pad more than a mouse; an unknown hand a mouse’s', () => {
    const [m, p, t] = ['mouse', 'pad', 'touch'].map((h) => helpCone(h, 0.3, 15).assist);
    expect(t).toBeGreaterThan(p);
    expect(p).toBeGreaterThan(m);
    expect(helpCone('stylus', 0.3, 15)).toEqual(helpCone('mouse', 0.3, 15));
  });
});

describe('the help onto the lead', () => {
  const ahead = [0, 0, -1];
  const off = (a) => [Math.sin(a), 0, -Math.cos(a)];

  it('bends a shot all the way inside the assist cone, and not at all past the edge', () => {
    expect(assist(ahead, off(AIM.assist * 0.5))).toEqual(off(AIM.assist * 0.5));
    expect(assist(ahead, off(AIM.assistEdge + 0.1))).toEqual(ahead);
  });

  it('bends it part of the way in between, and keeps it a unit vector', () => {
    const mid = (AIM.assist + AIM.assistEdge) / 2;
    const d = assist(ahead, off(mid));
    expect(Math.hypot(...d)).toBeCloseTo(1, 6);
    const a = Math.atan2(d[0], -d[2]);
    expect(a).toBeGreaterThan(0.1 * mid);
    expect(a).toBeLessThan(0.9 * mid);
  });

  it('follows the aim-assist setting: none when off, the full bend further out when strong', () => {
    const want = off(AIM.assist * 1.25); // just past the usual full-bend cone
    expect(assist(ahead, want, 0)).toEqual(ahead);
    expect(assist(ahead, want, 1)).not.toEqual(want);
    expect(assist(ahead, want, 1.6)).toEqual(want);
  });

  it('forgives a little more up and down than side to side', () => {
    const a = AIM.assist * 1.15;
    const up = [0, Math.sin(a), -Math.cos(a)];
    expect(assist(ahead, up)).toEqual(up);
    expect(assist(ahead, off(a))).not.toEqual(off(a));
  });

  it('says how much of the bend a shot gets: all of it, some, or none', () => {
    expect(assistAmount(ahead, off(AIM.assist * 0.5))).toBe(1);
    const mid = assistAmount(ahead, off((AIM.assist + AIM.assistEdge) / 2));
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(0.9);
    expect(assistAmount(ahead, off(AIM.assistEdge + 0.1))).toBe(0);
    expect(assistAmount(ahead, off(AIM.assist * 0.5), 0)).toBe(0);
  });

  it('turns a direction back into a heading and a pitch', () => {
    expect(aimAngles([0, 0, -1])).toEqual({ heading: -0, pitch: 0 });
    const { heading, pitch } = aimAngles(nose({ heading: 1.2, pitch: -0.3 }));
    expect(heading).toBeCloseTo(1.2, 6);
    expect(pitch).toBeCloseTo(-0.3, 6);
  });
});

describe('the edge of the screen', () => {
  const rect = { x: 0, y: 100, w: 1000, h: 600 };

  // (the thing's projected point: screen px, and its depth in front of the camera; the middle here is 500, 400)
  it('puts a marker on the border, in from the edge, on the line out to the thing', () => {
    const right = edgeOf({ x: 1000, y: 400, z: 5 }, rect);
    expect(right).toEqual({ x: 1000 - 28, y: 400, angle: 0 });
    const up = edgeOf({ x: 500, y: 100, z: 5 }, rect);
    expect(up.x).toBe(500);
    expect(up.y).toBe(100 + 28);
    expect(up.angle).toBeCloseTo(-Math.PI / 2, 6);
    const corner = edgeOf({ x: 800, y: 700, z: 5 }, rect);
    expect(corner.y).toBeCloseTo(400 + 272, 6);
    expect(corner.x).toBeCloseTo(772, 6);
  });

  it('turns the way round for a thing behind the camera, which projects through the middle', () => {
    const behind = edgeOf({ x: 1000, y: 400, z: -5 }, rect);
    expect(behind.x).toBe(28);
    expect(behind.y).toBe(400);
    expect(Math.abs(behind.angle)).toBeCloseTo(Math.PI, 6);
  });

  it('knows what is on the screen', () => {
    expect(onScreen({ x: 500, y: 400, z: 10 }, rect)).toBe(true);
    expect(onScreen({ x: 500, y: 400, z: -1 }, rect)).toBe(false); // behind the camera
    expect(onScreen({ x: 5, y: 400, z: 10 }, rect)).toBe(false); // too near the edge
    expect(onScreen({ x: 500, y: 690, z: 10 }, rect)).toBe(false);
    expect(onScreen({ x: 500, y: 690, z: 10 }, rect, 5)).toBe(true); // a margin of its own
  });
});

describe('a hit', () => {
  it('counts a bolt that passes through a target crossing its path during the frame', () => {
    // where the target ends up the bolt has already passed, but they met halfway
    const k = sweptHit([0, 0, 0], [0, 0, -1], [-0.5, 0, -0.5], [0.5, 0, -0.5], 0.3);
    expect(k).toBeCloseTo(0.5, 6);
  });

  it('misses a target that moves out of the way first', () => {
    expect(sweptHit([0, 0, 0], [0, 0, -1], [0, 0, -0.4], [0, 2, -0.4], 0.3)).toBeNull();
  });

  it('counts one the bolt and the target close on head on, even faster than a frame', () => {
    // closing at 80 a second, a sixtieth of a second: they pass through each other
    expect(sweptHit([0, 0, 0], [0, 0, -1], [0, 0.1, -1.2], [0, 0.1, -0.1], 0.3)).not.toBeNull();
  });
});


describe('the nose following the lock', () => {
  const s = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 5 };
  it('nudges the stick toward a target off to the right, and up toward one above', () => {
    const right = trackNudge(s, [3, 0, -20]);
    expect(right.turn).toBeGreaterThan(0.05);
    expect(Math.abs(right.climb)).toBeLessThan(1e-6);
    const up = trackNudge(s, [0, 3, -20]);
    expect(up.climb).toBeGreaterThan(0.05);
    expect(Math.abs(up.turn)).toBeLessThan(1e-6);
    const left = trackNudge(s, [-3, -3, -20]);
    expect(left.turn).toBeLessThan(0);
    expect(left.climb).toBeLessThan(0);
  });

  it('is never more than its share of the stick, and grows with the angle off', () => {
    const near = trackNudge(s, [0.5, 0, -20]);
    const far = trackNudge(s, [4, 0, -20]);
    expect(far.turn).toBeGreaterThan(near.turn);
    expect(far.turn).toBeLessThanOrEqual(AIM.trackMax + 1e-9);
    // well off (past where the gain saturates, inside where it fades): the cap, and no more
    const off = (AIM.trackCone * 0.6 + 1 / AIM.trackGain) / 2;
    expect(1 / AIM.trackGain).toBeLessThan(AIM.trackCone * 0.6); // (the test's angle is in the flat part)
    const capped = trackNudge(s, [Math.tan(off) * 20, 0, -20]);
    expect(capped.turn).toBeCloseTo(AIM.trackMax, 9);
    expect(trackNudge(s, [Math.tan(off) * 20, 0, -20], 1.6).turn).toBeCloseTo(AIM.trackMax * 1.6, 9);
    expect(trackNudge(s, [0, 0, -20])).toEqual({ turn: 0, climb: 0 });
  });

  it('lets go past the cone, and fades toward its edge', () => {
    const inside = trackNudge(s, [Math.tan(AIM.trackCone * 0.5) * 20, 0, -20]);
    const edge = trackNudge(s, [Math.tan(AIM.trackCone * 0.95) * 20, 0, -20]);
    expect(inside.turn).toBeGreaterThan(edge.turn);
    expect(edge.turn).toBeGreaterThan(0);
    expect(trackNudge(s, [Math.tan(AIM.trackCone * 1.2) * 20, 0, -20])).toEqual({ turn: 0, climb: 0 });
    expect(trackNudge(s, [0, 0, 20])).toEqual({ turn: 0, climb: 0 }); // (behind)
  });

  it('follows the setting: none when off, more when strong', () => {
    expect(trackNudge(s, [3, 0, -20], 0)).toEqual({ turn: 0, climb: 0 });
    expect(trackNudge(s, [1, 0, -20], 1.6).turn).toBeGreaterThan(trackNudge(s, [1, 0, -20], 1).turn);
  });

  it('works in the ship’s own frame: rolled on its side, a target above is a turn, not a climb', () => {
    const rolled = { ...s, bank: Math.PI / 2 }; // rolled right: its up points right
    const n = trackNudge(rolled, [0, 3, -20]);
    expect(Math.abs(n.climb)).toBeLessThan(1e-6);
    expect(n.turn).toBeLessThan(-0.05); // (the ship's left is up, now)
    const climbing = { ...s, pitch: 0.5 };
    const ahead = trackNudge(climbing, [0, Math.sin(0.5) * 20, -Math.cos(0.5) * 20]);
    expect(Math.abs(ahead.turn) + Math.abs(ahead.climb)).toBeLessThan(1e-6);
  });

  it('lets go for the pilot pushing the other way, however lightly, and not for one pushing with it', () => {
    const n = trackNudge(s, [3, 1, -20]);
    const against = trackNudge(s, [3, 1, -20], 1, { turn: -1, climb: 0 });
    expect(against.turn).toBe(0);
    expect(against.climb).toBe(n.climb);
    // a light push the other way is still the pilot's: the ship never turns against it
    for (const push of [-0.05, -0.2, -0.5]) {
      const light = trackNudge(s, [3, 1, -20], 1.6, { turn: push, climb: push });
      expect(light).toEqual({ turn: 0, climb: 0 });
      expect(push + light.turn).toBeLessThan(0);
    }
    // a hand resting a hair off centre isn't a push
    expect(trackNudge(s, [3, 1, -20], 1, { turn: -0.01, climb: 0.01 })).toEqual(n);
    const withIt = trackNudge(s, [3, 1, -20], 1, { turn: 1, climb: 1 });
    expect(withIt).toEqual(n);
  });
});

describe('out records', () => {
  it('fills an out record when given one', () => {
    const o = [9, 9, 9];
    expect(nose({ heading: 0, pitch: 0 }, o)).toBe(o);
    expect(o).toEqual([-0, 0, -1]);
    const e = { x: 0, y: 0, angle: 0 };
    expect(edgeOf({ x: 101, y: 50, z: 1 }, { x: 0, y: 0, w: 200, h: 100 }, 28, e)).toBe(e);
    expect(e).toEqual({ x: 172, y: 50, angle: 0 });
  });
});

describe('the T ring', () => {
  const [a, b, d] = [hunter('a', [0, 0, -20]), hunter('b', [5, 0, -20]), hunter('d', [2, 0, -30])];
  const facing = (t) => ({ ...ship, heading: aimAngles(dirTo(ship, t.at)).heading }); // (the nose on it)
  it('drops the gone, appends the new, never re-sorts', () => {
    const ring = ['a', 'b', 'c']; // (c gone since the last press, d new)
    let lock = { id: 'b', out: 0, manual: true };
    const ids = [facing(b), facing(d), ship].map((s, i) => (lock = track(s, [a, b, d], lock, 1 / 60, { cycle: [true, true, -1][i], ring })).id);
    expect([ids, ring]).toEqual([['d', 'a', 'd'], ['a', 'b', 'd']]);
  });
});

describe('the help by the hand that aims (the living cast’s lane B)', () => {
  const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0 };
  const off = (deg, d = 20) => [Math.sin((deg * Math.PI) / 180) * d, 0, -Math.cos((deg * Math.PI) / 180) * d];
  const unitTo = (p) => dirTo(ship, p);

  it('gives a mouse a bend no wider than a fighter looks, a pad more, touch more again, and none of them the old 8°', () => {
    expect(ASSIST_BY.mouse.edge).toBeLessThanOrEqual((2.6 * Math.PI) / 180 + 1e-9);
    expect(ASSIST_BY.mouse.assist).toBeLessThan(ASSIST_BY.pad.assist);
    expect(ASSIST_BY.pad.assist).toBeLessThan(ASSIST_BY.touch.assist);
    for (const c of Object.values(ASSIST_BY)) {
      expect(c.assist).toBeLessThan(AIM.assist);
      expect(c.edge).toBeLessThan(AIM.assistEdge);
      expect(c.edge).toBeGreaterThan(c.assist);
    }
    expect([ASSIST_BY.mouse.nudge, ASSIST_BY.pad.nudge, ASSIST_BY.touch.nudge]).toEqual([false, true, true]);
    // 2° off: a pad bends fully, a mouse part of the way, and not at all by 3°; 4°: a pad part of the way, touch fully
    const n = nose(ship);
    expect(assistAmount(n, unitTo(off(2)), 1, ASSIST_BY.mouse)).toBeGreaterThan(0);
    expect(assistAmount(n, unitTo(off(2)), 1, ASSIST_BY.mouse)).toBeLessThan(1);
    expect(assistAmount(n, unitTo(off(3)), 1, ASSIST_BY.mouse)).toBe(0);
    expect(assistAmount(n, unitTo(off(2)), 1, ASSIST_BY.pad)).toBe(1);
    expect(assistAmount(n, unitTo(off(4)), 1, ASSIST_BY.pad)).toBeGreaterThan(0);
    expect(assistAmount(n, unitTo(off(4)), 1, ASSIST_BY.pad)).toBeLessThan(1);
    expect(assistAmount(n, unitTo(off(4)), 1, ASSIST_BY.touch)).toBe(1);
    expect(assistAmount(n, unitTo(off(7)), 1, ASSIST_BY.pad)).toBe(0);
    // (the menu’s setting still scales it)
    expect(assistAmount(n, unitTo(off(4)), 0, ASSIST_BY.touch)).toBe(0);
  });

  it('fades all help past the guns’ effective reach', () => {
    expect(helpAt(0)).toBe(1);
    expect(helpAt(REACH.full)).toBe(1);
    expect(helpAt((REACH.full + REACH.none) / 2)).toBeCloseTo(0.5, 9);
    expect(helpAt(REACH.none)).toBe(0);
    expect(helpAt(REACH.none + 30)).toBe(0);
  });

  it('names the hand: a controller while one flies, touch where the main pointer is a finger, else a mouse', () => {
    expect([aimHand(), aimHand({ coarse: true }), aimHand({ pad: true }), aimHand({ pad: true, coarse: true })]).toEqual(['mouse', 'touch', 'pad', 'pad']);
  });

  it('gates the nudge on the hand: nothing for an idle stick, and more the harder it pushes toward the lead', () => {
    const lead = { x: 3, y: 2, z: -15 }; // (ahead, right and up)
    const free = trackNudge(ship, lead, 1, null);
    expect(free.turn).toBeGreaterThan(0); // (turn right is positive: the ungated nudge, as it was)
    expect(free.climb).toBeGreaterThan(0);
    expect(trackNudge(ship, lead, 1, null, true)).toEqual({ turn: 0, climb: 0 });
    expect(trackNudge(ship, lead, 1, { turn: 0, climb: 0 }, true)).toEqual({ turn: 0, climb: 0 });
    // (pushing the wrong way, or only on the other axis)
    const right = Math.sign(free.turn);
    expect(trackNudge(ship, lead, 1, { turn: -right * 0.6, climb: 0 }, true)).toEqual({ turn: 0, climb: 0 });
    const turnOnly = trackNudge(ship, lead, 1, { turn: right * 0.6, climb: 0 }, true);
    expect(turnOnly.climb).toBe(0);
    expect(turnOnly.turn).toBeLessThanOrEqual(AIM.gatedMax + 1e-12);
    expect(turnOnly.turn).toBeCloseTo(AIM.gatedMax, 12);
    // C1 continuity across trackDead: no step cliff just past the dead zone
    const justPast = trackNudge(ship, lead, 1, { turn: right * (AIM.trackDead + 0.001), climb: 0 }, true);
    expect(Math.abs(justPast.turn)).toBeLessThan(1e-4);
    // Sovereign mouse bypass: always zero nose hijack
    expect(trackNudge(ship, lead, 1, { turn: right * 0.5, climb: 0.5 }, 'mouse')).toEqual({ turn: 0, climb: 0 });
  });
});

// (lane 2, slice 3: a side on every target, so the pick and the help know a friend from a foe)
describe('a target’s side', () => {
  const at = (id, x, z, more = {}) => ({ id, at: { x, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, size: 0.3, ...more });
  const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0 };

  it('is foe, friend or neutral, and a foe when it says nothing', () => {
    expect([undefined, 'foe', 'friend', 'neutral', 'enemy'].map((side) => sideOf({ side }))).toEqual(['foe', 'foe', 'friend', 'neutral', 'foe']);
    expect(sideOf(null)).toBe('foe');
  });

  it('never picks a friend up, however squarely ahead', () => {
    const lock = track(ship, [at('f', 0, -10, { side: 'friend' })], null, 1 / 60);
    expect(lock).toBeNull();
    expect(track(ship, [at('f', 0, -10, { side: 'friend' }), at('e', 3, -20)], null, 1 / 60).id).toBe('e');
  });

  it('picks a foe before a neutral nearer the nose', () => {
    expect(track(ship, [at('n', 0, -10, { side: 'neutral' }), at('e', 3, -20)], null, 1 / 60).id).toBe('e');
    expect(track(ship, [at('n', 0, -10, { side: 'neutral' })], null, 1 / 60).id).toBe('n'); // (alone, a neutral still)
  });

  it('cycles round foes and neutrals, never a friend', () => {
    const cands = [at('a', 0, -10), at('f', 1, -12, { side: 'friend' }), at('n', -2, -15, { side: 'neutral' })];
    const seen = [];
    let lock = track(ship, cands, null, 1 / 60);
    for (let i = 0; i < 4; i++) {
      lock = track(ship, cands, lock, 1 / 60, { cycle: 1 });
      seen.push(lock.id);
    }
    expect(seen).not.toContain('f');
    expect(new Set(seen)).toEqual(new Set(['a', 'n']));
  });

  it('keeps a friend locked by hand (a tap), to read its card', () => {
    const lock = track(ship, [at('f', 0, -10, { side: 'friend' })], { id: 'f', out: 0, manual: true }, 1 / 60);
    expect(lock?.id).toBe('f');
  });
});

// (lane 2, slice 4: what's on you, picked by a hold of the target key, the pad's RB or the touch Target button)
describe('what’s on you', () => {
  const at = (id, x, z, more = {}) => ({ id, at: { x, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, size: 0.3, ...more });
  const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0, speed: 0 };

  it('picks the nearest one after you, wherever it is, behind too, locked as by hand', () => {
    const cands = [at('ahead', 0, -10), at('far', 0, 40, { threat: 1 }), at('near', 5, 20, { threat: 1 })];
    expect(track(ship, cands, { id: 'ahead', out: 0 }, 1 / 60, { cycle: 'threat' })).toEqual({ id: 'near', out: 0, manual: true });
  });

  it('never picks a friend or a neutral, whatever they’re doing', () => {
    const cands = [at('f', 0, 10, { threat: 1, side: 'friend' }), at('n', 0, 12, { threat: 1, side: 'neutral' }), at('e', 0, 30, { threat: 1 })];
    expect(track(ship, cands, null, 1 / 60, { cycle: 'threat' }).id).toBe('e');
  });

  it('keeps the lock as it was with nothing after you', () => {
    const cands = [at('a', 0, -10)];
    const lock = { id: 'a', out: 0 };
    expect(track(ship, cands, lock, 1 / 60, { cycle: 'threat' })).toBe(lock);
  });
});

describe('the aim friction near the lead (aimFriction)', () => {
  const lead = [0, 0, -1];
  const at = (deg) => [Math.sin((deg * Math.PI) / 180), 0, -Math.cos((deg * Math.PI) / 180)];
  const cone = { assist: 0.02, edge: 0.045, nudge: true };
  it('is 1 with no strength, however close the nose is to the lead', () => {
    expect(aimFriction(lead, lead, cone, 0)).toBe(1);
    expect(aimFriction(lead, lead, cone, -1)).toBe(1);
  });
  it('is the least on the lead itself', () => {
    expect(aimFriction(lead, lead, cone)).toBeCloseTo(FRICTION.least, 9);
    expect(aimFriction(lead, lead, null)).toBeCloseTo(FRICTION.least, 9);
  });
  it('is 1 at and beyond FRICTION.reach times the cone’s edge', () => {
    const edge = (cone.edge * FRICTION.reach * 180) / Math.PI;
    expect(aimFriction(at(edge), lead, cone)).toBe(1);
    expect(aimFriction(at(edge * 2), lead, cone)).toBe(1);
  });
  it('rises monotonically from the lead to the edge', () => {
    const edge = (cone.edge * FRICTION.reach * 180) / Math.PI;
    const f = [0, 0.2, 0.4, 0.6, 0.8].map((k) => aimFriction(at(edge * k), lead, cone));
    for (let i = 1; i < f.length; i++) expect(f[i]).toBeGreaterThan(f[i - 1]);
    expect(f[f.length - 1]).toBeLessThan(1);
  });
  it('is scaled by the strength', () => {
    expect(aimFriction(lead, lead, cone, 0.5)).toBeCloseTo(1 - (1 - FRICTION.least) * 0.5, 9);
  });
});

describe('capital subsystem lock cycling (cycleSubtarget)', () => {
  const parts = [
    { id: 'bridge', kind: 'bridge', hp: 100 },
    { id: 'hangar', kind: 'hangar', hp: 80 },
    { id: 'eng1', kind: 'engine', hp: 60 },
    { id: 'tur1', kind: 'turret', hp: 40 },
    { id: 'dome1', kind: 'shield-dome', hp: 50 },
    { id: 'domeDead', kind: 'dome', hp: 0 },
  ];

  it('cycles live subsystems in priority order and skips destroyed parts', () => {
    expect(cycleSubtarget(parts, null, 1)).toBe('dome1');
    expect(cycleSubtarget(parts, 'dome1', 1)).toBe('tur1');
    expect(cycleSubtarget(parts, 'tur1', 1)).toBe('eng1');
    expect(cycleSubtarget(parts, 'eng1', 1)).toBe('hangar');
    expect(cycleSubtarget(parts, 'hangar', 1)).toBe('bridge');
    expect(cycleSubtarget(parts, 'bridge', 1)).toBe('dome1');
    expect(cycleSubtarget(parts, 'dome1', -1)).toBe('bridge');
    expect(cycleSubtarget([{ id: 'x', kind: 'dome', dead: true }], null, 1)).toBeNull();
    expect(cycleSubtarget([], null, 1)).toBeNull();
  });
});
