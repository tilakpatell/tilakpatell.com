import { describe, expect, it } from 'vitest';
import { STOCK_LOADOUT } from '../universe/shared/hangar';
import { LINE_SLOT, handGuns, shipLines, stepsTo, uniqueArms } from './armsTabRules';

describe('the Hangar’s arms', () => {
  it('reads the ship’s three lines as fitted', () => {
    const lines = shipLines('xwing', STOCK_LOADOUT);
    expect(lines.map((l) => l.name)).toEqual(['Laser cannons', 'Ion scatter', 'Proton torpedoes']);
    expect(lines.map((l) => l.line)).toEqual(['primary', 'secondary', 'ordnance']);
    expect(lines[2].rack).toEqual({ ammo: 4, reload: 6.5 });
    expect(lines[0].rack).toBe(null);
    expect(lines[0].rate).toBeCloseTo(1 / 0.12);
    expect(lines[1].shots).toBe(5);
  });
  it('sends each line to its shipyard slot', () => {
    expect(LINE_SLOT).toEqual({ primary: 'guns', secondary: 'secondary', ordnance: 'ordnance' });
  });
  it('lists a gunman’s guns, his own first, none twice', () => {
    const guns = handGuns('han');
    expect(guns[0].id).toBe('blaster');
    expect(new Set(guns.map((g) => g.id)).size).toBe(guns.length);
    expect(guns.every((g) => g.name && g.rate > 0 && g.range > 0)).toBe(true);
  });
  it('lists nothing for a Jedi or Artoo', () => {
    expect(handGuns('luke')).toEqual([]);
    expect(handGuns('artoo')).toEqual([]);
  });
});

describe('the Hangar’s unique weapons', () => {
  it('lists the skill tree’s eight, four for the ship and four for the hand, each from a universe', () => {
    const list = uniqueArms([]);
    expect(list.map((u) => u.id)).toEqual(['seismic', 'darkmatter', 'crystal', 'energon', 'amban', 'particle', 'm60', 'gauntlet']);
    expect(list.filter((u) => u.where === 'ship').map((u) => u.slot)).toEqual(['ordnance', 'secondary', 'ordnance', 'secondary']);
    expect(new Set(list.map((u) => u.from)).size).toBe(4);
    expect(list.every((u) => !u.open)).toBe(true);
    expect(list[0].opens).toBe('Skills · Guns · Seismic charge');
    expect(list[4].opens).toBe('Skills · Ground · Amban phase-pulse rifle');
    expect(list[4].does).toMatch(/^In the hand: one heavy shot/);
  });
  it('opens the ones the tree has taken', () => {
    expect(uniqueArms(['energon', 'm60']).filter((u) => u.open).map((u) => u.id)).toEqual(['energon', 'm60']);
  });
  it('offers a gunman the unique guns once they’re opened, and reads a fitted one on the ship’s lines only then', () => {
    expect(handGuns('han').some((g) => g.unique)).toBe(false);
    const guns = handGuns('han', ['particle']);
    expect(guns.filter((g) => g.unique).map((g) => g.id)).toEqual(['particle']);
    expect(handGuns('luke', ['particle'])).toEqual([]);
    const fitted = { ...STOCK_LOADOUT, ordnance: 'seismic' };
    expect(shipLines('xwing', fitted)[2].weapon).toBe('heavy');
    const open = shipLines('xwing', fitted, { arms: ['seismic'] })[2];
    expect(open).toMatchObject({ weapon: 'seismic', name: 'Seismic charges', rack: { ammo: 2, reload: 10 } });
  });
});

describe('the Hangar’s arms, as meters', () => {
  const inRange = (meters) => Object.values(meters).every((v) => v > 0 && v <= 1);
  it('measures the ship’s three on one scale, every ship gun’s: the blaster quickest, the ordnance heaviest a shot', () => {
    const [p, s, o] = shipLines('xwing', STOCK_LOADOUT);
    expect(p.meters.rate).toBe(1);
    expect(o.meters.rate).toBeLessThan(s.meters.rate);
    expect(o.meters.volley).toBeGreaterThan(p.meters.volley);
    expect(s.volley).toBe(30);
    expect(s.dps).toBeCloseTo(30 / (0.12 * 2.4));
    expect([p, s, o].every((l) => inRange(l.meters))).toBe(true);
  });
  it('reads a gun the same at any ship’s pace, the scale moving with it', () => {
    expect(shipLines('falcon', STOCK_LOADOUT)[1].meters).toEqual(shipLines('xwing', STOCK_LOADOUT)[1].meters);
  });
  it('never runs a meter past full, however many shots the skills add', () => {
    const scatter = shipLines('xwing', STOCK_LOADOUT, { shots: 9 })[1];
    expect(scatter.shots).toBe(14);
    expect(scatter.meters.volley).toBe(1);
    expect(inRange(scatter.meters)).toBe(true);
  });
  it('measures a gun in the hand against every one: a pull’s damage, its rate, its reach', () => {
    const guns = handGuns('han', ['amban']);
    const shotgun = guns.find((g) => g.id === 'shotgun');
    expect(shotgun.hit).toBe(7);
    expect(shotgun.meters.damage).toBe(1);
    expect(guns.find((g) => g.id === 'amban').meters.range).toBe(1);
    expect(guns.every((g) => inRange(g.meters))).toBe(true);
  });
});

describe('the Hangar’s unique weapons, each where it fits', () => {
  it('says which line a ship’s fits, or the hand, and its words without the line’s name', () => {
    const list = uniqueArms([]);
    expect(list[0]).toMatchObject({ fits: 'Ordnance', line: 'Dropped behind you, a ring of silence, then the bang.' });
    expect(list[1]).toMatchObject({ fits: 'Secondary', line: 'One slow bolt through every ship in its line.' });
    expect(list[4]).toMatchObject({ fits: 'In the hand', line: 'One heavy shot, a long reach, and a flash.' });
  });
});

describe('what opening a unique weapon takes', () => {
  const none = () => false;
  it('names its universe’s achievement, its branch’s tier above and its own skill, none done yet', () => {
    expect(stepsTo('u-seismic', [], none)).toEqual([
      { says: 'An achievement from Star Wars', done: false },
      { says: 'A Guns skill from tier 3', done: false },
      { says: 'Take Seismic charge, 2 points', done: false },
    ]);
  });
  it('ticks each step as it’s done, in any order', () => {
    const sw = (key) => key === 'starwars';
    expect(stepsTo('u-seismic', [], sw).map((s) => s.done)).toEqual([true, false, false]);
    expect(stepsTo('u-seismic', ['longlock'], none).map((s) => s.done)).toEqual([false, true, false]);
    expect(stepsTo('u-amban', ['longlock'], sw).map((s) => s.done)).toEqual([true, false, false]);
    expect(stepsTo('u-amban', ['hardhit'], sw).map((s) => s.done)).toEqual([true, true, false]);
  });
  it('calls every step done once the skill is taken', () => {
    expect(stepsTo('u-particle', ['u-particle'], none).every((s) => s.done)).toBe(true);
  });
  it('knows nothing of a skill that isn’t one', () => {
    expect(stepsTo('nothing', [], none)).toEqual([]);
  });
});
