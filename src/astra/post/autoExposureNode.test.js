import { describe, expect, it } from 'vitest';
import * as tsl from 'three/tsl';
import {
  EV100_PRESETS,
  HISTOGRAM_BINS,
  adaptEv100,
  createAutoExposureNode,
  ev100ToExposure,
  luminanceToBin,
  luminanceToEv100,
  luxToEv100,
  solveHistogramEv100,
} from './autoExposureNode';

describe('autoExposureNode — 21-stop EV100 log-luminance histogram auto-exposure', () => {
  it('spans 21+ physical stops from 100,000 lux Tatooine binary suns to 15 lux Rancor Pit to deep space', () => {
    const desertEv = luxToEv100(100000);
    const alleyEv = luxToEv100(2000);
    const rancorPitEv = luxToEv100(15);
    expect(desertEv).toBeCloseTo(15.29, 1);
    expect(alleyEv).toBeCloseTo(9.64, 1);
    expect(rancorPitEv).toBeCloseTo(2.58, 1);
    expect(EV100_PRESETS.universal.maxEv - EV100_PRESETS.universal.minEv).toBeGreaterThanOrEqual(21);

    // Higher EV stops exposure down monotonically by 2x per stop
    expect(ev100ToExposure(11) / ev100ToExposure(10)).toBeCloseTo(0.5, 6);
    expect(luminanceToEv100(0.18)).toBeCloseTo(Math.log2(0.18 * 8), 6);
  });

  it('trims bottom 40% dark void and top 5% blazing sun outliers from the 64-bin histogram', () => {
    const bins = new Uint32Array(HISTOGRAM_BINS);
    const midBin = luminanceToBin(4.0);
    // 35% deep black void, 61% mid-desert ground, 4% extreme blazing sun disc
    bins[0] = 3500;
    bins[midBin] = 6100;
    bins[HISTOGRAM_BINS - 1] = 400;

    const solved = solveHistogramEv100(bins);
    const pureBins = new Uint32Array(HISTOGRAM_BINS);
    pureBins[midBin] = 10000;
    const pure = solveHistogramEv100(pureBins);
    // Sun spike and dark void outliers must not jerk EV away from the main scene
    expect(Math.abs(solved.ev100 - pure.ev100)).toBeLessThan(0.25);
  });

  it('adapts asymmetrically (fast stop-down 1.8 stops/s, slower dark-adapt 0.6 stops/s) and honors deep-space lockFloor', () => {
    // Stepping from Rancor Pit (EV 2.6) into desert sun (EV 15.3)
    const brightStep = adaptEv100({ currentEv: 2.6, targetEv: 15.3, dt: 1.0, speedDown: 1.8, speedUp: 0.6 });
    expect(brightStep).toBeCloseTo(4.4, 5);

    // Stepping from desert sun (EV 15.3) into Rancor Pit (EV 2.6)
    const darkStep = adaptEv100({ currentEv: 15.3, targetEv: 2.6, dt: 1.0, speedDown: 1.8, speedUp: 0.6 });
    expect(darkStep).toBeCloseTo(14.7, 5);

    // Deep space floor lock: turning into shadow never opens exposure below floor
    const spaceShade = adaptEv100({ currentEv: 8.0, targetEv: -4.0, dt: 5.0, lockFloor: true, floorEv: 8.0 });
    expect(spaceShade).toBeCloseTo(8.0, 5);

    // Reduced motion snaps immediately
    const snap = adaptEv100({ currentEv: 2.6, targetEv: 15.3, dt: 0.016, reduced: true });
    expect(snap).toBeCloseTo(15.3, 5);
  });

  it('constructs a pure-TSL auto-exposure controller updating exposureUniform from lux and histogram bins', () => {
    const ae = createAutoExposureNode(tsl, tsl.vec4(1, 1, 1, 1), { preset: 'tatooine', initialEv: 15.0 });
    expect(ae.node.isNode).toBe(true);
    const res = ae.updateFromLux(15, { dt: 2.0 });
    expect(res.ev100).toBeCloseTo(13.8, 4);
    expect(ae.exposureUniform.value).toBeCloseTo(ev100ToExposure(13.8), 6);
  });
});
