import { describe, expect, it } from 'vitest';
import { ORDNANCE } from './ordnance';
import { COUNTERMEASURE, SEEKER, WARN_TONE, createCountermeasures, deployCountermeasure, hitAngle, incomingOf, nearestOf, seekerStep, stepCountermeasures, warnStep } from './incoming';

const steps = (m, sees, s, dt = 1 / 60) => {
  const out = [];
  for (let i = 0; i < Math.round(s / dt); i++) out.push(seekerStep(m, sees, dt));
  return out;
};

describe('an enemy missile’s seeker', () => {
  it('holds to your grace: the same 0.6 s yours has', () => {
    expect(SEEKER.grace).toBe(ORDNANCE.grace);
  });

  it('comes back on you if you’re back in its sight inside the grace', () => {
    const m = { seek: 3, lost: 0 };
    steps(m, false, SEEKER.grace - 0.1);
    expect(seekerStep(m, true, 1 / 60)).toBe('sees');
    expect(m.seek).toBe(3);
    expect(m.lost).toBe(0);
  });

  it('lets go for good past the grace: shaken once, lost after, blind to you though you come back', () => {
    const m = { seek: 3, lost: 0 };
    const said = steps(m, false, SEEKER.grace + 0.1);
    expect(said.filter((k) => k === 'shaken')).toHaveLength(1);
    expect(said.at(-1)).toBe('lost');
    expect(m.seek).toBe(0);
    expect(seekerStep(m, true, 1 / 60)).toBe('lost');
  });
});

describe('the missiles after you', () => {
  it('of the hunters’ shots, only the missiles whose seekers are still on you', () => {
    const shots = [
      { on: true, missile: true, seek: 3, at: 'you' },
      { on: true, missile: true, seek: 0, at: 'you' }, // (shaken off)
      { on: true, missile: true, seek: 3, at: 'prey' }, // (after someone else)
      { on: false, missile: true, seek: 3, at: 'you' }, // (spent)
      { on: true, missile: false, seek: 0, at: 'you' }, // (a laser)
    ];
    const out = ['left over'];
    expect(incomingOf(shots, out)).toBe(out);
    expect(out).toEqual([shots[0]]);
  });

  it('the nearest, and how far', () => {
    const s = { x: 0, y: 0, z: 0 };
    const list = [{ x: 10, y: 0, z: 0 }, { x: 0, y: 3, z: 4 }, { x: -20, y: 0, z: 0 }];
    const n = nearestOf(list, s);
    expect(n.at).toBe(list[1]);
    expect(n.dist).toBe(5);
    expect(nearestOf([], s)).toBeNull();
    expect(nearestOf(list, null)).toBeNull();
  });
});

describe('the warning’s beat', () => {
  const beeps = (dist, s) => {
    const mem = { next: 0 };
    let n = 0;
    for (let i = 0; i < Math.round(s * 60); i++) if (warnStep(mem, dist, 1 / 60)) n++;
    return n;
  };
  it('quicker as it closes, quiet with none', () => {
    expect(beeps(30, 3)).toBeLessThan(beeps(15, 3));
    expect(beeps(15, 3)).toBeLessThan(beeps(3, 3));
    expect(beeps(3, 1.4)).toBeGreaterThanOrEqual(Math.floor(1.4 / WARN_TONE.quick));
    expect(beeps(null, 3)).toBe(0);
  });
});

