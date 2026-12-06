import { afterEach, expect, it, vi } from 'vitest';
import { createRecord } from './record';
import { createScanner } from './scanner';

afterEach(() => vi.useRealTimers());

it('accepts one pulse, reports the cooldown on retries and releases the control once', () => {
  vi.useFakeTimers();
  const emit = vi.fn();
  const note = vi.fn();
  const scanner = createScanner({ emit, note });
  const args = {
    record: createRecord(), ship: { x: 0, y: 0, z: 0 }, core: { scanEvery: 8, scanReach: 100 },
    loaded: () => new Map([['E:0,0', { id: 'E:0,0', systems: [{ i: 40, at: [5, 5, 5] }] }]]),
  };
  expect(scanner.pulse({ ...args, loaded: () => new Map() })).toBe(false);
  expect(emit).not.toHaveBeenCalled();
  expect(scanner.pulse(args)).toBe(true);
  expect(emit.mock.calls[0][0]).toMatchObject({ type: 'scan', every: 8, survey: { scanned: 1, total: 1 } });
  vi.advanceTimersByTime(3100);
  expect(scanner.pulse(args)).toBe(false);
  expect(note.mock.lastCall[0]).toContain('5 s');
  vi.advanceTimersByTime(4900);
  expect(emit.mock.lastCall[0]).toEqual({ type: 'scannerReady' });
  expect(scanner.pulse(args)).toBe(true);
  scanner.dispose();
  vi.advanceTimersByTime(9000);
  expect(emit).toHaveBeenCalledTimes(3);
});
