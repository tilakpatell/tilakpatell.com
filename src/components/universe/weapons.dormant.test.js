import { describe, expect, it } from 'vitest';
import { WEAPONS } from '../../lib/arms/ship';
import { DORMANT, PARTS, PARTS_SLOTS, PLANT, STOCK_LOADOUT, capacityOf, dormantLines, liveFx, partById, powerOf, uniquesOf } from './outfit';
import { LINES, LINE_SLOT, LINE_STOCK, armsView, arsenalOf, createArmory } from './weapons';

// What the weapon line says, with a unique part dormant (lane 2, slice 9): the name on the HUD is the weapon the
// armoury fires, and a dormant unique is named beside it with why, in the Shipyard's words
const UNIQUES = PARTS.filter((p) => WEAPONS[p.weapon]?.unique);
const SHIPS = Object.keys(PLANT);
const skill = (...arms) => ({ arms });
const ALL = skill(...UNIQUES.map((u) => u.weapon));

// every ship with each unique fitted beside every other part, the skills none or all; and, for each ship and
// unique, a loadout its reactor fits but for the unique (searched, a part a slot at a time, greedily heaviest)
function cases() {
  const out = [];
  for (const kind of SHIPS) {
    for (const u of UNIQUES) {
      for (const slot of PARTS_SLOTS) {
        if (slot === u.slot) continue;
        for (const other of PARTS.filter((p) => p.slot === slot && !WEAPONS[p.weapon]?.unique)) {
          const loadout = { ...STOCK_LOADOUT, [slot]: other.id, [u.slot]: u.id };
          out.push({ kind, loadout, fx: {} }, { kind, loadout, fx: ALL });
        }
      }
      let tight = { ...STOCK_LOADOUT, [u.slot]: u.id };
      for (const slot of PARTS_SLOTS) {
        if (slot === u.slot) continue;
        for (const p of PARTS.filter((x) => x.slot === slot && !WEAPONS[x.weapon]?.unique).sort((a, b) => b.power - a.power)) {
          const next = { ...tight, [slot]: p.id };
          if (powerOf(next, kind) <= capacityOf(kind)) {
            tight = next;
            break;
          }
        }
      }
      out.push({ kind, loadout: tight, fx: ALL });
    }
  }
  return out;
}

describe('the weapon line, with a unique part dormant', () => {
  it('names what fires, and a dormant unique beside it with why: every ship, every unique, live or dormant by skill or by power', () => {
    const seen = { live: 0, skill: 0, power: 0 };
    for (const { kind, loadout, fx } of cases()) {
      const arms = createArmory(kind, loadout, liveFx(kind, loadout, fx));
      const asleep = dormantLines(kind, loadout, fx);
      const uniques = uniquesOf(kind, loadout, fx);
      LINES.forEach((line, i) => {
        arms.select(i);
        const v = armsView(arms, undefined, asleep);
        const part = partById(LINE_SLOT[line], loadout[LINE_SLOT[line]]);
        const fired = arms.id;
        const at = `${kind}, ${line}, ${JSON.stringify(loadout)}, ${fx.arms ? 'skills' : 'no skills'}`;
        // (the name shown is the fired weapon's: the crew's own for stock, else the part's, whose weapon it is)
        if (fired === LINE_STOCK[line]) expect(v.name, at).toBe(arsenalOf(kind).names[i]);
        else expect([v.name, part.weapon], at).toEqual([part.name, fired]);
        const u = uniques.find((x) => WEAPONS[x.weapon].line === line);
        if (u && !u.live) {
          expect(fired, at).toBe(LINE_STOCK[line]);
          expect([v.sleep, v.why], at).toEqual([part.name, DORMANT[u.why]]);
          seen[u.why]++;
        } else {
          expect([v.sleep, v.why], at).toEqual(['', '']);
          if (u) seen.live++;
        }
      });
    }
    // (each of the three met: live, dormant for its skill, dormant for the reactor)
    expect(seen.live).toBeGreaterThan(0);
    expect(seen.skill).toBeGreaterThan(0);
    expect(seen.power).toBeGreaterThan(0);
  });

  it('says why in the Shipyard’s words, from one place', () => {
    expect(DORMANT).toEqual({ skill: 'Needs its skill', power: 'Needs power' });
  });
});
