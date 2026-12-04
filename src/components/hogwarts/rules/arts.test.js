import { describe, expect, it } from 'vitest';
import { BASE, BROKEN, NEUTRAL, artOf, backfires, cast, guard, lands, modsOf, reach, side, why } from './arts';
import { SHIELD } from './spells';

const bolt = (spell, dir = -1, owner = 'foe') => ({ spell, x: 0.5, dir, owner, back: false });

describe('may it be cast', () => {
  it('the wheel’s three always, a found spell only if you carry it', () => {
    for (const id of BASE) expect(why(side(), id, 0)).toBeNull();
    expect(why(side(), 'fulgur', 0)).toBe('unknown');
    expect(why(side(), 'fulgur', 0, { carry: ['fulgur'] })).toBeNull();
    expect(why(side(), 'lumos', 0, { carry: ['lumos'] })).toBe('unknown');
  });
  it('not while it cools, bound, hushed (bolts only), behind your own ward, or twice when it’s once a duel', () => {
    const carry = ['mutesco', 'finite', 'murus'];
    const s = cast(side(), 'stupefy', 0).side;
    expect(why(s, 'stupefy', 1)).toBe('cooling');
    const bound = { ...side(), bound: 3 };
    expect(why(bound, 'protego', 1)).toBe('bound');
    expect(why(bound, 'finite', 1, { carry })).toBeNull();
    const hushed = { ...side(), hushed: 3 };
    expect(why(hushed, 'expelliarmus', 1)).toBe('hushed');
    expect(why(hushed, 'protego', 1)).toBeNull();
    const warded = cast(side(), 'contraria', 0).side;
    expect(why(warded, 'stupefy', 1)).toBe('still');
    expect(why(warded, 'stupefy', 2.1)).toBeNull();
    const once = cast(side(), 'mutesco', 0).side;
    expect(why(once, 'mutesco', 100, { carry })).toBe('once');
  });
});

describe('casting', () => {
  it('Nocticula by day is a grey puff with its cooldown spent', () => {
    const day = cast(side(), 'nocticula', 0, { night: false });
    expect(day).toMatchObject({ bolt: false, fizzle: true });
    expect(day.side.ready.nocticula).toBeGreaterThan(0);
    expect(cast(side(), 'nocticula', 0, { night: true })).toMatchObject({ bolt: true, fizzle: false });
  });
  it('Vinculum leaves you open; Celeritas halves what comes after; Finite frees you', () => {
    expect(cast(side(), 'vinculum', 1).side.ready.protego).toBe(4);
    const quick = cast(side(), 'celeritas', 0).side;
    expect(cast(quick, 'stupefy', 1).side.ready.stupefy).toBeCloseTo(1 + 1.2);
    expect(cast({ ...side(), bound: 9, hushed: 9 }, 'finite', 1).side).toMatchObject({ bound: 0, hushed: 0 });
  });
  it('the prices are said: points for Spinacorda and Contraria', () => {
    expect(cast(side(), 'spinacorda', 0).price.points).toBe(10);
    expect(cast(side(), 'contraria', 0).price.points).toBe(20);
    expect(cast(side(), 'expelliarmus', 0).price).toEqual({});
  });
  it('Fulgur Atrum backfires about one cast in four, the same in every browser', () => {
    let n = 0;
    for (let i = 1; i <= 400; i++) if (backfires(77, 'you', i, 'fulgur')) n++;
    expect(n).toBeGreaterThan(60);
    expect(n).toBeLessThan(140);
    expect(backfires(77, 'you', 5, 'fulgur')).toBe(backfires(77, 'you', 5, 'fulgur'));
    for (let i = 1; i <= 50; i++) expect(backfires(77, 'you', i, 'stupefy')).toBe(false);
  });
});

describe('a bolt arriving', () => {
  const up = (t = 0) => ({ ...side(), shield: t });
  it('meets nothing: it hits', () => {
    expect(reach(side(), bolt('stupefy'), 1, 'you').how).toBe('hit');
  });
  it('the beat throws it back, the rest of the shield stops it', () => {
    expect(reach(up(), bolt('stupefy'), 0.1, 'you')).toMatchObject({ how: 'back', bolt: { dir: 1, owner: 'you', back: true } });
    expect(reach(up(), bolt('stupefy'), SHIELD.beat + 0.1, 'you').how).toBe('blocked');
  });
  it('Spinacorda breaks a shield, which is slow to come back', () => {
    const r = reach(up(), bolt('spinacorda'), 0.1, 'you');
    expect(r.how).toBe('broken');
    expect(r.side.shield).toBeNull();
    expect(r.side.ready.protego).toBeCloseTo(0.1 + BROKEN);
    expect(guard(r.side, 0.2)).toBeNull();
  });
  it('Murus stops anything, Spinacorda too, and throws nothing back', () => {
    const wall = cast(side(), 'murus', 0).side;
    expect(reach(wall, bolt('spinacorda'), 0.1, 'you').how).toBe('blocked');
    expect(reach(wall, bolt('stupefy'), 0.1, 'you').how).toBe('blocked');
  });
  it('Contraria sends every bolt back, beat or no beat', () => {
    const ward = cast(side(), 'contraria', 0).side;
    expect(reach(ward, bolt('fulgur'), 1.5, 'you')).toMatchObject({ how: 'back', bolt: { owner: 'you', spell: 'fulgur' } });
  });
  it('a Larvaris thrown back on the beat turns into a real Stupefy', () => {
    expect(reach(up(), bolt('larvaris'), 0.1, 'you').bolt.spell).toBe('stupefy');
    expect(reach(cast(side(), 'contraria', 0).side, bolt('larvaris'), 0.1, 'you').bolt.spell).toBe('larvaris');
  });
});

describe('a bolt landing', () => {
  it('takes the round, binds, hushes, or (a decoy) does nothing', () => {
    expect(lands(side(), 'expelliarmus', 1)).toEqual({ round: true });
    expect(lands(side(), 'fulgur', 1)).toEqual({ round: true });
    expect(lands(side(), 'vinculum', 1).side.bound).toBe(3.5);
    const hushed = lands(side(), 'mutesco', 1).side;
    expect(hushed.hushed).toBe(5);
    expect(why(hushed, 'stupefy', 2)).not.toBeNull();
    expect(lands(side(), 'larvaris', 1)).toEqual({});
  });
  it('knows every spell a duel can carry', () => {
    for (const id of [...BASE, 'spinacorda', 'nocticula', 'fulgur', 'vinculum', 'mutesco', 'larvaris', 'contraria', 'finite', 'murus', 'celeritas']) expect(artOf(id)).toBeTruthy();
    expect(artOf('lumos')).toBeNull();
  });
});

describe('a duellist’s house', () => {
  it('is read from the houses’ table, neutral for none, and scales a price', () => {
    expect(modsOf('slytherin')).toEqual({ recover: 1, darkCost: 0.5 });
    expect(modsOf('gryffindor')).toEqual({ recover: 0.55, darkCost: 1 });
    expect(modsOf('hufflepuff')).toEqual(NEUTRAL);
    expect(modsOf(null)).toEqual(NEUTRAL);
    expect(modsOf('nowhere')).toEqual(NEUTRAL);
    expect(cast(side(), 'spinacorda', 0, { mods: { recover: 1, darkCost: 0.5 } }).price.points).toBe(5);
    expect(cast(side(), 'spinacorda', 0).price.points).toBe(10);
  });
});
