import { describe, expect, it } from 'vitest';
import { HERE, HOLDERS, createHere, holderOf } from './holder';
import { SIDES, crewAt, lawAt, sideAt, sideFor } from '../sides';
import { LINK } from '../regions';
import { UNIVERSE, fullSector } from '../../expanse/shared/gen';

const sys = (id, at, faction, reach = 1000) => ({ id, what: 'system', at, reach, faction });

describe('whose space it is', () => {
  it('knows the authored sides’ factions, the independents and a faction of its own', () => {
    expect(holderOf({ id: 'empire', name: 'The Galactic Empire' })).toMatchObject({ side: 'starwars', lawful: true, own: false });
    expect(holderOf({ id: 'federation', name: 'The Galactic Federation' })).toMatchObject({ side: 'rickmorty', lawful: true });
    expect(holderOf({ id: 'dea', name: 'The DEA' })).toMatchObject({ side: 'breakingbad', lawful: true });
    expect(holderOf({ id: 'independent', name: 'Independent' })).toMatchObject({ side: null, lawful: false });
    expect(holderOf({ id: 'E:3,-2:f1', name: 'Vega Compact' })).toMatchObject({ side: null, lawful: true, own: true, name: 'Vega Compact' });
    expect(holderOf(null)).toBeNull();
  });
  it('gives a held system its side’s hunters and traffic; the Rick and Morty pocket keeps its own; elsewhere the crew’s', () => {
    const empire = holderOf({ id: 'empire' });
    expect(sideAt('rv', 'main', empire)).toBe(SIDES.starwars);
    expect(sideAt('rv', 'rickmorty', empire)).toBe(SIDES.rickmorty);
    expect(sideAt('rv', 'main', holderOf({ id: 'independent' }))).toBe(sideFor('rv'));
    expect(sideAt('rv', 'main')).toBe(sideFor('rv'));
    expect(crewAt('rv', 'main', empire)).toBe(SIDES.starwars.crews[0]);
    expect(crewAt('xwing', 'main', empire)).toBe('xwing');
  });
  it('puts a lawful holder’s law on you, none in an independent system, and the crew’s own with no holder', () => {
    expect(lawAt('rv', holderOf({ id: 'federation' }))).toBe(SIDES.rickmorty);
    expect(lawAt('rv', holderOf({ id: 'independent' }))).toBeNull();
    expect(lawAt('rv', holderOf({ id: 'E:3,-2:f1' }))).toBe(sideFor('rv'));
    expect(lawAt('cruiser', null)).toBe(sideFor('cruiser'));
  });
  it('takes the system you fly into, keeps it till you are well out, and keeps its law between systems', () => {
    const a = sys('E:1,0:0', [0, 0, 0], { id: 'empire' });
    const b = sys('E:1,0:1', [20000, 0, 0], { id: 'federation' });
    const here = createHere();
    expect(here.update([a, b], [a.reach + HERE.in - 1, 0, 0]).system.id).toBe(a.id);
    expect(here.update([a, b], [a.reach + HERE.out - 1, 0, 0]).system.id).toBe(a.id);
    const out = here.update([a, b], [a.reach + HERE.out + 1, 0, 0]);
    expect(out.system).toBeNull();
    expect(out.holder.side).toBe('starwars');
    expect(here.update([a, b], [20000 - b.reach - HERE.in + 1, 0, 0]).holder.side).toBe('rickmorty');
  });
  it('never flickers on the line between in and out', () => {
    const b = sys('E:1,0:1', [20000, 0, 0], { id: 'federation' });
    const here = createHere();
    here.update([b], [20000 - b.reach - HERE.in + 1, 0, 0]);
    const held = here.holder;
    for (let i = 0; i < 200; i++) expect(here.update([b], [20000 - b.reach - HERE.in - (i % 2 ? 300 : -300), 0, 0]).holder).toBe(held);
  });
  it('is nobody’s among the hand-made regions, and forgets the last system there', () => {
    const here = createHere();
    const a = sys('E:0,0:5', [30000, 0, 0], { id: 'empire' });
    here.update([a], [30000, 0, 0]);
    expect(here.update([a], [30000, 0, 0], { core: true })).toEqual({ system: null, holder: null });
    expect(here.update([], [90000, 0, 0]).holder).toBeNull();
  });
});

