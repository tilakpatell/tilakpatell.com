import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadBuffer, soundOn, voicesOn } from '../../lib/audio';
import { CLIPS } from '../../lib/clips';
import { warmProps } from '../universe/shared/ahead';
import { flightHudReady } from './flightHudReady';
import { arrivalAhead } from './arrivalAhead';

vi.mock('./flightHudReady', () => ({ flightHudReady: vi.fn() }));
vi.mock('../universe/shared/ahead', async (original) => ({ ...(await original()), warmProps: vi.fn() }));
vi.mock('../../lib/audio', async (original) => ({
  ...(await original()),
  soundOn: vi.fn(() => true),
  voicesOn: vi.fn(() => true),
  loadBuffer: vi.fn(),
}));

const start = { ship: 'xwing', system: 'tatooine', tier: 'high' };
const manifest = JSON.parse(readFileSync(new URL('../../../public/audio/voiced/manifest.json', import.meta.url), 'utf8'));
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => manifest })));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the first system behind the galaxy’s veil', () => {
  it('waits for the props and decodes the crew’s battle question, system, film clip and Artoo’s reply', async () => {
    const props = Promise.withResolvers();
    warmProps.mockReturnValueOnce(props.promise);
    const step = vi.fn();
    const done = arrivalAhead(start, step);
    expect(warmProps).toHaveBeenCalledWith({ tier: 'high', now: true });
    expect(step).toHaveBeenCalledWith(0);
    await vi.waitFor(() => expect(loadBuffer).toHaveBeenCalledWith('/audio/voiced/luke/5c04ea64.mp3'));
    expect(step).not.toHaveBeenCalledWith(1);
    props.resolve();
    await done;
    expect(loadBuffer).toHaveBeenCalledWith('/audio/voiced/luke/fccb6546.mp3');
    expect(loadBuffer).toHaveBeenCalledWith(CLIPS.notTheDroids.src);
    expect(loadBuffer).toHaveBeenCalledWith(CLIPS.r2Phrases.src);
    expect(step.mock.calls.some(([k]) => k > 0 && k < 1)).toBe(true);
    expect(step).toHaveBeenLastCalledWith(1);
  });

  it('waits for other crews too, even when a recording fails', async () => {
    const voice = Promise.withResolvers();
    loadBuffer.mockRejectedValueOnce(new Error('missing')).mockReturnValueOnce(voice.promise);
    const step = vi.fn();
    const done = arrivalAhead({ ...start, ship: 'falcon', tier: 'low' }, step);
    await vi.waitFor(() => expect(loadBuffer.mock.calls.length).toBeGreaterThan(1));
    expect(step).not.toHaveBeenCalledWith(1);
    voice.resolve();
    await done;
    expect(warmProps).toHaveBeenCalledWith({ tier: 'mid', now: true });
    expect(loadBuffer).toHaveBeenCalledWith(CLIPS.chewieRoar.src);
    expect(loadBuffer).not.toHaveBeenCalledWith(expect.stringContaining('/luke/'));
    expect(step).toHaveBeenLastCalledWith(1);
  });

  it('includes the flight HUD, the active fleet and the commander of a sworn crew', async () => {
    const wait = vi.fn();
    const battle = { sides: ['rebel', 'empire'], war: 'gcw', fighting: true };
    await arrivalAhead({ ...start, allegiance: { side: 'rebel', war: 'gcw' }, battle, models: { arrivals: () => [['awing', wait]] } });
    expect(wait).toHaveBeenCalledOnce();
    expect(flightHudReady).toHaveBeenCalledOnce();
    expect(loadBuffer).not.toHaveBeenCalledWith('/audio/voiced/luke/5c04ea64.mp3');
    expect(loadBuffer).toHaveBeenCalledWith(expect.stringContaining('/leia/'));
  });

  it('asks for no recordings with sound or voices off or without a crew', async () => {
    soundOn.mockReturnValueOnce(false);
    await arrivalAhead(start);
    voicesOn.mockReturnValueOnce(false);
    await arrivalAhead(start);
    await arrivalAhead({ ...start, ship: null });
    expect(loadBuffer).not.toHaveBeenCalled();
  });
});
