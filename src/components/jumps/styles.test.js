import { describe, expect, it, vi } from 'vitest';
import { T } from '../hyperspace3d/timeline';
import { JUMP_STYLES, jumpEvent, jumpFrom, jumpStyle, warmCrewJump, warmJump } from './styles';

vi.mock('./PortalJump', () => ({ default: function PortalJump() {} }));
vi.mock('./BlueSkyJump', () => ({ default: function BlueSkyJump() {} }));
vi.mock('../Hyperspace', () => ({ default: function Hyperspace() {} }));

describe('the jump styles', () => {
  it('fall back to the site’s own jump', () => {
    expect(jumpStyle('portal')).toBe('portal');
    expect(jumpStyle('bluesky')).toBe('bluesky');
    expect(jumpStyle('hyper')).toBe('hyper');
    expect(jumpStyle(undefined)).toBe('hyper');
    expect(jumpStyle('warp')).toBe('hyper');
    expect(JUMP_STYLES[0]).toBe('hyper');
  });

  it('make the event App listens for, with the style in it', () => {
    const e = jumpEvent('portal');
    expect(e.type).toBe('tp:hyperspace');
    expect(e.detail.style).toBe('portal');
    expect(jumpEvent().detail.style).toBe('hyper');
    expect(jumpEvent('nope').detail.style).toBe('hyper');
  });

  it('carries what to do once the jump has the screen dark, when asked', () => {
    const onPeak = () => {};
    expect(jumpEvent('hyper', { onPeak }).detail.onPeak).toBe(onPeak);
    expect(jumpEvent('portal', { onPeak }).detail.style).toBe('portal');
    expect(jumpEvent('hyper').detail).not.toHaveProperty('onPeak');
  });

  it('starts partway along its timeline when asked, but never past the flash', () => {
    expect(jumpEvent('portal', { from: 880 }).detail.from).toBe(880);
    expect(jumpEvent('portal').detail).not.toHaveProperty('from');
    expect(jumpEvent('portal', { from: 0 }).detail).not.toHaveProperty('from');
    expect(jumpFrom(-5)).toBe(0);
    expect(jumpFrom(Number.NaN)).toBe(0);
    expect(jumpFrom('880')).toBe(0);
    expect(jumpFrom(T.end)).toBe(T.jump); // (a page waiting on the dark still gets it)
    expect(jumpEvent('portal', { quiet: true }).detail.quiet).toBe(true);
    expect(jumpEvent('portal').detail).not.toHaveProperty('quiet');
  });

  it('names where a flight map’s jump is going and its length, for the caption, and nothing else', () => {
    const d = jumpEvent('hyper', { to: 'Marvel', seconds: 1.8 }).detail;
    expect(d.to).toBe('Marvel');
    expect(d.seconds).toBe(1.8);
    expect(jumpEvent('hyper', { to: 'Marvel' }).detail.seconds).toBe(0);
    expect(jumpEvent('hyper', { to: 'Marvel', seconds: Number.NaN }).detail.seconds).toBe(0);
    expect(jumpEvent('hyper', { seconds: 2 }).detail).not.toHaveProperty('to');
    expect(jumpEvent('hyper', { to: '' }).detail).not.toHaveProperty('to');
    expect(jumpEvent('hyper').detail).not.toHaveProperty('seconds');
  });

  it('keep a crew’s overlay once fetched, so App draws it without suspending', async () => {
    expect(warmJump('portal')).toBeUndefined();
    await warmCrewJump('portal');
    await warmCrewJump('bluesky');
    expect(warmJump('portal')?.name).toBe('PortalJump');
    expect(warmJump('bluesky')?.name).toBe('BlueSkyJump');
  });

  it('fetch the site’s own for a ship whose jump it is: its launch is the scene’s, and the overlay joins at the flash', async () => {
    expect(warmJump('hyper')).toBeUndefined();
    await warmCrewJump(undefined);
    expect(warmJump('hyper')?.name).toBe('Hyperspace');
    await warmCrewJump('warp');
    expect(warmJump('warp')).toBeUndefined();
  });
});
