import { describe, expect, it } from 'vitest';
import { LIVE, MODELS, STUB, WRECKAGE, burnOf, createPieceState, fadeAt, fitTo, heatAt, isGone, modelFor, stepPiece } from './wreckagePlan';

// a quaternion applied to a vector
const rot = ([x, y, z, w], v) => {
  const [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
};
const abs = (v) => v.map(Math.abs);

describe('wreckagePlan', () => {
  it('draws each part kind as one of the six models', () => {
    expect(Object.keys(MODELS)).toHaveLength(6);
    expect(modelFor('engine')).toBe('break-bell-ruptured');
    expect(modelFor('turret')).toBe('break-turret-wreck');
    for (const k of ['wing', 'panel', 'foil']) expect(modelFor(k)).toBe('break-panel-shard');
    for (const k of ['fore', 'aft']) expect(modelFor(k)).toBe('break-hull-section');
    expect(modelFor('shield')).toBe('break-debris-chunks');
    expect(modelFor('nonsense')).toBe('break-debris-chunks');
    expect(MODELS[STUB]).toBeTruthy();
    for (const k of Object.keys(MODELS)) expect(Object.hasOwn(MODELS, modelFor(k === STUB ? 'wing' : 'x'))).toBe(true);
  });

  it('fits a model to a piece: longest on longest, one scale, a true turn', () => {
    // a wing out along x, flat in y: the shard's flat side (its y) stays the thin one
    const size = [4, 0.4, 3];
    const { turn, scale } = fitTo('break-panel-shard', size);
    expect(Math.hypot(...turn)).toBeCloseTo(1, 9);
    const laid = abs(rot(turn, MODELS['break-panel-shard'])).map((v) => v * scale);
    expect(laid[0]).toBeGreaterThan(laid[2]);
    expect(laid[1]).toBeLessThan(laid[2]);
    for (let k = 0; k < 3; k++) expect(laid[k]).toBeLessThanOrEqual(size[k] + 1e-9);
    expect(Math.max(...laid.map((v, k) => v / size[k]))).toBeCloseTo(1, 9);
    // a bell whose axis is the ship's x: its longest (z) is turned onto x
    const bell = fitTo('break-bell-ruptured', [2, 1, 1.2]);
    expect(abs(rot(bell.turn, [0, 0, 1]))[0]).toBeCloseTo(1, 9);
    // every model, any piece: the turn is a rotation (no mirror), so lengths keep
    for (const name of Object.keys(MODELS)) {
      for (const s of [[1, 2, 3], [3, 2, 1], [2, 3, 1], [0.1, 0.1, 5]]) {
        const f = fitTo(name, s);
        const v = rot(f.turn, [0.3, -0.7, 0.2]);
        expect(Math.hypot(...v)).toBeCloseTo(Math.hypot(0.3, -0.7, 0.2), 9);
        const x = rot(f.turn, [1, 0, 0]);
        const y = rot(f.turn, [0, 1, 0]);
        const z = rot(f.turn, [0, 0, 1]);
        const det = x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]);
        expect(det).toBeCloseTo(1, 9);
      }
    }
  });

  it('flies a piece on its way and turns it by its spin, without touching the piece', () => {
    const piece = { pos: [1, 2, 3], vel: [2, 0, -1], spin: [0, Math.PI, 0] };
    const s = createPieceState(piece);
    stepPiece(s, 0.5);
    expect(s.pos).toEqual([2, 2, 2.5]);
    expect(piece.pos).toEqual([1, 2, 3]);
    // half a turn a second for half a second about y: a quarter turn, +z to +x
    const z = rot(s.q, [0, 0, 1]);
    expect(z[0]).toBeCloseTo(1, 9);
    expect(z[2]).toBeCloseTo(0, 9);
    expect(s.age).toBe(0.5);
    stepPiece(s, 0);
    expect(s.age).toBe(0.5);
    expect(createPieceState({}).pos).toEqual([0, 0, 0]);
  });

  it('burns, glows, smokes, lingers and fades in that order', () => {
    expect(heatAt(0)).toBe(1);
    expect(heatAt(WRECKAGE.glow / 2)).toBeLessThan(0.5);
    expect(heatAt(WRECKAGE.glow)).toBe(0);
    expect(burnOf(0)).toBeLessThan(0.25);
    expect(burnOf(WRECKAGE.burn - 0.01)).toBeLessThan(0.25);
    expect(burnOf(WRECKAGE.burn + 0.01)).toBeGreaterThan(0.25);
    expect(burnOf(WRECKAGE.smoke)).toBeNull();
    expect(burnOf(NaN)).toBeNull();
    expect(fadeAt(WRECKAGE.linger)).toBe(1);
    expect(fadeAt(WRECKAGE.linger + WRECKAGE.fade / 2)).toBeCloseTo(0.5, 9);
    expect(isGone(WRECKAGE.linger + WRECKAGE.fade)).toBe(true);
    expect(isGone(WRECKAGE.linger)).toBe(false);
  });

  it('draws fewer at a lower level', () => {
    expect(LIVE.low).toBeLessThan(LIVE.mid);
    expect(LIVE.mid).toBeLessThan(LIVE.high);
    expect(LIVE.high).toBeLessThan(LIVE.ultra);
  });
});
