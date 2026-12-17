import { describe, expect, it } from 'vitest';
import { HANDS, HOMES, SURFACES, absentAtStart, parseArgs, shotName, sizeOf, statesOf, surfaceById } from './plan.mjs';

describe('the surfaces and their states', () => {
  it('are the brief’s eight, in the order of work', () => {
    expect(SURFACES.map((s) => s.id)).toEqual(['home-approach', 'home-inside', 'dock-approach', 'dock-inside', 'galaxy-port', 'menus', 'refused', 'phones']);
  });

  it('name every state once in a surface, in kebab case, each saying what it is', () => {
    for (const s of SURFACES) {
      const ids = statesOf(s.id).map((t) => t.id);
      expect(new Set(ids).size, s.id).toBe(ids.length);
      for (const t of statesOf(s.id)) {
        expect(t.id, s.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
        expect(t.what.length, t.id).toBeGreaterThan(8);
      }
    }
  });

  it('shoot the six home stations alike, each in its own name', () => {
    expect(HOMES).toEqual(['home', 'experience', 'projects', 'resume', 'contact', 'terminal']);
    for (const surface of ['home-approach', 'home-inside']) {
      const ids = statesOf(surface).map((t) => t.id);
      for (const h of HOMES) expect(ids.some((id) => id.startsWith(`${h}-`)), `${surface} ${h}`).toBe(true);
      const per = HOMES.map((h) => ids.filter((id) => id.startsWith(`${h}-`)).length);
      expect(new Set(per).size, surface).toBe(1);
    }
  });

  it('take every generated family and every room with an interface of its own', () => {
    const ids = statesOf('dock-inside').map((t) => t.id);
    for (const f of ['own', 'rm', 'sw', 'weathered']) expect(ids.some((id) => id.startsWith(`${f}-`)), f).toBe(true);
    for (const room of ['stall', 'haggle', 'exchange', 'bench', 'job-board', 'bartender', 'outfitter', 'shipyard', 'loader']) expect(ids.some((id) => id.includes(room)), room).toBe(true);
  });

  it('list each refusal the brief names', () => {
    const ids = statesOf('refused').map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['hull-too-large', 'failed-seal', 'hard-landing', 'too-little-money', 'hold-full', 'contraband-at-military-post', 'haggle-walked-away', 'station-with-no-bay']));
  });

  it('stop a phone at every way into a station', () => {
    const ids = statesOf('phones').map((t) => t.id);
    for (const phone of ['phone-small', 'phone'])
      for (const way of ['direct-link', 'saved-visit', 'test-address', 'station-link', 'from-classic']) expect(ids, `${phone} ${way}`).toContain(`${phone}-${way}`);
  });

  it('say which hands each surface is driven by', () => {
    for (const s of SURFACES) {
      expect(s.hands.length, s.id).toBeGreaterThan(0);
      for (const h of s.hands) expect(HANDS).toContain(h);
    }
    expect(surfaceById('phones').hands).toEqual(['touch']);
  });

  it('write what is known absent before a shot is taken, each with its reason', () => {
    const gone = absentAtStart();
    expect(gone.length).toBeGreaterThan(0);
    for (const a of gone) {
      expect(statesOf(a.surface).some((t) => t.id === a.state), a.state).toBe(true);
      expect(a.why.length, a.state).toBeGreaterThan(20);
    }
    // Projects lands in its own hangar: no doors and no lift to film
    expect(gone.map((a) => a.state)).toEqual(expect.arrayContaining(['projects-seal', 'projects-lift']));
  });

  it('throws on a surface it does not have', () => {
    expect(() => statesOf('nowhere')).toThrow(/no such surface/);
  });
});

describe('parseArgs', () => {
  it('takes the house’s defaults: every surface, the three sizes here, Low', () => {
    const a = parseArgs([], {});
    expect(a.surfaces).toEqual(SURFACES.map((s) => s.id));
    expect(a.sizes).toEqual(['1920x1080', '1366x768', '1180x820t', '820x1180t']);
    expect(a.quality).toEqual(['low']);
    expect(a.out).toBe('lab/stations-ux-shots');
    expect(a.port).toBe(5173);
    expect(a.serve).toBe(false);
    expect(a.stations).toEqual(HOMES);
    expect(a.hands).toEqual(['keys']);
  });

  it('takes the hands for the sizes with no touch, keys and a controller', () => {
    expect(parseArgs(['--hands', 'keys,pad'], {}).hands).toEqual(['keys', 'pad']);
    expect(() => parseArgs(['--hands', 'touch'], {})).toThrow(/a size ending in t/);
  });

  it('reads the desktop runner’s line unchanged, OUT over --out', () => {
    const a = parseArgs(['--quality', 'ultra', '--sizes', '3840x2160,1920x1080', '--out', 'x'], { OUT: '/runs/42' });
    expect(a.quality).toEqual(['ultra']);
    expect(a.sizes).toEqual(['3840x2160', '1920x1080']);
    expect(a.out).toBe('/runs/42');
  });

  it('narrows the surfaces and the home stations, and refuses ones it lacks', () => {
    expect(parseArgs(['--surfaces', 'home-inside,refused', '--stations', 'terminal'], {})).toMatchObject({ surfaces: ['home-inside', 'refused'], stations: ['terminal'] });
    expect(() => parseArgs(['--surfaces', 'cockpit'], {})).toThrow(/no such surface: cockpit/);
    expect(() => parseArgs(['--stations', 'moon'], {})).toThrow(/no such home station: moon/);
    expect(() => parseArgs(['--sizes', '1920by1080'], {})).toThrow(/a size is/);
  });

  it('takes a flag with no value as true, and a tag', () => {
    expect(parseArgs(['--serve', '--tag', 'before'], {})).toMatchObject({ serve: true, tag: 'before' });
  });
});

describe('sizeOf and shotName', () => {
  it('reads a tablet by touch from its t', () => {
    expect(sizeOf('820x1180t')).toEqual({ width: 820, height: 1180, touch: true, name: '820x1180t' });
    expect(sizeOf('1366x768')).toEqual({ width: 1366, height: 768, touch: false, name: '1366x768' });
  });

  it('names a picture and its plate by surface, number, state, size, quality and tag', () => {
    expect(shotName({ surface: 'home-inside', n: 3, state: 'terminal-lobby', size: '1920x1080', quality: 'low' })).toBe('home-inside/03-terminal-lobby-1920x1080-low.png');
    expect(shotName({ surface: 'refused', n: 12, state: 'hold-full', size: '1180x820t', quality: 'mid', tag: 'pad', plate: true })).toBe('refused/12-hold-full-1180x820t-mid-pad-plate.png');
  });
});
