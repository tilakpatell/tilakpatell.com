import { describe, expect, it } from 'vitest';
import { anatomy, footPath, phasesOf, walkTiming } from './rig-gait.mjs';

// a beast facing +z: a root in the body, a spine joint, four legs of three joints to the floor,
// a neck and head forward and up, a tail back
function beast() {
  const j = [];
  const add = (name, parent, p) => j.push({ name, parent, p }) - 1;
  const root = add('root', -1, [0, 1, 0]);
  const spine = add('spine', root, [0, 1, 0]);
  for (const [x, z] of [[0.3, 0.8], [-0.3, 0.8], [0.3, -0.8], [-0.3, -0.8]]) {
    const hip = add(`hip${x}${z}`, spine, [x, 0.9, z]);
    const knee = add(`knee${x}${z}`, hip, [x, 0.45, z + 0.05]);
    add(`foot${x}${z}`, knee, [x, 0.02, z]);
  }
  const n1 = add('neck1', root, [0, 1.1, 1.0]);
  const n2 = add('neck2', n1, [0, 1.3, 1.3]);
  add('head', n2, [0, 1.35, 1.6]);
  const t1 = add('tail1', root, [0, 1, -1.1]);
  add('tail2', t1, [0, 0.8, -1.5]);
  return j;
}
const box = { min: [-0.5, 0, -1.6], max: [0.5, 1.45, 1.7] };

describe('anatomy', () => {
  it('finds four legs, fore and hind, left and right, a neck forward and a tail back', () => {
    const j = beast();
    const a = anatomy(j, box);
    expect(a.legs).toHaveLength(4);
    expect(a.legs.filter((l) => l.front)).toHaveLength(2);
    expect(a.legs.filter((l) => l.side === 'L')).toHaveLength(2);
    expect(j[a.neck[a.neck.length - 1]].name).toBe('head');
    expect(j[a.tail[a.tail.length - 1]].name).toBe('tail2');
    expect(a.wings).toHaveLength(0);
  });
  it('reads the front as the back when the creature faces −z', () => {
    const j = beast();
    const a = anatomy(j, box, { forward: -1 });
    expect(a.legs.filter((l) => l.front).every((l) => j[l.chain[0]].p[2] < 0)).toBe(true);
    expect(j[a.neck[a.neck.length - 1]].name).toBe('tail2');
  });
  it('finds a bird’s wings: chains reaching far out sideways', () => {
    const j = [{ name: 'root', parent: -1, p: [0, 0.3, 0] }];
    for (const s of [1, -1]) {
      j.push({ name: `w${s}a`, parent: 0, p: [0.1 * s, 0.3, 0] });
      j.push({ name: `w${s}b`, parent: j.length - 1, p: [0.6 * s, 0.32, 0] });
      j.push({ name: `w${s}c`, parent: j.length - 1, p: [1.3 * s, 0.3, -0.05] });
    }
    j.push({ name: 'head', parent: 0, p: [0, 0.32, 0.3] }, { name: 'tail', parent: 0, p: [0, 0.3, -0.4] });
    const a = anatomy(j, { min: [-1.35, 0, -0.45], max: [1.35, 0.4, 0.35] });
    expect(a.wings).toHaveLength(2);
    expect(a.legs).toHaveLength(0);
  });
});

describe('footPath', () => {
  it('slides back on the ground through the stance and lifts forward through the swing', () => {
    const o = { duty: 0.6, stride: 1, lift: 0.2 };
    expect(footPath(0, o)).toEqual({ z: 0.5, y: 0 });
    expect(footPath(0.3, o).z).toBeCloseTo(0);
    expect(footPath(0.3, o).y).toBe(0);
    expect(footPath(0.8, o).y).toBeCloseTo(0.2);
    expect(footPath(1, o).z).toBeCloseTo(0.5);
    // the stance's ground speed is stride / (duty × period): even, never a jerk
    expect(footPath(0.1, o).z - footPath(0.2, o).z).toBeCloseTo(footPath(0.4, o).z - footPath(0.5, o).z);
  });
});

describe('phasesOf', () => {
  it('walks hind, fore, other hind, other fore, a quarter apart', () => {
    const legs = [{ side: 'L', front: false }, { side: 'L', front: true }, { side: 'R', front: false }, { side: 'R', front: true }];
    expect(phasesOf(legs)).toEqual([0, 0.25, 0.5, 0.75]);
  });
  it('walks six legs in two alternate sets', () => {
    const legs = [-1, 0, 1].flatMap((z) => ['L', 'R'].map((side) => ({ side, z })));
    const p = phasesOf(legs);
    expect(new Set(p)).toEqual(new Set([0, 0.5]));
    expect(p[0]).not.toBe(p[1]);
    expect(p[0]).not.toBe(p[2]);
  });
});

describe('walkTiming', () => {
  it('walks slower and longer for a taller hip', () => {
    const a = walkTiming(1), b = walkTiming(2.5);
    expect(b.speed).toBeGreaterThan(a.speed);
    expect(b.period).toBeGreaterThan(a.period);
    expect(a.speed).toBeCloseTo(Math.sqrt(0.981));
  });
});
