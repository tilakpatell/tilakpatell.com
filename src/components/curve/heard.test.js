import { describe, expect, it, vi } from 'vitest';
import { heardFor, portalVoice } from './heard';

describe('what a portal in the Curve sounds like', () => {
  it('opens with the gun and the portal, and hums while it holds', () => {
    expect(heardFor(false, true)).toEqual({ plays: ['gun', 'portal-open'], hum: true });
  });
  it('snaps shut only if it was still open, and rushes when gone through', () => {
    expect(heardFor(true, false)).toEqual({ plays: ['portal-close'], hum: false });
    expect(heardFor(false, false)).toEqual({ plays: [], hum: false });
    expect(heardFor(true, 'through')).toEqual({ plays: ['portal-through'], hum: false });
    expect(heardFor(true, null)).toEqual({ plays: [], hum: false });
  });
  it('keeps one hum at a time and stops it with the portal', () => {
    const sound = vi.fn();
    const hums = [];
    const hum = () => {
      const h = { stop: vi.fn() };
      hums.push(h);
      return h;
    };
    const voice = portalVoice({ sound, hum });
    voice.hear(true);
    voice.hear(true); // (a second shot replaces the first portal)
    expect(hums).toHaveLength(2);
    expect(hums[0].stop).toHaveBeenCalledTimes(1);
    voice.hear('through');
    expect(hums[1].stop).toHaveBeenCalledTimes(1);
    voice.hear(false); // (the portal gone after it: nothing more to hear)
    expect(sound.mock.calls.map((c) => c[0])).toEqual(['gun', 'portal-open', 'gun', 'portal-open', 'portal-through']);
    voice.hear(null);
    expect(hums).toHaveLength(2);
  });
});