describe('where a hit came from (hitAngle)', () => {
  const at = (x, z) => ({ x, y: 0, z });
  it('round the reticle in the ship’s frame: ahead at the top, its right at a quarter, behind at the foot', () => {
    const s = { x: 0, y: 0, z: 0, heading: 0 }; // (the nose along −z, its right +x)
    expect(hitAngle(s, at(0, -5))).toBeCloseTo(0);
    expect(hitAngle(s, at(5, 0))).toBeCloseTo(Math.PI / 2);
    expect(hitAngle(s, at(-5, 0))).toBeCloseTo(-Math.PI / 2);
    expect(Math.abs(hitAngle(s, at(0, 5)))).toBeCloseTo(Math.PI);
  });
  it('turns with the ship: the same point is on another side once you’ve turned', () => {
    const left = at(-5, 0);
    expect(hitAngle({ x: 0, y: 0, z: 0, heading: 0 }, left)).toBeCloseTo(-Math.PI / 2);
    expect(hitAngle({ x: 0, y: 0, z: 0, heading: Math.PI / 2 }, left)).toBeCloseTo(0); // (turned left, it's ahead now)
  });
  it('from straight above: ahead', () => {
    expect(hitAngle({ x: 0, y: 0, z: 0, heading: 1 }, { x: 0, y: 6, z: 0 })).toBe(0);
  });
  // (lane 2, slice 10: the ship's whole orientation, its heading, pitch and bank, not its heading alone)
  it('banked 90° to the right, a hit from the world’s above is at the ship’s left side; to the left, its right', () => {
    const above = { x: 0, y: 6, z: 0 };
    expect(hitAngle({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: Math.PI / 2 }, above)).toBeCloseTo(-Math.PI / 2);
    expect(hitAngle({ x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: -Math.PI / 2 }, above)).toBeCloseTo(Math.PI / 2);
    expect(hitAngle({ x: 0, y: 0, z: 0, heading: 1.1, pitch: 0, bank: Math.PI / 2 }, above)).toBeCloseTo(-Math.PI / 2); // (whichever way it faces)
  });
  it('pitched 60° up, a hit from below and behind is behind, and one from above and ahead is ahead', () => {
    const s = { x: 0, y: 0, z: 0, heading: 0, pitch: Math.PI / 3, bank: 0 };
    expect(Math.abs(hitAngle(s, { x: 0, y: -6, z: 2 }))).toBeCloseTo(Math.PI); // (below and behind)
    expect(Math.abs(hitAngle(s, { x: 0, y: -6, z: -1 }))).toBeCloseTo(Math.PI); // (below and a little ahead on the map: behind the nose, pitched up; the heading alone said ahead)
    expect(hitAngle(s, { x: 0, y: 6, z: 1 })).toBeCloseTo(0); // (above and a little behind on the map: ahead of the nose; the heading alone said behind)
    expect(hitAngle(s, { x: 4, y: 0, z: 0 })).toBeCloseTo(Math.PI / 2); // (its right is still its right)
  });
  it('level, the numbers are today’s: the heading alone', () => {
    const old = (s, at) => {
      const dx = at.x - s.x;
      const dz = at.z - s.z;
      const ahead = -Math.sin(s.heading) * dx - Math.cos(s.heading) * dz;
      const right = Math.cos(s.heading) * dx - Math.sin(s.heading) * dz;
      return Math.abs(ahead) + Math.abs(right) < 1e-9 ? 0 : Math.atan2(right, ahead);
    };
    for (let h = -3; h <= 3; h += 0.37) {
      for (const p of [at(5, 1), at(-3, 7), at(0.5, -9), { x: 2, y: 8, z: -3 }, { x: -6, y: -4, z: 2 }]) {
        const s = { x: 0.3, y: 1, z: -0.2, heading: h, pitch: 0, bank: 0 };
        expect(hitAngle(s, p)).toBeCloseTo(old(s, p), 9);
      }
    }
  });
});

describe('chaff/flare countermeasures', () => {
  it('starts with 3 charges, enforces cooldown, and recharges one charge every 18 s', () => {
    const cm = createCountermeasures();
    expect(cm.charges).toBe(COUNTERMEASURE.charges);
    expect(COUNTERMEASURE.charges).toBe(3);
    expect(COUNTERMEASURE.recharge).toBe(18);
    const first = deployCountermeasure(cm, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 });
    expect(first.deployed).toBe(true);
    expect(cm.charges).toBe(2);
    expect(cm.active).toHaveLength(1);
    // blocked by short cooldown
    expect(deployCountermeasure(cm, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }).deployed).toBe(false);
    stepCountermeasures(cm, COUNTERMEASURE.cooldown + 0.1);
    expect(deployCountermeasure(cm, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }).deployed).toBe(true);
    expect(cm.charges).toBe(1);
    stepCountermeasures(cm, 18);
    expect(cm.charges).toBe(2);
    stepCountermeasures(cm, 18);
    expect(cm.charges).toBe(3);
  });

  it('spoofs active enemy seekers within range/cone and leaves out-of-range or nose-on far missiles alone', () => {
    const cm = createCountermeasures();
    const rear = { on: true, missile: true, seek: 2.15, at: 'you', x: 0, y: 0, z: 12, lost: 0 };
    const closeAhead = { on: true, missile: true, seek: 2.15, at: 'you', x: 0, y: 0, z: -5, lost: 0 };
    const farAhead = { on: true, missile: true, seek: 2.15, at: 'you', x: 0, y: 0, z: -20, lost: 0 };
    const farRear = { on: true, missile: true, seek: 2.15, at: 'you', x: 0, y: 0, z: 40, lost: 0 };
    const res = deployCountermeasure(cm, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }, [rear, closeAhead, farAhead, farRear]);
    expect(res.spoofed).toEqual([rear, closeAhead]);
    expect(rear.seek).toBe(0);
    expect(rear.spoofed).toBe(true);
    expect(closeAhead.seek).toBe(0);
    expect(farAhead.seek).toBe(2.15);
    expect(farRear.seek).toBe(2.15);
  });
});
