import { describe, expect, it } from 'vitest';
import { createRumble, effectsOf } from './rumble.js';
import { feelOf } from './events.js';

// a made-up pad: what it was asked to play, in `played`
const pad = ({ connected = true, actuator = true, fails = false } = {}) => {
  const p = { connected, played: [], resets: 0 };
  if (actuator)
    p.vibrationActuator = {
      playEffect: (type, params) => {
        p.played.push({ type, ...params });
        return fails ? Promise.reject(new Error('busy')) : Promise.resolve('complete');
      },
      reset: () => {
        p.resets++;
        return Promise.resolve();
      },
    };
  return p;
};

describe('a rumble, as the Gamepad API’s dual-rumble', () => {
  it('maps the table’s rumble to one effect a pulse, spaced by its gap', () => {
    expect(effectsOf({ strong: 0.5, weak: 0.25, ms: 80, pulses: 1, gap: 0 })).toEqual([{ startDelay: 0, duration: 80, strongMagnitude: 0.5, weakMagnitude: 0.25 }]);
    expect(effectsOf({ strong: 0.5, weak: 0.5, ms: 70, pulses: 2, gap: 70 }).map((e) => e.startDelay)).toEqual([0, 140]);
  });

  it('gives none for no rumble, and holds what it is handed to the API’s bounds', () => {
    expect(effectsOf(null)).toEqual([]);
    expect(effectsOf({ strong: 3, weak: -1, ms: 20.6, pulses: 1, gap: 0 })).toEqual([{ startDelay: 0, duration: 21, strongMagnitude: 1, weakMagnitude: 0 }]);
    expect(effectsOf({ strong: 0, weak: 0, ms: 50, pulses: 1, gap: 0 })).toEqual([]);
  });

  it('plays on every pad with a motor, and does nothing on one without or one unplugged', () => {
    const a = pad();
    const b = pad({ actuator: false });
    const c = pad({ connected: false });
    const r = createRumble({ pads: () => [a, b, null, c] });
    r.play(feelOf('hullStruck', 1).rumble);
    expect(a.played).toHaveLength(1);
    expect(a.played[0]).toMatchObject({ type: 'dual-rumble', duration: 80 });
    expect(c.played).toHaveLength(0);
  });

  it('takes a list of pads as well as a way to read them, and does nothing with none', () => {
    const a = pad();
    createRumble({ pads: [a] }).play(feelOf('kill', 1).rumble);
    expect(a.played).toHaveLength(1);
    expect(() => createRumble({ pads: null }).play(feelOf('kill', 1).rumble)).not.toThrow();
    expect(() => createRumble().play(feelOf('kill', 1).rumble)).not.toThrow();
  });

  it('swallows a pad’s refusal, and stops every pad', async () => {
    const a = pad({ fails: true });
    const r = createRumble({ pads: [a] });
    r.play(feelOf('shieldsGone', 1).rumble);
    expect(a.played).toHaveLength(2);
    await Promise.resolve();
    r.stop();
    expect(a.resets).toBe(1);
  });
});
