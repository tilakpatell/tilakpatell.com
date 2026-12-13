import { describe, expect, it } from 'vitest';
import { CRASH_PAGES, PLAY_AS, PAGES, arrivalOf } from './playAs';
import { UNIVERSES, byId } from './universes';
import { crewById } from './crews';

describe('who you play as a place’s page opens', () => {
  it('names only places on the map', () => {
    for (const id of [...Object.keys(PLAY_AS), ...PAGES]) expect(byId(id), id).toBeTruthy();
  });

  it('flies a station into its page, with no one to become', () => {
    for (const u of UNIVERSES.filter((x) => x.kind === 'core')) {
      const a = arrivalOf(u, { crew: crewById('falcon') });
      expect(a.how, u.id).toBe('page');
      expect(a.as, u.id).toBeNull();
    }
  });

  it('comes down into Scranton as Jim, changed from the ship’s crew', () => {
    const a = arrivalOf(byId('office'), { crew: crewById('falcon') });
    expect(a).toEqual({ how: 'world', was: 'Han and Chewie', as: 'Jim Halpert', world: byId('office').world ?? byId('office').label });
  });

  it('gives a world with no one to play its way down and no card', () => {
    const a = arrivalOf(byId('music'), { crew: crewById('falcon') });
    expect(a.how).toBe('world');
    expect(a.as).toBeNull();
  });

  it('flies into a world whose page is drawn flat (Invincible’s comic)', () => {
    expect(arrivalOf(byId('invincible')).how).toBe('page');
  });

  it('comes down gently into the Marvel world as a world, and crashes onto its flat page', () => {
    const marvel = byId('marvel');
    expect(marvel.crashTo).toBe('/avengers');
    expect(marvel.to).toBe('/avengers/compound');
    expect(arrivalOf(marvel, { crew: crewById('falcon') }).how).toBe('world');
    expect(arrivalOf(marvel, { crew: crewById('falcon'), crash: true }).how).toBe('page');
    // (a crash changes nothing for a world with no page of its own to crash on)
    expect(arrivalOf(byId('office'), { crash: true }).how).toBe('world');
    for (const id of CRASH_PAGES) expect(byId(id)?.crashTo, id).toMatch(/^\//);
  });

  it('has no crew to change from when none is aboard', () => {
    expect(arrivalOf(byId('office')).was).toBeNull();
  });

  it('is nothing for nowhere', () => {
    expect(arrivalOf(null)).toBeNull();
  });
});
