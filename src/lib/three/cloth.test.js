import { describe, expect, it } from 'vitest';
import { CLOTH, createCloth, normalsOf, topology, weld } from './cloth.js';

// A sheet of cols × rows squares, `size` metres a square, hanging in the
// x–y plane from y = top (or leaning out of it by `lean`, or `flat`); with
// `seam`, the middle column's corners are there twice, as a mesh has them
// where its picture is cut.
function sheet({ cols = 6, rows = 6, size = 0.1, top = 2, seam = false, flat = false, lean = 0 } = {}) {
  const positions = [];
  const indices = [];
  const at = (c, r) => (flat ? [c * size, top, r * size] : [(c - cols / 2) * size, top - r * size * Math.cos(lean), r * size * Math.sin(lean)]);
  const half = Math.floor(cols / 2);
  const id = new Map();
  const corner = (c, r, side) => {
    const k = seam && c === half ? `${c},${r},${side}` : `${c},${r}`;
    if (!id.has(k)) {
      id.set(k, positions.length / 3);
      positions.push(...at(c, r));
    }
    return id.get(k);
  };
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const side = c < half ? 'l' : 'r';
      const a = corner(c, r, side);
      const b = corner(c + 1, r, side);
      const d = corner(c, r + 1, side);
      const e = corner(c + 1, r + 1, side);
      indices.push(a, d, b, b, d, e);
    }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices), cols, rows, size, top };
}

// the sheet as a cloth, its top row pinned (or `pinOf(particle, y)`)
function hung(opts = {}, options = {}, pinOf = null) {
  const s = sheet(opts);
  const w = weld(s.positions);
  const t = topology(s.indices, w.map);
  const rest = new Float64Array(w.count * 3);
  for (let i = 0; i < w.count; i++) for (let c = 0; c < 3; c++) rest[i * 3 + c] = s.positions[w.first[i] * 3 + c];
  const pins = new Float32Array(w.count);
  for (let i = 0; i < w.count; i++) pins[i] = pinOf ? pinOf(i, rest) : rest[i * 3 + 1] > s.top - 1e-6 ? 1 : 0;
  const cloth = createCloth({ positions: rest, ...t, pins }, options);
  return { cloth, rest, pins, ...t, sheet: s };
}

