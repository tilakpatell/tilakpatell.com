import { describe, expect, it } from 'vitest';
import { FLIGHT_SHARES, flightStages, shareSteps, stageAt, throttled } from './loadingSteps';

describe('a flying map’s wait', () => {
  it('runs the parts end to end along the bar, the ship between the map and the graphics chip', () => {
    const [w, s, p] = [FLIGHT_SHARES.world, FLIGHT_SHARES.ship, FLIGHT_SHARES.prepare];
    expect(w[0]).toBe(0);
    expect(w[1]).toBe(s[0]);
    expect(s[1]).toBe(p[0]);
    expect(p[1]).toBeLessThan(1); // (the runtime's own first draw and tune finish it)
  });

  it('draws its stages where their shares start, the map’s own name first', () => {
    const stages = flightStages('The system');
    expect(stages.map((x) => x.label)).toEqual(['The system', 'Your ship', 'First light']);
    expect(stages.map((x) => x.at)).toEqual([FLIGHT_SHARES.world[0], FLIGHT_SHARES.ship[0], FLIGHT_SHARES.prepare[0]]);
    expect(stageAt(stages, FLIGHT_SHARES.ship[0] + 0.01)).toBe(1);
  });

  it('draws no stage for a ship when none is flown, the map’s stage running on to first light', () => {
    const stages = flightStages('The Curve', false);
    expect(stages.map((x) => x.id)).toEqual(['world', 'prepare']);
    expect(stageAt(stages, FLIGHT_SHARES.ship[0] + 0.01)).toBe(0);
  });

  it('tells each part through its share, and the bar never goes back', () => {
    const heard = [];
    const step = shareSteps((v, s) => heard.push([+v.toFixed(3), s]));
    step('world', 0.5, 'load');
    step('ship', 0, 'ship');
    step('world', 0.2, 'load'); // (a late word from an earlier part)
    step('ship', 1, 'ship');
    step('prepare', 0.5, 'shaders');
    expect(heard).toEqual([
      [0.225, 'load'],
      [0.45, 'ship'],
      [0.45, 'load'],
      [0.55, 'ship'],
      [0.76, 'shaders'],
    ]);
  });

  it('holds a k past its ends to the part', () => {
    const heard = [];
    const step = shareSteps((v) => heard.push(v));
    step('ship', -2, 'ship');
    step('ship', NaN, 'ship');
    step('ship', 9, 'ship');
    expect(heard).toEqual([0.45, 0.45, 0.55]);
  });

  it('resets a throttled progress reporter when a fresh load starts at 0', () => {
    const heard = [];
    const emit = throttled((p) => heard.push([p.value, p.step]));
    emit(0.4, 'shaders');
    emit(1, 'draw');
    emit(0, 'load');
    emit(0.2, 'load');
    expect(heard).toEqual([
      [0.4, 'shaders'],
      [1, 'draw'],
      [0, 'load'],
      [0.2, 'load'],
    ]);
  });
});
