import { describe, expect, it } from 'vitest';
import { ENGINE_MIX, easeEngine, engineMix } from './engineMix';
import { SHIP } from './ship';

const SPEC = { rate: [0.8, 1.2], tone: [1000, 8000], gain: 0.5 };
const dB = (a, b) => 20 * Math.log10(a / b);
// (a run of frames at 60 a second, each input eased on the last, as shipEngine hears them)
function fly(inputs, spec = SPEC, dt = 1 / 60) {
  let eased = null;
  return inputs.map((input) => {
    eased = easeEngine(eased, input, dt);
    return engineMix(eased, spec);
  });
}
const frames = (s, input) => Array.from({ length: Math.round(s * 60) }, () => input);

describe('engineMix: an engine by its layers, one rule for every ship', () => {
  it('idles parked, quietly, and is silent off', () => {
    const m = engineMix({ speed: 0, cruise: 3, throttle: 0, rush: 0 }, SPEC);
    expect(m.rate).toBeCloseTo(0.8);
    expect(m.tone).toBeCloseTo(1000);
    expect(m.gain).toBeCloseTo(0.5 * ENGINE_MIX.idle);
    expect(m.body).toBeCloseTo(ENGINE_MIX.body.rest);
    expect(m.burn).toBe(0);
    expect(m.retro).toBe(0);
    expect(engineMix({ speed: 3, cruise: 3, on: false }, SPEC).gain).toBe(0);
    // (the idle is quieter than flat out, but by no more than a few decibels: it is still an engine)
    const full = engineMix({ speed: 3, cruise: 3, throttle: 1, rush: 0 }, SPEC);
    expect(dB(full.gain, m.gain)).toBeGreaterThan(3);
    expect(dB(full.gain, m.gain)).toBeLessThan(6.5);
  });

  it('answers the throttle before the speed comes up', () => {
    const parked = engineMix({ speed: 0, cruise: 3, throttle: 0, rush: 0 }, SPEC);
    const opened = engineMix({ speed: 0, cruise: 3, throttle: 1, rush: 0 }, SPEC);
    expect(opened.gain).toBeGreaterThan(parked.gain);
    expect(opened.tone).toBeGreaterThan(parked.tone);
    expect(opened.body).toBeGreaterThan(parked.body);
  });

  it('moves the recording’s pitch a few semitones at most, never a whine', () => {
    const wide = { ...SPEC, rate: [0.5, 2] };
    for (const speed of [0, 1, 3, 30, 300])
      for (const rush of [0, 0.5, 1])
        for (const warp of [0, 1]) {
          const { rate } = engineMix({ speed, cruise: 3, throttle: 1, rush, warp }, wide);
          expect(rate).toBeGreaterThanOrEqual(0.5 - 1e-9);
          expect(12 * Math.log2(rate / 0.5)).toBeLessThanOrEqual(ENGINE_MIX.pitch + 1e-9);
        }
    expect(ENGINE_MIX.pitch).toBeLessThanOrEqual(3);
  });

  it('rises with the speed, the boost and super speed, each on top of the last', () => {
    const cruise = engineMix({ speed: 3, cruise: 3, throttle: 1, rush: 0 }, SPEC);
    const boost = engineMix({ speed: 60, cruise: 3, throttle: 1, rush: 1 }, SPEC);
    const warp = engineMix({ speed: 300, cruise: 3, throttle: 1, rush: 1, warp: 1 }, SPEC);
    expect(boost.rate).toBeGreaterThan(cruise.rate);
    expect(warp.rate).toBeGreaterThan(boost.rate);
    expect(boost.burn).toBeGreaterThan(cruise.burn);
    expect(warp.burnRate).toBeGreaterThan(boost.burnRate);
  });

  it('swells into a boost without blaring: a decibel or so on the recording', () => {
    const cruise = engineMix({ speed: 3, cruise: 3, throttle: 1, rush: 0 }, SPEC);
    const boost = engineMix({ speed: 6, cruise: 3, throttle: 1, rush: 1 }, SPEC);
    expect(dB(boost.gain, cruise.gain)).toBeGreaterThan(0.3);
    expect(dB(boost.gain, cruise.gain)).toBeLessThan(1.5);
    expect(boost.burn).toBeLessThanOrEqual(ENGINE_MIX.burn.full + ENGINE_MIX.burn.detail);
  });

  it('lets the burn die away once the afterburner is out, the pitch kept', () => {
    const lit = engineMix({ speed: 60, cruise: 3, throttle: 1, rush: 1, burning: 1 }, SPEC);
    const out = engineMix({ speed: 60, cruise: 3, throttle: -1, rush: 1, burning: 0 }, SPEC);
    expect(out.burn).toBeLessThan(lit.burn * 0.3);
    expect(out.rate).toBeCloseTo(lit.rate);
  });

  it('fires the retros braking while it still moves, not parked', () => {
    expect(engineMix({ speed: 3, cruise: 3, throttle: -1, rush: 0 }, SPEC).retro).toBeCloseTo(ENGINE_MIX.retro.full);
    expect(engineMix({ speed: 0, cruise: 3, throttle: -1, rush: 0 }, SPEC).retro).toBe(0);
    expect(engineMix({ speed: 3, cruise: 3, throttle: 1, rush: 0 }, SPEC).retro).toBe(0);
  });

  it('hears an old caller by its speed and its boost', () => {
    const m = engineMix({ speed: 3, cruise: 3, boost: true }, SPEC);
    expect(m.burn).toBeGreaterThan(ENGINE_MIX.burn.full * 0.9);
    expect(m.body).toBeCloseTo(ENGINE_MIX.body.full);
    expect(m.retro).toBe(0);
  });

  it('reads the map’s cruise', () => expect(ENGINE_MIX.cruise).toBe(SHIP.cruise));
});