const moved = (rest, dx, dy = 0, dz = 0) => rest.map((v, i) => v + [dx, dy, dz][i % 3]);
const run = (cloth, seconds, input, dt = 1 / 60) => {
  for (let t = 0; t < seconds - 1e-9; t += dt) cloth.step(dt, typeof input === 'function' ? input(t + dt) : input);
};
const toSegment = (x, i, c) => {
  const [ax, ay, az, bx, by, bz] = c;
  const ab = [bx - ax, by - ay, bz - az];
  const ap = [x[i * 3] - ax, x[i * 3 + 1] - ay, x[i * 3 + 2] - az];
  const ll = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = Math.min(1, Math.max(0, ll > 0 ? (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / ll : 0));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
};

describe('the mesh as particles', () => {
  it('welds the corners a seam has twice, and leaves the rest alone', () => {
    const plain = sheet();
    const cut = sheet({ seam: true });
    expect(cut.positions.length / 3).toBe(plain.positions.length / 3 + plain.rows + 1);
    const w = weld(cut.positions);
    expect(w.count).toBe(plain.positions.length / 3);
    expect(weld(plain.positions).count).toBe(plain.positions.length / 3);
    for (let i = 0; i < w.map.length; i++) for (let c = 0; c < 3; c++) expect(cut.positions[w.first[w.map[i]] * 3 + c]).toBeCloseTo(cut.positions[i * 3 + c], 6);
  });
  it('gives each edge once, and a bend across every edge two triangles share', () => {
    const s = sheet({ cols: 4, rows: 3, seam: true });
    const w = weld(s.positions);
    const t = topology(s.indices, w.map);
    expect(t.tris.length / 3).toBe(4 * 3 * 2);
    // (across, down and one diagonal a square)
    expect(t.edges.length / 2).toBe(4 * 4 + 5 * 3 + 4 * 3);
    // (every edge but the rim's 14)
    expect(t.bends.length / 2).toBe(t.edges.length / 2 - 14);
    const seen = new Set();
    for (let e = 0; e < t.edges.length; e += 2) {
      expect(t.edges[e]).toBeLessThan(t.edges[e + 1]);
      seen.add(`${t.edges[e]},${t.edges[e + 1]}`);
    }
    expect(seen.size).toBe(t.edges.length / 2);
  });
  it('drops a triangle the weld closed to a line', () => {
    const t = topology([0, 1, 2, 2, 1, 3], Uint32Array.from([0, 1, 2, 2]));
    expect([...t.tris]).toEqual([0, 1, 2]);
    expect(t.edges.length / 2).toBe(3);
    expect(t.bends.length).toBe(0);
  });
  it('makes normals a unit long, the same across a flat sheet and its seam', () => {
    const { rest, tris } = hung({ seam: true });
    const n = normalsOf(rest, tris, new Float32Array(rest.length));
    for (let i = 0; i < n.length; i += 3) {
      expect(Math.hypot(n[i], n[i + 1], n[i + 2])).toBeCloseTo(1, 6);
      expect(Math.abs(n[i + 2])).toBeCloseTo(1, 6);
      expect(Math.sign(n[i + 2])).toBe(Math.sign(n[2]));
    }
  });
});

describe('a hanging cloth', () => {
  it('keeps its lengths once it has settled under its own weight', () => {
    const { cloth, rest } = hung();
    // (let go sideways first, so it has somewhere to fall from)
    cloth.step(0, { targets: rest });
    for (let i = 0; i < cloth.count; i++) if (cloth.pins[i] < 1) cloth.x[i * 3 + 2] += 0.02 * (rest[1] - rest[i * 3 + 1]);
    run(cloth, 4, { targets: rest });
    expect(cloth.stretch()).toBeLessThan(0.02);
    expect(cloth.stretch()).toBeGreaterThanOrEqual(-1e-9);
  });
  it('comes to rest: no speed left, and nothing moving a frame on', () => {
    const { cloth, rest } = hung();
    cloth.step(0, { targets: rest });
    for (let i = 0; i < cloth.count; i++) if (cloth.pins[i] < 1) cloth.x[i * 3 + 2] += 0.3 * (rest[1] - rest[i * 3 + 1]);
    run(cloth, 0.5, { targets: rest });
    expect(cloth.energy()).toBeGreaterThan(1e-3);
    const swinging = cloth.energy();
    run(cloth, 12, { targets: rest });
    expect(cloth.energy()).toBeLessThan(swinging * 1e-8);
    // (and no shimmer: nothing a twentieth of a millimetre from where it was a second ago)
    const was = Float64Array.from(cloth.x);
    run(cloth, 1, { targets: rest });
    for (let i = 0; i < was.length; i++) expect(Math.abs(cloth.x[i] - was[i])).toBeLessThan(5e-5);
  });
  it('keeps a pinned particle on its target, wherever the target goes', () => {
    const { cloth, rest, pins } = hung();
    const out = new Float64Array(rest.length);
    let targets = rest;
    cloth.step(0, { targets });
    // (an uneven run of frames, the body going steadily: what is drawn is on the target each frame)
    const frames = [1 / 60, 1 / 144, 1 / 30, 1 / 90, 1 / 60, 1 / 240, 1 / 45];
    let t = 0;
    for (let f = 0; f < 60; f++) {
      const dt = frames[f % frames.length];
      t += dt;
      targets = moved(rest, 1.5 * t, 0, -0.5 * t);
      cloth.step(dt, { targets });
      cloth.drawn(out);
      for (let i = 0; i < cloth.count; i++) if (pins[i] >= 1) for (let c = 0; c < 3; c++) expect(out[i * 3 + c]).toBeCloseTo(targets[i * 3 + c], 9);
    }
    expect(cloth.stretch()).toBeLessThan(0.03);
  });
  it('trails behind a body that walks off, and hangs straight again when it stops', () => {
    const { cloth, rest, sheet: s } = hung();
    const low = (cloth.count / (s.cols + 1) - 1) * (s.cols + 1); // a particle of the bottom row
    run(cloth, 0.2, { targets: rest });
    run(cloth, 1.5, (t) => ({ targets: moved(rest, 0, 0, 2 * t) }));
    const top = 2 * 1.5;
    // (walking toward +z: the hem is behind the collar)
    expect(cloth.x[low * 3 + 2]).toBeLessThan(top - 0.03);
    run(cloth, 12, { targets: moved(rest, 0, 0, top) });
    expect(Math.abs(cloth.x[low * 3 + 2] - top)).toBeLessThan(0.002);
    expect(cloth.energy()).toBeLessThan(1e-6);
  });
  it('lets a half-pinned particle sag less than a free one, and follow', () => {
    const free = hung({}, {}, (i, rest) => (rest[i * 3 + 1] > 2 - 1e-6 ? 1 : 0));
    const half = hung({}, {}, (i, rest) => (rest[i * 3 + 1] > 2 - 1e-6 ? 1 : 0.6));
    const tilt = { gravity: [0, -6, 7] };
    run(free.cloth, 3, { targets: free.rest, ...tilt });
    run(half.cloth, 3, { targets: half.rest, ...tilt });
    const last = free.cloth.count - 1;
    expect(free.cloth.x[last * 3 + 2]).toBeGreaterThan(0.2);
    expect(half.cloth.x[last * 3 + 2]).toBeLessThan(0.1);
    run(half.cloth, 2, (t) => ({ targets: moved(half.rest, 3 * t), ...tilt }));
    expect(Math.abs(half.cloth.x[last * 3] - (half.rest[last * 3] + 6))).toBeLessThan(0.3);
  });
  it('holds no particle further from its pin than the cloth between them reaches', () => {
    // (one pass a step and a great weight: the edges alone would let it run like rubber)
    const { cloth, rest, sheet: s } = hung({}, { iterations: 1 });
    expect(cloth.stats.tethers).toBe(cloth.count - (s.cols + 1));
    run(cloth, 2, { targets: rest, gravity: [0, -400, 0] });
    for (let i = 0; i < cloth.count; i++) {
      const reach = s.top - rest[i * 3 + 1];
      expect(s.top - cloth.x[i * 3 + 1]).toBeLessThanOrEqual(reach * (1 + CLOTH.slack) + 1e-9);
    }
  });
});

describe('what a cloth lies on', () => {
  it('never goes under the floor', () => {
    // (leaning, as nothing hangs dead in one plane: it has a way to fold)
    const { cloth, rest } = hung({ top: 0.4, lean: 0.5 });
    const floor = [0, 1, 0, 0];
    // (seated as its targets have it, through the floor: the first step lifts it out)
    cloth.step(0, { targets: rest, floor });
    for (let f = 0; f < 240; f++) {
      cloth.step(1 / 60, { targets: rest, floor });
      for (let i = 0; i < cloth.count; i++) if (cloth.pins[i] < 1) expect(cloth.x[i * 3 + 1]).toBeGreaterThanOrEqual(CLOTH.thickness - 1e-9);
    }
    // (0.6 m of cloth from 0.4 m up: some of it is lying on the floor)
    let lying = 0;
    for (let i = 0; i < cloth.count; i++) if (cloth.x[i * 3 + 1] < CLOTH.thickness + 0.005) lying++;
    expect(lying).toBeGreaterThan(5);
  });
  it('drapes over a limb, never through it', () => {
    const { cloth, rest } = hung({ flat: true, top: 1, cols: 8, rows: 8 }, {}, () => 0);
    // (a limb across under the middle of a sheet let fall flat)
    const limb = [-0.2, 0.7, 0.4, 1, 0.7, 0.4, 0.12];
    const input = { targets: rest, capsules: Float64Array.from(limb), floor: [0, 1, 0, 0] };
    for (let f = 0; f < 300; f++) {
      cloth.step(1 / 60, input);
      for (let i = 0; i < cloth.count; i++) expect(toSegment(cloth.x, i, limb)).toBeGreaterThanOrEqual(0.12 + CLOTH.thickness - 1e-6);
    }
    // (and it is on the limb, hung down either side, not fallen past it)
    let above = 0;
    let down = 0;
    for (let i = 0; i < cloth.count; i++) {
      if (cloth.x[i * 3 + 1] > 0.8) above++;
      if (cloth.x[i * 3 + 1] < 0.65) down++;
    }
    expect(above).toBeGreaterThan(5);
    expect(down).toBeGreaterThan(5);
    expect(cloth.stretch()).toBeLessThan(0.05);
  });
  it('is pushed aside by a limb that swings through where it hangs', () => {
    const { cloth, rest } = hung();
    run(cloth, 0.3, { targets: rest });
    // (a shin coming through from behind at a walk's pace)
    for (let f = 0; f < 120; f++) {
      const z = -0.5 + f * (1 / 60) * 0.8;
      const limb = [0, 2.2, z, 0, 1.2, z, 0.1];
      cloth.step(1 / 60, { targets: rest, capsules: limb });
      for (let i = 0; i < cloth.count; i++) if (cloth.pins[i] < 1) expect(toSegment(cloth.x, i, limb)).toBeGreaterThanOrEqual(0.1 + CLOTH.thickness - 1e-3);
    }
    expect(cloth.stretch()).toBeLessThan(0.05);
  });
  it('slides less far along a floor that grips it', () => {
    const slid = (friction) => {
      const { cloth, rest } = hung({ flat: true, top: 0.02 }, { friction }, () => 0);
      run(cloth, 1, { targets: rest, floor: [0, 1, 0, 0], gravity: [2, -9.81, 0] });
      return cloth.x[0] - rest[0];
    };
    expect(slid(0)).toBeGreaterThan(0.5);
    expect(slid(0.5)).toBeLessThan(slid(0) * 0.2);
  });
});

describe('time', () => {
  const walk = (frames, speed = 1.2) => {
    const { cloth, rest } = hung();
    cloth.step(0, { targets: rest });
    let t = 0;
    for (const dt of frames) {
      t += dt;
      cloth.step(dt, { targets: moved(rest, speed * t, 0, 0.4 * speed * t) });
    }
    return { cloth, t };
  };
  it('gives the same cloth whatever the frames were, over the same time', () => {
    const even = Array(90).fill(1.5037 / 90);
    const uneven = [];
    for (let left = 1.5037, i = 0; left > 1e-12; i++) {
      const dt = Math.min(left, [1 / 144, 1 / 30, 1 / 75, 1 / 240, 1 / 50][i % 5]);
      uneven.push(dt);
      left -= dt;
    }
    const a = walk(even);
    const b = walk(uneven);
    expect(b.t).toBeCloseTo(a.t, 9);
    for (let i = 0; i < a.cloth.x.length; i++) expect(b.cloth.x[i]).toBeCloseTo(a.cloth.x[i], 6);
    const da = a.cloth.drawn(new Float64Array(a.cloth.x.length));
    const db = b.cloth.drawn(new Float64Array(b.cloth.x.length));
    for (let i = 0; i < da.length; i++) expect(db[i]).toBeCloseTo(da[i], 6);
  });
  it('takes steps of one length, and keeps what a frame leaves over', () => {
    const { cloth, rest } = hung();
    cloth.step(0, { targets: rest });
    expect(cloth.step(CLOTH.step * 0.6, { targets: rest })).toBe(0);
    expect(cloth.step(CLOTH.step * 0.6, { targets: rest })).toBe(1);
    expect(cloth.step(CLOTH.step * 2.9, { targets: rest })).toBe(3);
    expect(cloth.step(0, { targets: rest })).toBe(0);
    expect(cloth.step(-1, { targets: rest })).toBe(0);
  });
  it('does not blow up on a long frame: a few steps, the rest let go', () => {
    const { cloth, rest } = hung();
    run(cloth, 0.5, { targets: rest });
    expect(cloth.step(5, { targets: moved(rest, 0.4, 0.1, 0.3) })).toBe(CLOTH.most);
    expect(cloth.step(1 / 60, { targets: moved(rest, 0.4, 0.1, 0.3) })).toBe(2);
    for (const v of cloth.x) expect(Number.isFinite(v)).toBe(true);
    // (jerked half a metre in a twelfth of a second: stretched for a moment, never torn away)
    expect(cloth.stretch()).toBeLessThan(0.25);
    run(cloth, 6, { targets: moved(rest, 0.4, 0.1, 0.3) });
    expect(cloth.stretch()).toBeLessThan(0.02);
    expect(cloth.energy()).toBeLessThan(1e-3);
  });
  it('is seated again, at rest and unstretched, when its body is somewhere else all at once', () => {
    const { cloth, rest } = hung();
    run(cloth, 1, (t) => ({ targets: moved(rest, 0, 0, t) }));
    const far = moved(rest, 40, 3, -25);
    expect(cloth.step(1 / 60, { targets: far })).toBe(0);
    for (let i = 0; i < far.length; i++) expect(cloth.x[i]).toBeCloseTo(far[i], 9);
    expect(cloth.energy()).toBe(0);
    cloth.step(1 / 60, { targets: far });
    expect(cloth.stretch()).toBeLessThan(0.01);
    for (let i = 0; i < cloth.count; i++) expect(Math.hypot(cloth.x[i * 3] - far[i * 3], cloth.x[i * 3 + 1] - far[i * 3 + 1], cloth.x[i * 3 + 2] - far[i * 3 + 2])).toBeLessThan(0.05);
  });
  it('hangs before it is first seen, where it is asked to settle as it is seated', () => {
    const { cloth, rest } = hung({ flat: true, top: 1 }, { settle: 120 }, (i, r) => (r[i * 3 + 2] < 1e-6 ? 1 : 0));
    cloth.step(1 / 60, { targets: rest });
    // (held along one edge and let go flat: by the time it is drawn it has swung down)
    expect(cloth.x[(cloth.count - 1) * 3 + 1]).toBeLessThan(0.7);
    cloth.reset();
    cloth.step(1 / 60, { targets: rest });
    expect(cloth.x[(cloth.count - 1) * 3 + 1]).toBeLessThan(0.7);
  });
  it('is carried with the ground it hangs over, and feels nothing of that', () => {
    const a = hung();
    const b = hung();
    a.cloth.step(0, { targets: a.rest });
    for (let f = 1; f <= 18; f++) a.cloth.step(1 / 60, { targets: moved(a.rest, 0, 0, (1.5 * f) / 60) });
    // (the same walk on ground going 40 m a second sideways and turning 0.3 of a radian a second about the vertical)
    let was = [0, 0];
    b.cloth.step(0, { targets: b.rest });
    for (let f = 1; f <= 18; f++) {
      const t = f / 60;
      const turn = t * 0.3;
      const at = [40 * t, 0];
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      // the ground now, through the ground as it was: a turn about y and a shift
      const d = 0.3 / 60;
      const dc = Math.cos(d);
      const ds = Math.sin(d);
      b.cloth.carry([dc, 0, ds, at[0] - (dc * was[0] + ds * was[1]), 0, 1, 0, 0, -ds, 0, dc, at[1] - (-ds * was[0] + dc * was[1])]);
      was = at;
      const local = moved(b.rest, 0, 0, 1.5 * t);
      const targets = local.map((v, i) => (i % 3 === 0 ? c * v + s * local[i + 2] + at[0] : i % 3 === 2 ? -s * local[i - 2] + c * v + at[1] : v));
      b.cloth.step(1 / 60, { targets });
    }
    const turn = 0.3 * 0.3;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    for (let i = 0; i < a.cloth.count; i++) {
      const [x, y, z] = a.cloth.x.subarray(i * 3, i * 3 + 3);
      expect(b.cloth.x[i * 3]).toBeCloseTo(c * x + s * z + was[0], 9);
      expect(b.cloth.x[i * 3 + 1]).toBeCloseTo(y, 9);
      expect(b.cloth.x[i * 3 + 2]).toBeCloseTo(-s * x + c * z + was[1], 9);
    }
  });
  it('takes no step on a target that is not a number', () => {
    const { cloth, rest } = hung();
    cloth.step(0, { targets: rest });
    const bad = Float64Array.from(rest);
    bad[4] = NaN;
    expect(cloth.step(1 / 60, { targets: bad })).toBe(0);
    for (const v of cloth.x) expect(Number.isFinite(v)).toBe(true);
  });
});
