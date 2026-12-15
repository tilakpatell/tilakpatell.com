import { describe, expect, it, vi } from 'vitest';
import script from './worlds/hogwarts/script';
import { cutsceneWay, landsLive, readyWays, wayReady } from './wayIn';
import { cutscene, endCutscene } from './store';
import { LIVE_CRASH } from '../universe/entry';
import { UNIVERSES } from '../universe/universes';

const ok = { reduced: false, ask: false, can: true, script, dress: { kind: 'xwing' } };

describe('whether the map’s way in plays a cutscene', () => {
  it('plays where everything holds', () => {
    expect(wayReady('/hogwarts', ok)).toBe(true);
  });

  it('doesn’t with less motion asked for', () => {
    expect(wayReady('/hogwarts', { ...ok, reduced: true })).toBe(false);
  });

  it('doesn’t where the world gate would ask first', () => {
    expect(wayReady('/hogwarts', { ...ok, ask: true })).toBe(false);
  });

  it('doesn’t where the browser can’t, or hasn’t said yet', () => {
    expect(wayReady('/hogwarts', { ...ok, can: false })).toBe(false);
    expect(wayReady('/hogwarts', { ...ok, can: null })).toBe(false);
  });

  it('doesn’t before its script is in, nor with another world’s', () => {
    expect(wayReady('/hogwarts', { ...ok, script: null })).toBe(false);
    expect(wayReady('/middle-earth', ok)).toBe(false);
  });

  it('doesn’t with no ship to dress', () => {
    expect(wayReady('/hogwarts', { ...ok, dress: null })).toBe(false);
  });
});

describe('asking ahead whether this browser can play one', () => {
  it('asks once the page is quiet, as the map comes up, not at once', () => {
    const idle = vi.fn();
    readyWays({ idle });
    expect(idle).toHaveBeenCalledTimes(1);
    expect(idle.mock.calls[0][1]).toEqual({ timeout: 4000 });
  });
});

describe('a world that brings the ship down itself', () => {
  const falcon = { kind: 'falcon', loadout: { paint: 'stock' } };

  it('lands the Falcon live in Hogwarts, painted or not, and nothing it can’t draw', () => {
    expect(landsLive('/hogwarts', falcon)).toBe(true);
    expect(landsLive('/hogwarts', { ...falcon, loadout: { paint: 'red' } })).toBe(true);
    expect(landsLive('/hogwarts', { kind: 'xwing' })).toBe(false);
    expect(landsLive('/hogwarts', { ...falcon, build: {} })).toBe(true); // (an old save's garage build is never flown: the Falcon itself comes)
    expect(landsLive('/hogwarts', null)).toBe(false);
    expect(landsLive('/middle-earth', falcon)).toBe(false);
    expect(landsLive('/middle-earth/shire', falcon)).toBe(true); // (Middle-earth's own way down: Hobbiton)
    expect(landsLive('/dot-matrix', falcon)).toBe(true); // (onto the island's beach)
    expect(landsLive('/dot-matrix', { kind: 'xwing' })).toBe(false);
  });

  it('takes a ship flown in too fast on into every world that brings it down, to crash there (universe/entry.js’s LIVE_CRASH)', () => {
    for (const u of UNIVERSES) expect([u.id, LIVE_CRASH.has(u.id)]).toEqual([u.id, landsLive(u.lands ?? u.to, { kind: 'falcon' })]);
  });

  it('holds the cloud over the page with the landing to bring down, a crash or a set-down', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    try {
      for (const outcome of ['smooth', 'crash']) {
        expect(cutsceneWay({ to: '/hogwarts', colour: '#b8c8e8', dress: falcon, outcome })).toBe(true);
        expect(cutscene()).toMatchObject({ to: '/hogwarts', landing: outcome, colour: '#b8c8e8', script: undefined });
        endCutscene();
      }
      // (any other ship into it: the way cover, no film)
      expect(cutsceneWay({ to: '/hogwarts', colour: '#b8c8e8', dress: { kind: 'xwing' } })).toBe(false);
      expect(cutscene()).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