describe('whose space it is, between neighbours', () => {
  it('has the numbers it says: in at the regions’ link, out at twice it', () => {
    expect(HERE).toEqual({ in: LINK, out: 2 * LINK });
    expect(HOLDERS).toEqual({ empire: 'starwars', federation: 'rickmorty', dea: 'breakingbad' });
    for (const side of Object.values(HOLDERS)) expect(SIDES[side], side).toBeTruthy();
  });
  it('reads every faction the generator gives, near home and far out', () => {
    for (const [x, y, z] of [[1, 0, 0], [40, 12, -7]]) {
      const s = fullSector(UNIVERSE, x, y, z);
      expect(s.systems.length, s.id).toBeGreaterThan(0);
      for (const { id, faction } of s.systems) {
        const h = holderOf(faction);
        expect(h, id).not.toBeNull();
        expect(h.name, id).toBe(faction.name);
        if (Object.hasOwn(HOLDERS, faction.id)) expect(h, id).toMatchObject({ side: HOLDERS[faction.id], lawful: true, own: false });
        else if (faction.id === 'independent') expect(h, id).toMatchObject({ side: null, lawful: false, own: false });
        else expect(h, id).toMatchObject({ side: null, lawful: true, own: true });
      }
    }
  });
  it('hands over to a system you fly right into, though the last has not let go', () => {
    // (on main, 166 of E:1,0's 276 systems lie within the last one's out of their nearest's in)
    const a = sys('A', [0, 0, 0], { id: 'empire' }, 1000);
    const b = sys('B', [7000, 0, 0], { id: 'federation' }, 1000);
    const here = createHere();
    here.update([a, b], [0, 0, 0]);
    expect(here.update([a, b], [4000, 0, 0]).system.id).toBe('A'); // in B's in, still in A's out
    expect(here.update([a, b], [6100, 0, 0]).system.id).toBe('B'); // inside B itself
    for (let i = 0; i < 100; i++) expect(here.update([a, b], [i % 2 ? 4000 : 5900, 0, 0]).system.id).toBe('B');
  });
  it('keeps one holder over two systems of one faction, so nothing reads it as a change', () => {
    const a = sys('A', [0, 0, 0], { id: 'empire', name: 'The Galactic Empire' });
    const b = sys('B', [20000, 0, 0], { id: 'empire', name: 'The Galactic Empire' });
    const c = sys('C', [40000, 0, 0], { id: 'dea', name: 'The DEA' });
    const here = createHere();
    const first = here.update([a, b, c], [0, 0, 0]).holder;
    expect(here.update([a, b, c], [10000, 0, 0]).holder).toBe(first);
    const second = here.update([a, b, c], [20000, 0, 0]);
    expect(second.system.id).toBe('B');
    expect(second.holder).toBe(first);
    expect(here.update([a, b, c], [40000, 0, 0]).holder).not.toBe(first);
  });
  it('reads only the systems among the zones it is given, in 3D', () => {
    const a = sys('A', [0, 5000, 0], { id: 'dea' });
    const station = { id: 'A:s0', what: 'station', at: [0, 0, 0], reach: 90, faction: { id: 'empire' } };
    const here = createHere();
    expect(here.update([station, a], [0, 0, 0]).system).toBeNull();
    expect(here.update([station, a], [0, 5000 - a.reach - HERE.in + 1, 0]).holder.side).toBe('breakingbad');
  });
  it('takes the fresh row of the system it holds, and keeps it when its sector is not at hand', () => {
    const a = sys('A', [0, 0, 0], { id: 'empire' });
    const again = { ...a };
    const here = createHere();
    here.update([a], [0, 0, 0]);
    expect(here.update([again], [100, 0, 0]).system).toBe(again);
    expect(here.update([], [200, 0, 0]).system).toBe(again);
    expect(here.system).toBe(again);
  });
  it('forgets everything on reset', () => {
    const here = createHere();
    here.update([sys('A', [0, 0, 0], { id: 'empire' })], [0, 0, 0]);
    expect(here.holder.side).toBe('starwars');
    here.reset();
    expect(here.system).toBeNull();
    expect(here.holder).toBeNull();
    expect(here.update([], [0, 0, 0])).toEqual({ system: null, holder: null });
  });
});
