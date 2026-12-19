import { describe, expect, it } from 'vitest';
import { INSIDE, SHIP_INTERIORS, V_WORDS, canLaunchFrom, entryOf, insideOf, interiorOf, promptFor, stationsOf, vPress } from './insideOf';
import { SHIP_SIZE } from './scale';
import { CREWS } from './crews';

describe('insideOf', () => {
  it('names every ship you fly and every crew ship', () => {
    for (const kind of Object.keys(SHIP_SIZE)) expect(insideOf(kind), kind).not.toBeNull();
    for (const crew of CREWS) expect(interiorOf(crew.id), crew.id).not.toBeNull();
  });

  it('walks the ships with standing cabins and seats single-seat craft', () => {
    expect(insideOf('falcon')).toBe('walk');
    expect(insideOf('rv')).toBe('walk');
    expect(insideOf('destroyer')).toBe('decks');
    expect(insideOf('xwing')).toBe('cockpit');
    expect(insideOf('cruiser')).toBe('cockpit');
  });

  it('exposes capabilities, prompts and stations for every ship', () => {
    for (const [kind, info] of Object.entries(SHIP_INTERIORS)) {
      expect(info.kind).toBe(kind);
      expect(info.name).toBeTruthy();
      expect(info.crew).toBeTruthy();
      expect(info.prompts.enter).toBeTruthy();
      expect(info.prompts.exit).toBeTruthy();
      expect(stationsOf(kind).length).toBeGreaterThanOrEqual(2);
      expect(stationsOf(kind)[0].mode).toBe('chase');
    }
    expect(interiorOf('destroyer').hasCockpit).toBe(false);
    expect(interiorOf('falcon').hasCockpit).toBe(true);
    expect(interiorOf('rv').hasCockpit).toBe(true);
    expect(interiorOf('xwing').hasCockpit).toBe(true);
    expect(interiorOf('cruiser').hasCockpit).toBe(true);
  });

  it('marks only the Star Destroyer as able to launch subsidiary craft', () => {
    expect(canLaunchFrom('destroyer')).toBe(true);
    expect(canLaunchFrom('falcon')).toBe(false);
    expect(canLaunchFrom('xwing')).toBe(false);
    expect(canLaunchFrom('cruiser')).toBe(false);
    expect(canLaunchFrom('rv')).toBe(false);
    expect(canLaunchFrom('unknown')).toBe(false);
  });

  it('lists tactical hologram, hangar bay and bridge stations on the Star Destroyer', () => {
    const ids = stationsOf('destroyer').map((s) => s.id);
    expect(ids).toEqual(['flight', 'deck', 'holo', 'hangar', 'bridge']);
  });

  it('boards the Star Destroyer at her bridge, the command deck still a station', () => {
    expect(entryOf('destroyer')).toMatchObject({ id: 'bridge', mode: 'lift', liftStart: 'bridge' });
    expect(stationsOf('destroyer').find((s) => s.id === 'deck')).toMatchObject({ mode: 'decks', room: 'lift' });
    expect(promptFor({ kind: 'destroyer', seat: 'chase' })).toBe('Board the Star Destroyer bridge');
    for (const kind of ['falcon', 'xwing', 'cruiser', 'rv', 'tie', undefined]) expect(entryOf(kind), String(kind)).toBeNull();
  });

  it('knows nothing of a ship it has no entry for', () => {
    expect(insideOf('tie')).toBeNull();
    expect(interiorOf('tie')).toBeNull();
    expect(stationsOf('tie')).toEqual([]);
    expect(insideOf(undefined)).toBeNull();
    expect(insideOf('toString')).toBeNull();
  });
});

describe('vPress and promptFor', () => {
  it('goes inside from behind the ship', () => {
    expect(vPress({ kind: 'falcon', seat: 'chase' })).toBe('walk');
    expect(vPress({ kind: 'rv', seat: 'chase' })).toBe('walk');
    expect(vPress({ kind: 'destroyer', seat: 'chase' })).toBe('decks');
    expect(vPress({ kind: 'xwing', seat: 'chase' })).toBe('cockpit');
    expect(vPress({ kind: 'cruiser', seat: 'chase' })).toBe('cockpit');
  });

  it('comes back out from the cockpit or on foot', () => {
    expect(vPress({ kind: 'falcon', seat: 'cockpit' })).toBe('chase');
    expect(vPress({ kind: 'rv', seat: 'cockpit' })).toBe('chase');
    expect(vPress({ kind: 'xwing', seat: 'cockpit' })).toBe('chase');
    expect(vPress({ kind: 'falcon', seat: 'cockpit', aboard: true })).toBe('out');
    expect(vPress({ kind: 'destroyer', aboard: true })).toBe('out');
  });

  it('does nothing in a ship with no inside', () => {
    expect(vPress({ kind: 'tie', seat: 'chase' })).toBeNull();
    expect(vPress({ kind: 'tie', seat: 'cockpit' })).toBeNull();
    expect(promptFor({ kind: 'tie', seat: 'chase' })).toBeNull();
  });

  it('gives clear human-readable prompts for each ship and state', () => {
    expect(promptFor({ kind: 'falcon', seat: 'chase' })).toBe('Step inside the Falcon');
    expect(promptFor({ kind: 'destroyer', seat: 'chase' })).toBe('Board the Star Destroyer bridge');
    expect(promptFor({ kind: 'xwing', seat: 'chase' })).toBe('Cockpit view');
    expect(promptFor({ kind: 'rv', seat: 'chase' })).toBe('Step inside the RV');
    expect(promptFor({ kind: 'falcon', aboard: true })).toBe('Back to flight');
    expect(promptFor({ kind: 'xwing', seat: 'cockpit' })).toBe('Back to flight');
  });

  it('has a word for every V answer', () => {
    for (const a of ['out', 'chase', 'walk', 'decks', 'cockpit']) expect(V_WORDS[a]).toBeTruthy();
    expect(Object.keys(INSIDE).sort()).toEqual(Object.keys(SHIP_SIZE).sort());
  });
});
