import { describe, expect, it, vi } from 'vitest';

describe('sound(name)', () => {
  it('loads gameAudio once, and plays every sound asked for', async () => {
    const zap = vi.fn();
    const thud = vi.fn();
    let loads = 0;
    vi.doMock('../../games/gameAudio', () => {
      loads++;
      return { zap, thud };
    });
    const { sound, soundReady } = await import('./sound');
    sound('zap');
    sound('thud');
    await soundReady();
    sound('zap');
    expect(loads).toBe(1);
    expect(zap).toHaveBeenCalledTimes(2);
    expect(thud).toHaveBeenCalledTimes(1);
  });
});
