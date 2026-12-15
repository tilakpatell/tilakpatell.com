import { describe, expect, it } from 'vitest';
import { DEEP, WONDERS, reachOf } from './deep';
import { TAGGED, WORLDS_OF, wonderTags } from './wonderTags';
import { sunName } from './finding';
import { systemOf } from './systems';
import { UNIVERSES } from './universes';

const out = [];
const ids = (rows) => rows.map((r) => r.id);
const far = (n = 1) => [DEEP.system * 3 * n, 0, DEEP.system * 3 * n];

describe('the wonders named by a tag, as the places are', () => {
  it('can name an aimed Solar System body without naming every planet', () => {
    expect(ids(wonderTags(out, { cam: [0, 0, 0], focus: ['sun', 'mars'] }))).toEqual(['sun', 'mars']);
  });

  it('is every wonder but the portals, which keep their names in the sky', () => {
    expect(ids(TAGGED.filter((t) => !t.solar))).toEqual(WONDERS.filter((w) => w.kind !== 'portal').map((w) => w.id));
    expect(ids(TAGGED)).toContain('wanderer');
    for (const t of TAGGED.filter((t) => !t.solar)) {
      const w = WONDERS.find((x) => x.id === t.id);
      expect(t).toMatchObject({ name: sunName(w.name, WORLDS_OF[w.id]), reach: reachOf(w), sector: w.sector ?? 'main' });
    }
  });

  it('names a sun with the worlds that go round it, since a far world is a point or nothing: its sun is where it is looked for', () => {
    const name = (id) => TAGGED.find((t) => t.id === id).name;
    expect(name('vesper')).toBe('Vesper · Middle-earth');
    expect(name('wanderer')).toBe('The Wanderer');
    // every fandom's world with a sun of its own is on that sun's tag, once, and no station is
    const listed = Object.values(WORLDS_OF).flat();
    for (const u of UNIVERSES.filter((x) => x.kind !== 'core')) {
      const star = systemOf(u.id)?.star;
      expect(listed.filter((n) => n === (u.world ?? u.label)).length, u.id).toBe(star && star !== 'sun' ? 1 : 0);
      if (star && star !== 'sun') expect(name(star)).toContain(u.world ?? u.label);
    }
    for (const u of UNIVERSES.filter((x) => x.kind === 'core')) expect(listed).not.toContain(u.world ?? u.label);
  });

  it('names what was picked, aimed at or gone to, wherever the ship is', () => {
    // (in the wonders' own order: the tags' chooser takes the focus in its order, pick.js's tagsFor)
    expect(ids(wonderTags(out, { cam: [0, 0, 0], focus: [null, 'graveyard', 'wanderer'], named: () => false }))).toEqual(['wanderer', 'graveyard']);
  });

  it('names one the scene names only out of the home system and well clear of it', () => {
    const named = (id) => id === 'wanderer';
    expect(wonderTags(out, { cam: [0, 0, 0], named })).toEqual([]);
    expect(ids(wonderTags(out, { cam: far(), named }))).toEqual(['wanderer']);
    // (inside one and a half of its reach: a place you're at, not a name on the sky)
    const w = WONDERS.find((x) => x.id === 'wanderer');
    const by = [w.at[0] + reachOf(w) * 1.2, w.at[1], w.at[2]];
    expect(Math.hypot(by[0], by[2])).toBeGreaterThan(DEEP.system);
    expect(wonderTags(out, { cam: by, named })).toEqual([]);
    expect(ids(wonderTags(out, { cam: by, named, focus: ['wanderer'] }))).toEqual(['wanderer']);
  });

  it('names only the ship’s sector’s, at where each is now', () => {
    const all = () => true;
    expect(ids(wonderTags(out, { cam: far(), named: all, sector: 'rickmorty' }))).toEqual(['citadel', 'curvesun']);
    expect(ids(wonderTags(out, { cam: far(), named: all }))).not.toContain('citadel');
    const list = [{ id: 'a', name: 'A', at: [0, 0, 0], reach: 1, sector: 'main', w: { at: [5e5, 0, 0] } }];
    expect(wonderTags(out, { cam: far(), named: all }, list)[0].at).toEqual([5e5, 0, 0]);
  });

  it('is written over from call to call, and names nothing with no camera', () => {
    const named = () => true;
    const first = wonderTags(out, { cam: far(), named });
    expect(first).toBe(out);
    expect(first.length).toBeGreaterThan(3);
    expect(wonderTags(out, { cam: null, named })).toEqual([]);
  });
});
