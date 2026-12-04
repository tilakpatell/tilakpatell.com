import { describe, expect, it } from 'vitest';
import { SYSTEMS } from '../systems';
import { allWilds } from '../wilds';
import { SECTORS, sectorName, sectorOf, systemsIn } from './sectors';
import { WILD_LABELS, sectorSystems, sectorTitle, sectorWilds, tableLabels } from './sectorSystems';

const wilds = allWilds();
// (the sector with the most uncharted systems: the cap's test)
const crowded = SECTORS.map((s) => s.id).sort((a, b) => sectorWilds(b).length - sectorWilds(a).length)[0];

describe('the holotable’s sectors, with the uncharted systems in them', () => {
  it('leave no sector without a system to open it for', () => {
    expect(SECTORS.filter((s) => sectorSystems(s.id).length === 0).map((s) => s.id)).toEqual([]);
    // (where only the films’ worlds were, a few sectors opened)
    expect(SECTORS.filter((s) => systemsIn(s.id).length === 0).length).toBeGreaterThan(0);
  });

  it('list the canon worlds first, as sectors.js has them, then the uncharted, the official map’s first and then by name', () => {
    for (const sec of SECTORS) {
      const list = sectorSystems(sec.id);
      const canon = systemsIn(sec.id);
      expect(list.slice(0, canon.length)).toEqual(canon);
      const rest = list.slice(canon.length);
      expect(rest.every((s) => s.wild)).toBe(true);
      expect(rest).toEqual(sectorWilds(sec.id));
      for (let i = 1; i < rest.length; i++) {
        const [a, b] = [rest[i - 1], rest[i]];
        if (Boolean(a.listed) === Boolean(b.listed)) expect(a.name <= b.name, `${a.name} before ${b.name}`).toBe(true);
        else expect(Boolean(a.listed)).toBe(true);
      }
    }
  });

  it('put every uncharted system in the sector it’s drawn in, once', () => {
    const listed = SECTORS.flatMap((s) => sectorWilds(s.id));
    expect(listed.length).toBe(wilds.filter((s) => sectorOf(s.pos)).length);
    expect(new Set(listed.map((s) => s.id)).size).toBe(listed.length);
    for (const s of wilds.slice(0, 200)) if (sectorOf(s.pos)) expect(sectorWilds(sectorOf(s.pos))).toContain(s);
  });

  it('name a sector by its canon worlds, else by the official map’s, else by its ring and square', () => {
    const named = SECTORS.find((s) => systemsIn(s.id).some((x) => x.sector));
    expect(sectorTitle(named.id)).toBe(sectorName(named.id));
    for (const sec of SECTORS) {
      const title = sectorTitle(sec.id);
      expect(typeof title).toBe('string');
      expect(title.length).toBeGreaterThan(0);
      if (!sectorSystems(sec.id).some((s) => s.sector)) expect(title).toBe(sectorName(sec.id));
    }
  });

  it('label every canon world, the open sector’s first uncharted ones, and an uncharted pick wherever it is', () => {
    expect(tableLabels()).toEqual(SYSTEMS);
    const open = tableLabels({ sector: crowded });
    expect(open.slice(0, SYSTEMS.length)).toEqual(SYSTEMS);
    expect(open.slice(SYSTEMS.length)).toEqual(sectorWilds(crowded).slice(0, WILD_LABELS));
    const far = wilds.find((s) => sectorOf(s.pos) && sectorOf(s.pos) !== crowded);
    const withPick = tableLabels({ sector: crowded, pick: far.id, current: far.id, hover: 'tatooine' });
    expect(withPick.filter((s) => s.id === far.id)).toHaveLength(1);
    expect(withPick.length).toBe(open.length + 1);
  });
});
