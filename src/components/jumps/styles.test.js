import { describe, expect, it, vi } from 'vitest';
import { T } from '../hyperspace3d/timeline';
import { JUMP_STYLES, RIDE_LOOKS, jumpEvent, jumpFrom, jumpStyle, rideOf, warmCrewJump, warmJump } from './styles';

const linked = vi.hoisted(() => []);
vi.mock('./jumpGL', () => ({ keepShader: (frag) => linked.push(frag) }));
vi.mock('./PortalJump', () => ({ default: Object.assign(function PortalJump() {}, { shader: 'portal goo' }) }));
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

  it('carries how hard a black hole had the ship, for a jump that strained, and nothing for one that didn’t', () => {
    expect(jumpEvent('hyper', { strain: 0.6 }).detail.strain).toBe(0.6);
    expect(jumpEvent('portal', { strain: 3 }).detail.strain).toBe(1);
    expect(jumpEvent('hyper', { strain: 0 }).detail).not.toHaveProperty('strain');
    expect(jumpEvent('hyper').detail).not.toHaveProperty('strain');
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

  it('carry a page’s word for the overlay’s way out, and only a function', () => {
    const out = () => {};
    expect(jumpEvent('portal', { onExit: out }).detail.onExit).toBe(out);
    expect(jumpEvent('portal', { onExit: 'soon' }).detail).not.toHaveProperty('onExit');
    expect(jumpEvent('portal').detail).not.toHaveProperty('onExit');
  });

  it('carry a ride through a great portal, its look the tunnel’s or a crossing’s, and nothing else as one', () => {
    expect(RIDE_LOOKS).toEqual(['hyper', 'gate', 'gatehome', 'rift', 'rifthome']);
    expect(jumpEvent('hyper', { ride: { look: 'gatehome' } }).detail.ride).toEqual({ look: 'gatehome' });
    expect(jumpEvent('hyper', { ride: { look: 'hyper' } }).detail.ride).toEqual({ look: 'hyper' });
    expect(jumpEvent('hyper', { from: 1030, ride: { look: 'rift' } }).detail).toMatchObject({ from: 1030, ride: { look: 'rift' } });
    expect(jumpEvent('hyper').detail).not.toHaveProperty('ride');
    expect(jumpEvent('hyper', { ride: true }).detail).not.toHaveProperty('ride');
    expect(jumpEvent('hyper', { ride: 'rift' }).detail).not.toHaveProperty('ride');
    expect(jumpEvent('hyper', { ride: { look: 'warp' } }).detail).not.toHaveProperty('ride');
    expect(jumpEvent('hyper', { ride: null }).detail).not.toHaveProperty('ride');
  });

  it('read a ride as its look alone, a fresh one each time, or none', () => {
    const asked = { look: 'rift', ship: 'cruiser' };
    expect(rideOf(asked)).toEqual({ look: 'rift' });
    expect(rideOf(asked)).not.toBe(asked);
    expect(rideOf(undefined)).toBeNull();
    expect(rideOf({})).toBeNull();
    expect(rideOf({ look: 'portal' })).toBeNull();
    expect(rideOf(['hyper'])).toBeNull();
  });

  it('forwards optional tunnel and seed when valid, ignoring invalid values', () => {
    expect(jumpEvent('hyper', { tunnel: 'hyperspace', seed: 42 }).detail).toMatchObject({ tunnel: 'hyperspace', seed: 42 });
    expect(jumpEvent('hyper', { tunnel: '', seed: Number.NaN }).detail).not.toHaveProperty('tunnel');
    expect(jumpEvent('hyper', { tunnel: 123, seed: 'abc' }).detail).not.toHaveProperty('seed');
  });

  it('carry no caption: where it goes and how long are the scene’s alone', () => {
    const d = jumpEvent('hyper', { to: 'Marvel', seconds: 1.8 }).detail;
    expect(d).not.toHaveProperty('to');
    expect(d).not.toHaveProperty('seconds');
  });

  it('keep a crew’s overlay once fetched, so App draws it without suspending', async () => {
    expect(warmJump('portal')).toBeUndefined();
    await warmCrewJump('portal');
    await warmCrewJump('bluesky');
    expect(warmJump('portal')?.name).toBe('PortalJump');
    expect(warmJump('bluesky')?.name).toBe('BlueSkyJump');
  });

  it('link a crew’s shader as its overlay is fetched, so the first frame of its crossing is the shader', async () => {
    linked.length = 0;
    await warmCrewJump('portal');
    expect(linked).toEqual(['portal goo']);
    await warmCrewJump('bluesky'); // (one with none to link is fine)
  });

  it('fetch the site’s own for a ship whose jump it is: its launch is the scene’s, and the overlay joins at the flash', async () => {
    expect(warmJump('hyper')).toBeUndefined();
    await warmCrewJump(undefined);
    expect(warmJump('hyper')?.name).toBe('Hyperspace');
    await warmCrewJump('warp');
    expect(warmJump('warp')).toBeUndefined();
  });
});
