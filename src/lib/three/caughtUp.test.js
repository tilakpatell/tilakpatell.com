import { describe, expect, it, vi } from 'vitest';
import { caughtUp } from './caughtUp';

describe('caughtUp', () => {
  it('asks a WebGPU device’s queue, and reads no pixel there', async () => {
    const onSubmittedWorkDone = vi.fn(() => Promise.resolve());
    const getContext = vi.fn();
    expect(await caughtUp({ backend: { device: { queue: { onSubmittedWorkDone } } }, getContext })).toBe(true);
    expect(onSubmittedWorkDone).toHaveBeenCalledTimes(1);
    expect(getContext).not.toHaveBeenCalled();
  });

  it('says false when the queue refuses or throws (a device lost)', async () => {
    expect(await caughtUp({ backend: { device: { queue: { onSubmittedWorkDone: () => Promise.reject(new Error('lost')) } } } })).toBe(false);
    expect(
      await caughtUp({
        backend: {
          device: {
            queue: {
              onSubmittedWorkDone: () => {
                throw new Error('gone');
              },
            },
          },
        },
      }),
    ).toBe(false);
  });

  it('reads one pixel on WebGL, which waits on the chip', async () => {
    const gl = { RGBA: 1, UNSIGNED_BYTE: 2, readPixels: vi.fn(), isContextLost: () => false };
    expect(await caughtUp({ getContext: () => gl })).toBe(true);
    expect(gl.readPixels).toHaveBeenCalledWith(0, 0, 1, 1, 1, 2, expect.any(Uint8Array));
  });

  it('says false with no context, a lost one, or one that cannot be read', async () => {
    expect(await caughtUp(null)).toBe(false);
    expect(await caughtUp({ getContext: () => null })).toBe(false);
    expect(
      await caughtUp({
        getContext: () => {
          throw new Error('no context');
        },
      }),
    ).toBe(false);
    expect(await caughtUp({ getContext: () => ({ readPixels: vi.fn(), isContextLost: () => true }) })).toBe(false);
    expect(await caughtUp({ getContext: () => ({}) })).toBe(false);
  });
});
