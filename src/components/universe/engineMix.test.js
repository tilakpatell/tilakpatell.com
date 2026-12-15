import { describe, expect, it } from 'vitest';
import { ENGINE_MIX, engineMix } from './engineMix';
import { SHIP } from './ship';

const SPEC = { rate: [0.8, 1.2], tone: [1000, 8000], gain: 0.5 };

describe('engineMix: an engine by its layers, one rule for every ship', () => {
  it('idles parked, and is silent off', () => {
    const m = engineMix({ speed: 0, cruise: 3, throttle: 0, rush: 0 }, SPEC);
    expect(m.rate).toBeCloseTo(0.8);
    expect(m.tone).toBeCloseTo(1000);
    expect(m.gain).toBeCloseTo(0.5 * ENGINE_MIX.idle);
    expect(m.body).toBeCloseTo(ENGINE_MIX.body.rest);
    expect(m.burn).toBe(0);
    expect(m.retro).toBe(0);
    expect(engineMix({ speed: 3, cruise: 3, on: false }, SPEC).gain).toBe(0);
  });

  it('answers the throttle before the speed comes up', () => {
    const parked = engineMix({ speed: 0, cruise: 3, throttle: 0, rush: 0 }, SPEC);
    const opened = engineMix({ speed: 0, cruise: 3, throttle: 1, rush: 0 }, SPEC);
    expect(opened.gain).toBeGreaterThan(parked.gain);
    expect(opened.tone).toBeGreaterThan(parked.tone);
    expect(opened.body).toBeCloseTo(ENGINE_MIX.body.full);
  });

  it('rises with the speed, the boost and super speed, each on top of the last', () => {
    const cruise = engineMix({ speed: 3, cruise: 3, throttle: 1, rush: 0 }, SPEC);
    const boost = engineMix({ speed: 60, cruise: 3, throttle: 1, rush: 1 }, SPEC);
    const warp = engineMix({ speed: 300, cruise: 3, throttle: 1, rush: 1, warp: 1 }, SPEC);
    expect(boost.rate).toBeGreaterThan(cruise.rate);
    expect(warp.rate).toBeCloseTo(1.2);
    expect(boost.burn).toBeCloseTo(ENGINE_MIX.burn.full);
    expect(cruise.burn).toBe(0);
    expect(warp.burnRate).toBeGreaterThan(boost.burnRate);
  });

  it('lets the burn die away once the afterburner is out, the pitch kept', () => {
    const lit = engineMix({ speed: 60, cruise: 3, throttle: 1, rush: 1, burning: 1 }, SPEC);
    const out = engineMix({ speed: 60, cruise: 3, throttle: -1, rush: 1, burning: 0 }, SPEC);
    expect(out.burn).toBe(0);
    expect(out.rate).toBeCloseTo(lit.rate);
  });

  it('fires the retros braking while it still moves, not parked', () => {
    expect(engineMix({ speed: 3, cruise: 3, throttle: -1, rush: 0 }, SPEC).retro).toBeCloseTo(ENGINE_MIX.retro.full);
    expect(engineMix({ speed: 0, cruise: 3, throttle: -1, rush: 0 }, SPEC).retro).toBe(0);
    expect(engineMix({ speed: 3, cruise: 3, throttle: 1, rush: 0 }, SPEC).retro).toBe(0);
  });

  it('hears an old caller by its speed and its boost', () => {
    const m = engineMix({ speed: 3, cruise: 3, boost: true }, SPEC);
    expect(m.burn).toBeCloseTo(ENGINE_MIX.burn.full);
    expect(m.body).toBeCloseTo(ENGINE_MIX.body.full);
    expect(m.retro).toBe(0);
  });

  it('reads the map’s cruise', () => expect(ENGINE_MIX.cruise).toBe(SHIP.cruise));

  it('winds down slower than it spools up', () => {
    expect(ENGINE_MIX.fall).toBeGreaterThan(ENGINE_MIX.rise * 3);
  });
});
