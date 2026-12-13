import { describe, expect, it } from 'vitest';
import { createLedger } from '../../../lib/npc/ledger';
import { FLIGHT_RULES, flightCastOf, flightLines, flightMatters, againSaid, noticeOf, peopleOfPlanet, universeOfHash } from './flightCast';

const disk = () => {
  let v = null;
  return { getItem: () => v, setItem: (k, x) => { v = x; } };
};
const spec = { id: 'hoth', seed: 1234 };
const actor = (role, extra = {}) => ({ id: `g:3,4:${role}:0`, role, kind: role, row: { name: role === 'patrol' ? 'Warden patrol' : role, body: role === 'predator' ? 'beast' : 'person' }, ...extra });

describe('who in the planet flight is somebody', () => {
  it('a predator, a patrol and a hostile are; a herd, a flock, a settler and a ship are not', () => {
    for (const role of ['predator', 'patrol', 'hostile']) expect(flightMatters(actor(role)), role).toBe(true);
    for (const role of ['herd', 'flock', 'settler', 'wander']) expect(flightMatters(actor(role)), role).toBe(false);
    expect(flightMatters({ ...actor('patrol'), air: true })).toBe(false);
  });

  it('the people who live on a planet are its seed’s, the same on every visit', () => {
    const p = peopleOfPlanet(spec);
    expect(['warden', 'rime', 'lumen', 'ashkin', 'chorus']).toContain(p);
    expect(peopleOfPlanet(spec)).toBe(p);
    const seen = new Set(Array.from({ length: 40 }, (_, i) => peopleOfPlanet({ id: `p${i}`, seed: i * 7919 })));
    expect(seen.size).toBeGreaterThan(2);
    // (a pocket's word deals the peoples again)
    const pocket = Array.from({ length: 40 }, (_, i) => peopleOfPlanet({ id: `p${i}`, seed: i * 7919 }, 'bright sea'));
    const home = Array.from({ length: 40 }, (_, i) => peopleOfPlanet({ id: `p${i}`, seed: i * 7919 }));
    expect(pocket.filter((p, i) => p !== home[i]).length).toBeGreaterThan(10);
  });

  it('a pocket universe is the word after ?seed= in the hash; the home one otherwise', () => {
    expect(universeOfHash('#/fly/hoth?seed=Bright%20Sea&at=1,2,3')).toBe('bright sea');
    expect(universeOfHash('#/fly/hoth?at=1,2,3')).toBe('tilakverse');
    expect(universeOfHash('')).toBe('tilakverse');
  });
});

describe('the same one next visit, home and pocket', () => {
  it('an actor is the same person for the same planet and universe, and someone else in a pocket', () => {
    const l = createLedger({ storage: disk(), universe: 'tilakverse' });
    const a = flightCastOf(actor('patrol'), spec, { ledger: l, universe: 'tilakverse' });
    const b = flightCastOf(actor('patrol'), spec, { ledger: l, universe: 'tilakverse' });
    const c = flightCastOf(actor('patrol'), spec, { ledger: l, universe: 'bright sea' });
    expect(a.id).toBe(b.id);
    expect(c.id).not.toBe(a.id);
    expect(a.persona.people).toBe(peopleOfPlanet(spec));
    expect(c.persona.people).toBe(peopleOfPlanet(spec, 'bright sea'));
  });

  it('a predator is one of the hunters, whatever the planet’s people', () => {
    const l = createLedger({ storage: disk(), universe: 'tilakverse' });
    expect(flightCastOf(actor('predator'), spec, { ledger: l }).persona.people).toBe('rime');
  });

  it('what each meeting writes: a hit is a fight, a greeting is a word, a challenge sends it off, a close pass is a meeting', () => {
    expect(noticeOf('hit')).toBe('hitYou');
    expect(noticeOf('greet')).toBe('spoke');
    expect(noticeOf('talk')).toBe('spoke');
    expect(noticeOf('challenge')).toBe('fled');
    expect(noticeOf('near')).toBe('met');
    expect(noticeOf('leave')).toBe('youFled');
    expect(noticeOf('nonsense')).toBe(null);
  });
});

describe('a line that refers to last time', () => {
  const lines = flightLines();
  const rec = (type, extra = {}) => ({ id: 'x', people: 'warden', status: 'alive', tally: { met: 1, shot: 0, grudge: 0, downed: 0, downedYou: 0, fled: 0 }, events: [{ type, t: 1, weight: 1, data: null }], marks: [], ...extra });
  const cast = (role, record) => ({ id: 'x', role, persona: { name: 'Korek', people: 'warden' }, record });

  it('nothing for a stranger', () => {
    expect(againSaid(lines, cast('patrol', null))).toBe(null);
  });

  it('a person speaks, a beast is told of, a hostile calls it in, each by how last time went', () => {
    const p = againSaid(lines, cast('patrol', rec('fled')), { rand: () => 0 });
    const q = againSaid(lines, cast('patrol', rec('spoke')), { rand: () => 0 });
    expect(p[0]).toMatch(/^Korek( the [A-Z]|$)/);
    expect(p[1]).not.toBe(q[1]);
    const beast = againSaid(lines, cast('predator', rec('met')), { rand: () => 0 });
    expect(beast[0]).toBe(null);
    expect(beast[1]).toMatch(/^Korek/);
    const h = againSaid(lines, cast('hostile', rec('youFled')), { rand: () => 0 });
    expect(h[1]).not.toBe(p[1]);
  });

  it('every rule in the site’s own words, no straight quotes', () => {
    for (const r of FLIGHT_RULES) for (const [, text] of r.say) expect(text).not.toMatch(/['"]/);
  });
});
