import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCENE } from '../../lib/cutscene/clock';
import { arrivalFilm, playArrivalFilm } from './arrivalFilm';
import { FIRST_MS } from './overlay';

describe('the Hogwarts arrival films', () => {
  const falcon = { kind: 'falcon', loadout: { paint: 'stock', fins: 'stock' }, tiers: { engines: 1 } };
  it('selects the cut recorded for the outcome', () => {
    expect(arrivalFilm('/hogwarts', falcon)).toBe('/films/arrivals/smooth.mp4');
    expect(arrivalFilm('/hogwarts', falcon, 'crash')).toBe('/films/arrivals/crash.mp4');
  });
  it('respects the ship, build, paint and fittings the visitor flies', () => {
    for (const dress of [null, { kind: 'xwing' }, { ...falcon, build: {} }, { ...falcon, paint: 'red' }, { ...falcon, loadout: { booster: 'srb' } }, { ...falcon, tiers: { scanner: 3 } }])
      expect(arrivalFilm('/hogwarts', dress, 'crash')).toBeNull();
    expect(arrivalFilm('/projects', falcon)).toBeNull();
  });
});

describe('native playback over the world being prepared', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const start = () => {
    const video = { play: vi.fn().mockResolvedValue(undefined), pause: vi.fn(), load: vi.fn(), removeAttribute: vi.fn(), currentTime: 12 };
    const events = { setView: vi.fn(), onDissolve: vi.fn(), onDone: vi.fn(), onFallback: vi.fn() };
    const run = playArrivalFilm({ video, url: '/test.mp4', ...events });
    return { run, video, ...events };
  };
  it('holds its final frame until Hogwarts is ready and then releases the arrival', () => {
    const { video, run, onDissolve, onDone } = start();
    video.onplaying();
    expect(run.key('Enter')).toBe(false);
    video.onended();
    expect(onDissolve).not.toHaveBeenCalled();
    run.ready();
    expect(onDissolve).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SCENE.dissolve);
    expect(onDone).toHaveBeenCalledTimes(1);
    run.end();
  });
  it('allows skip by gamepad as soon as the destination can draw', () => {
    const { run, onDissolve } = start();
    run.ready();
    expect(run.pad('left')).toBe(false);
    expect(run.pad('a')).toBe(true);
    expect(run.pad('a')).toBe(false);
    expect(onDissolve).toHaveBeenCalledTimes(1);
    run.end();
  });
  it('retries muted after autoplay denial and releases stalled media', async () => {
    const { video, run, onFallback } = start();
    run.hide();
    video.play.mockRejectedValueOnce({ name: 'NotAllowedError' });
    run.show();
    await Promise.resolve();
    expect(video.muted).toBe(true);
    expect(video.play).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(FIRST_MS);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(video.removeAttribute).toHaveBeenCalledWith('src');
  });
  it('backs out of the playback without a late fallback on another route', () => {
    const { run, video, onFallback, onDone } = start();
    run.end();
    expect(video.onended).toBeNull();
    vi.runAllTimers();
    expect(onFallback).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});
