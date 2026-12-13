import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AXES, KEYS, SHARED_KEYS, inputOf } from './keys';
import * as flight from './module';
import * as shared from './shared';

describe('the flight’s keys', () => {
  it('are the tables the module and the shared world hand out, the same objects', () => {
    expect(flight.KEYS).toBe(KEYS);
    expect(flight.AXES).toBe(AXES);
    expect(flight.inputOf).toBe(inputOf);
    expect(shared.SHARED_KEYS).toBe(SHARED_KEYS);
  });

  it('holds the keys as they were', () => {
    expect(KEYS).toEqual({
      noseDown: ['KeyW', 'ArrowUp'],
      noseUp: ['KeyS', 'ArrowDown'],
      rollLeft: ['KeyA'],
      rollRight: ['KeyD'],
      yawLeft: ['KeyQ', 'ArrowLeft'],
      yawRight: ['KeyE', 'ArrowRight'],
      faster: ['ShiftLeft', 'ShiftRight', 'KeyR'],
      slower: ['KeyF', 'ControlLeft', 'ControlRight'],
    });
    expect(AXES).toEqual({ pitch: ['noseDown', 'noseUp'], roll: ['rollLeft', 'rollRight'], yaw: ['yawRight', 'yawLeft'], throttle: ['slower', 'faster'] });
    expect(SHARED_KEYS).toEqual({ build: ['KeyB'], unbuild: ['KeyX'], fire: ['Space'] });
  });

  it('reads the stick into the axes, held to −1…1', () => {
    expect(inputOf({ axis: (n) => (n === 'pitch' ? -1 : 0), stick: { x: 0.5, y: -0.5 } })).toEqual({ pitch: -1, roll: 0.5, yaw: 0, throttle: 0 });
    expect(inputOf(null)).toEqual({ pitch: 0, roll: 0, yaw: 0, throttle: 0 });
  });

  it('flies with the controller sticks and analogue triggers', () => {
    expect(inputOf({ pad: { lx: 0.5, ly: -0.4, rx: 0.3, ltv: 0.2, rtv: 0.8 } })).toEqual({ pitch: -0.4, roll: 0.5, yaw: -0.3, throttle: 0.6000000000000001 });
  });

  it('imports nothing, so the landing’s rules can read them', () => {
    const text = readFileSync(new URL('./keys.js', import.meta.url), 'utf8');
    expect(text).not.toMatch(/^\s*import\b/m);
  });
});
