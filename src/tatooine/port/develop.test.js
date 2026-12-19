import { describe, expect, it } from 'vitest';
import { exposureScale, filmView, meterLux, whiteBalanceMatrix } from './develop.js';

// Reference numbers from scripts/houdini/world/sky/camera.py (claude/tatooine-weather-2): film_view on single pixels
// and white_balance_matrix(5500), run in Python on 17 December (scripts/tatooine/port/camera_pack.py writes them again).
const WB = [0.963076, -0.055534, -0.01011, 0.002632, 1.013274, -0.003738, 0.004697, 0.01694, 1.189802];
const FILM = [
  [[0.05, 0.04, 0.03], [0.14737, 0.12384, 0.09634]],
  [[0.18, 0.18, 0.18], [0.46136, 0.46136, 0.46136]],
  [[0.5, 0.3, 0.15], [0.71765, 0.533, 0.33092]],
  [[1.4, 1.0, 0.5], [0.99048, 0.86267, 0.66924]],
  [[0.01, 0.012, 0.02], [0.02228, 0.02673, 0.04437]],
];

describe("the heartland's camera response", () => {
  it('white-balances as the Python camera does', () => {
    whiteBalanceMatrix(5500).forEach((v, i) => expect(v).toBeCloseTo(WB[i], 5));
  });
  it('develops pixels as the Python film view does, within 0.003', () => {
    for (const [rgb, want] of FILM) filmView(rgb).forEach((v, i) => expect(Math.abs(v - want[i])).toBeLessThan(0.003));
  });
  it('meters between the full light and where the camera stands, and puts a grey card at scene 0.18', () => {
    const info = { levelLux: 31258.5, skyOnLevelLux: 11957.9, sunsOnLevelLux: 19300.6, meterEvComp: 0 };
    expect(meterLux(info, 1)).toBeCloseTo(31258.5, 0);
    expect(meterLux(info, 0)).toBeCloseTo(Math.sqrt(31258.5 * 11957.9), 0);
    expect(meterLux({ ...info, meterEvComp: -1.5 }, 1)).toBeCloseTo(31258.5 * 2 ** 1.5, 0);
    expect(0.18 * (31258.5 * 0.18 / Math.PI) / 0.18 * exposureScale(31258.5)).toBeCloseTo(0.18, 6);
  });
});
