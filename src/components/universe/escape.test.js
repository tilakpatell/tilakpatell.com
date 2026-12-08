import { describe, expect, it } from 'vitest';
import { ESCAPE, createEscape, gripAt, kindOf, strainFeel, strainFor } from './escape';
import { MAW, pullAt } from './maw';

const [cx, cy, cz] = MAW.at;
const n = MAW.n;
// a point `d` out from the Maw along `dir` (a unit vector)
const out = (dir, d) => [cx + dir[0] * d, cy + dir[1] * d, cz + dir[2] * d];
// a level way across the disk: any unit vector at right angles to its axis
const flat = (() => {
  const a = [n[1], -n[0], 0];
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
})();
// flown straight out from `d0` along `dir`, at `speed`: the escape's every frame, and what it said
function flyOut(dir, d0, speed = 14) {
  const esc = createEscape();
  let got = null;
  for (let d = d0, t = 0; d < MAW.reach * 1.1 && t < 600; d += speed / 60, t += 1 / 60) {
    const at = out(dir, d);
    const e = esc.step(pullAt(...at), at, 1 / 60);
    if (e) got = got ?? { ...e, d };
  }
  return { esc, got };
}

describe('getting away from the Maw', () => {
  it('reads where you are in its grip: over a pole, or in its disk', () => {
    expect(gripAt(out(n, 1000), MAW).pole).toBeCloseTo(1, 6);
    expect(gripAt(out(flat, 1000), MAW).pole).toBeCloseTo(0, 6);
    expect(gripAt(out([-n[0], -n[1], -n[2]], 1000), MAW).axis[1]).toBeCloseTo(-n[1], 6); // (the side you're on)
  });

  it('names the way out by how deep it had you, and where', () => {
    expect(kindOf(0.9, 0.1)).toBe('narrow');
    expect(kindOf(0.5, 0.9)).toBe('pole');
    expect(kindOf(0.5, 0.1)).toBe('disk');
    expect(kindOf(0.5, 0.6)).toBe('open');
  });

  it('is free once clearly winning, going away, with its hold under half its worst', () => {
    const { got } = flyOut(flat, MAW.capture * 1.15, 6); // (slowly: never outrunning it)
    expect(got).toBeTruthy();
    expect(got.kind).toBe('narrow');
    expect(got.d).toBeLessThan(MAW.reach); // (inside its reach still: the moment it lets go, not the edge of nowhere)
    const pull = pullAt(...out(flat, got.d));
    expect(pull.k).toBeLessThan(ESCAPE.free);
  });

  it('flings you along the jet over a pole, round with the swirl through the disk', () => {
    const pole = flyOut(n, MAW.capture * 1.6).got;
    expect(pole.kind).toBe('pole');
    expect(pole.way[0] * n[0] + pole.way[1] * n[1] + pole.way[2] * n[2]).toBeGreaterThan(0.75);
    const disk = flyOut(flat, MAW.capture * 1.6).got;
    expect(disk.kind).toBe('disk');
    const g = gripAt(out(flat, disk.d), MAW);
    expect(disk.way[0] * g.round[0] + disk.way[1] * g.round[1] + disk.way[2] * g.round[2]).toBeGreaterThan(0.6);
  });

  it('is free the moment it\'s outrun, the pulse drive opening up, though its hold is strong still', () => {
    const esc = createEscape();
    let got = null;
    // (grinding out at the boost, a few a second, then flung out at pulse speed)
    let d = MAW.capture * 1.05;
    for (let t = 0; t < 30 && !got; t += 1 / 60) {
      d += (t < 5 ? 4 : 120) / 60;
      got = esc.step(pullAt(...out(flat, d)), out(flat, d), 1 / 60);
    }
    expect(got?.kind).toBe('narrow');
    expect(pullAt(...out(flat, d)).k).toBeGreaterThan(ESCAPE.free); // (not out at the edge of its reach)
    // (and once free, free: nothing more said on the way out of its reach)
    for (; d < MAW.reach; d += 2) expect(esc.step(pullAt(...out(flat, d)), out(flat, d), 1 / 60)).toBeNull();
  });

  it('says nothing for a brush with its edge, nor flying in', () => {
    expect(flyOut(flat, MAW.reach * 0.85).got).toBeNull();
    const esc = createEscape();
    for (let d = MAW.reach * 0.95; d > MAW.capture * 1.1; d -= 0.3) expect(esc.step(pullAt(...out(flat, d)), out(flat, d), 1 / 60)).toBeNull();
  });

  it('feels its kind for its seconds, then lets go', () => {
    const { esc, got } = flyOut(n, MAW.capture * 1.6);
    expect(got.kind).toBe('pole');
    // (flyOut ran on past the moment: what's left of the feel, stepping on till it's done)
    let f = esc.feel();
    let t = 0;
    for (; f.fling > 0 && t < 5; t += 1 / 60) {
      esc.step(null, null, 1 / 60);
      f = esc.feel();
    }
    expect(t).toBeLessThan(ESCAPE.secs.pole + 0.1);
    expect(esc.feel()).toMatchObject({ fov: 0, shake: 0, flare: 1, fling: 0 });
  });

  it('strains a jump against it, longer the harder it has you, the lens drawn in', () => {
    expect(strainFor(0)).toBe(0);
    expect(strainFor(0.9)).toBeGreaterThan(strainFor(0.3));
    const s = strainFor(0.8);
    expect(strainFeel(0.8, s).fov).toBeLessThan(-5);
    expect(strainFeel(0.8, s).shake).toBeGreaterThan(strainFeel(0.8, 0).shake);
  });
});