describe('easeEngine: the levels heard ease, so a key is never a jump', () => {
  it('starts where it is asked to, with no glide in from nothing', () => {
    const e = easeEngine(null, { speed: 3, cruise: 3, throttle: 1, rush: 0 }, 1 / 60);
    expect(e.speed).toBe(3);
    expect(e.throttle).toBe(1);
  });

  it('spools up in about a second and winds down slower', () => {
    const up = fly([...frames(0.1, { speed: 0, cruise: 3, throttle: 0 }), ...frames(1.2, { speed: 0, cruise: 3, throttle: 1 })]);
    const idle = up[5].gain;
    const top = engineMix({ speed: 0, cruise: 3, throttle: 1 }, SPEC).gain;
    expect(up[7].gain - idle).toBeLessThan((top - idle) * 0.15); // (a frame or two in: barely moved)
    expect(up.at(-1).gain - idle).toBeGreaterThan((top - idle) * 0.9); // (a second and more: there)
    expect(ENGINE_MIX.ease.down).toBeGreaterThan(ENGINE_MIX.ease.up * 1.5);
  });

  it('keeps a tapped throttle from pumping: under 2 dB from one tenth of a second to the next', () => {
    const taps = [];
    for (let i = 0; i < 6; i++) taps.push(...frames(0.5, { speed: 2, cruise: 3, throttle: 1 }), ...frames(0.5, { speed: 2, cruise: 3, throttle: 0 }));
    const run = fly(taps);
    let worst = 0;
    for (let i = 6; i < run.length; i += 6) worst = Math.max(worst, Math.abs(dB(run[i].gain, run[i - 6].gain)));
    expect(worst).toBeLessThan(2);
    expect(worst).toBeGreaterThan(0); // (but it does answer)
  });

  it('eases the boost in and out, and the retros', () => {
    const run = fly([...frames(0.5, { speed: 3, cruise: 3, throttle: 1, rush: 0 }), ...frames(0.05, { speed: 3, cruise: 3, throttle: 1, rush: 1 })]);
    expect(run.at(-1).burn).toBeLessThan(ENGINE_MIX.burn.full * 0.4);
    const brake = fly([...frames(0.5, { speed: 3, cruise: 3, throttle: 1 }), ...frames(0.05, { speed: 3, cruise: 3, throttle: -1 })]);
    expect(brake.at(-1).retro).toBeLessThan(ENGINE_MIX.retro.full * 0.5);
  });

  it('switches off at once', () => {
    const e = easeEngine(easeEngine(null, { speed: 3, cruise: 3, throttle: 1 }, 0), { on: false }, 1 / 60);
    expect(engineMix(e, SPEC).gain).toBe(0);
  });

  it('takes a long or broken frame as a short one', () => {
    const e = easeEngine(easeEngine(null, { speed: 0, cruise: 3, throttle: 0 }, 0), { speed: 0, cruise: 3, throttle: 1 }, Number.NaN);
    expect(e.throttle).toBe(0);
    const long = easeEngine(easeEngine(null, { speed: 0, cruise: 3, throttle: 0 }, 0), { speed: 0, cruise: 3, throttle: 1 }, 30);
    expect(long.throttle).toBeLessThan(1);
  });
});
