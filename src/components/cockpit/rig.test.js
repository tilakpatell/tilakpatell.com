import { describe, expect, it } from 'vitest';
import { LOOKS, PRACTICALS, adapt, alarmPulse, exposureWant, glassShare, kelvin, lookOf, practicalsFor, stepRig, toShip } from './rig';

const close = (a, b) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9));
const input = (over = {}) => ({ key: { dir: [0, 0.3, -1], colour: [1, 0.9, 0.8], intensity: 2 }, fill: { dir: [0.5, -0.3, 0.4], colour: [0.3, 0.4, 0.6], intensity: 0.5 }, shield: 100, t: 0, dt: 1 / 60, ...over });

describe('the key, into the ship', () => {
  it('takes the way the ship points to straight ahead, whichever way it heads, pitches or banks', () => {
    for (const [heading, pitch, bank] of [[0, 0, 0], [1.2, 0, 0], [-2.5, 0.4, 0], [0.7, -0.9, 1.1]]) {
      const ahead = [-Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), -Math.cos(heading) * Math.cos(pitch)];
      close(toShip(ahead, { heading, pitch, bank }), [0, 0, -1]);
    }
  });
  it('banked over, the world’s up falls to the ship’s side', () => {
    const up = toShip([0, 1, 0], { bank: Math.PI / 2 });
    expect(Math.abs(up[0])).toBeCloseTo(1, 9);
    expect(up[1]).toBeCloseTo(0, 9);
  });
  it('keeps a way’s length', () => {
    const v = toShip([0.3, -0.4, 0.5], { heading: 2, pitch: 0.3, bank: -0.8 });
    expect(Math.hypot(...v)).toBeCloseTo(Math.hypot(0.3, -0.4, 0.5), 9);
  });
});

describe('the glass’s share', () => {
  it('is whole through the canopy and the floor behind the hull', () => {
    const look = LOOKS.falcon;
    expect(glassShare([0, 0.25, -1], look)).toBe(1);
    expect(glassShare([0, -0.2, 1], look)).toBeCloseTo(look.floor, 9);
  });
  it('lights the RV through its side windows, not through its back', () => {
    expect(glassShare([1, 0.1, 0], LOOKS.rv)).toBe(1);
    expect(glassShare([0, 0, 1], LOOKS.rv)).toBeCloseTo(LOOKS.rv.floor, 9);
  });
  it('never leaves [0, 1]', () => {
    for (const kind of Object.keys(LOOKS)) for (let i = 0; i < 50; i++) {
      const a = i * 0.7;
      const s = glassShare([Math.cos(a), Math.sin(a * 1.3), Math.sin(a)], LOOKS[kind]);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
    }
  });
  it('takes a station’s own glass over the ship’s', () => {
    const well = lookOf('falcon', { glass: [{ dir: [0, 1, 0], spread: 0 }] });
    expect(glassShare([0, 1, 0.5], well)).toBe(1);
    expect(well.lamp.kelvin).toBe(LOOKS.falcon.lamp.kelvin);
  });
});

describe('the lamps', () => {
  it('lights no more than the tier allows', () => {
    expect(practicalsFor('low', 6)).toBe(PRACTICALS.low);
    expect(practicalsFor('high', 6)).toBe(4);
    expect(practicalsFor('ultra', 2)).toBe(2);
    expect(practicalsFor('nonsense', 6)).toBe(PRACTICALS.mid);
  });
  it('are warm at tungsten and cold at daylight', () => {
    const warm = kelvin(2700);
    const cold = kelvin(6500);
    expect(warm[0]).toBe(1);
    expect(warm[2]).toBeLessThan(0.6);
    expect(cold[2]).toBeGreaterThan(0.9);
    for (const c of [warm, cold, kelvin(1000), kelvin(40000)]) {
      for (const v of c) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
  it('pulse red only under 35 shields, at 1.2 a second', () => {
    expect(alarmPulse(0.4, 80)).toBe(0);
    expect(alarmPulse(0, 20)).toBeCloseTo(0, 9);
    expect(alarmPulse(1 / 2.4, 20)).toBeCloseTo(1, 9);
    expect(alarmPulse(1 / 1.2, 20)).toBeCloseTo(0, 9);
  });
});

describe('the exposure', () => {
  it('steps no more than its rate and stays in its room (adapt)', () => {
    let e = 1;
    for (let i = 0; i < 400; i++) {
      const want = i % 50 < 25 ? 10 : -10;
      const next = adapt(0.65, 1.4, 0.8, want, e, 1 / 60);
      expect(Math.abs(next - e)).toBeLessThanOrEqual(0.8 / 60 + 1e-12);
      expect(next).toBeGreaterThanOrEqual(0.65);
      expect(next).toBeLessThanOrEqual(1.4);
      e = next;
    }
  });
  it('stops down as the star comes into the glass', () => {
    const look = LOOKS.falcon;
    expect(exposureWant(20, look)).toBeLessThan(exposureWant(0.5, look));
    expect(exposureWant(1e6, look)).toBe(look.exposure.least);
    expect(exposureWant(0, look)).toBe(look.exposure.most);
  });
});

describe('a frame of the rig', () => {
  it('dims the key with the star behind the hull', () => {
    const ahead = stepRig(null, input(), LOOKS.falcon);
    const behind = stepRig(null, input({ key: { dir: [0, -0.2, 1], colour: [1, 0.9, 0.8], intensity: 2 } }), LOOKS.falcon);
    expect(behind.key.intensity).toBeLessThan(ahead.key.intensity * 0.5);
  });
  it('keeps less reflected fill when the hull screens the second source', () => {
    const fill = input().fill;
    const front = stepRig(null, input({ fill: { ...fill, dir: [0, 0.3, -1] } }), LOOKS.falcon);
    const rear = stepRig(null, input({ fill: { ...fill, dir: [0, 0, 1] } }), LOOKS.falcon);
    expect(rear.fill.intensity).toBeLessThan(front.fill.intensity * 0.6);
    expect(rear.fill.intensity).toBeGreaterThan(0);
  });

  it('eases the exposure from the last frame, never jumping', () => {
    const first = stepRig(null, input({ key: { dir: [0, -0.2, 1], colour: [1, 1, 1], intensity: 0.1 } }), LOOKS.falcon);
    const next = stepRig(first, input({ key: { dir: [0, 0.3, -1], colour: [1, 1, 1], intensity: 40 } }), LOOKS.falcon);
    expect(Math.abs(next.exposure - first.exposure)).toBeLessThanOrEqual(LOOKS.falcon.exposure.rate / 60 + 1e-12);
  });
  it('turns the lamps red in the alarm, flickers them in a hit and floods blue in a jump', () => {
    const calm = stepRig(null, input(), LOOKS.xwing);
    const alarm = stepRig(null, input({ shield: 10, t: 1 / 2.4 }), LOOKS.xwing);
    expect(alarm.practical.colour[0]).toBeGreaterThan(alarm.practical.colour[2] * 3);
    expect(calm.practical.colour[2]).toBeGreaterThan(0.9);
    const hit = stepRig(null, input({ hit: 0.035 }), LOOKS.xwing);
    expect(hit.practical.intensity).toBeLessThan(calm.practical.intensity);
    const after = stepRig(null, input({ hit: 0.5 }), LOOKS.xwing);
    expect(after.practical.intensity).toBeCloseTo(calm.practical.intensity, 9);
    const jump = stepRig(null, input({ jump: 1 }), LOOKS.xwing);
    expect(jump.key.colour[2]).toBeGreaterThan(jump.key.colour[0]);
  });
});
