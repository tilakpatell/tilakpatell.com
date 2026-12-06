import { describe, expect, it } from 'vitest';
import { createMarket } from './store';
import { manifestOf } from './manifest';
import { placeMarket, priceAt } from './trade';

const T = 5e9;

describe('the hold’s manifest', () => {
  it('is empty with no market or crew', () => {
    expect(manifestOf({})).toMatchObject({ rows: [], families: [] });
  });

  it('gives each good its look, its story, its worth, what it makes, ordered by family', () => {
    const market = createMarket();
    const hold = market.hold('rv', 20);
    hold.add('alloys', 2, { sector: [0, 0, 0] });
    hold.add('iron', 3, { sector: [2, 0, 0] });
    hold.add('patches', 1, { sector: [0, 0, 0] });
    hold.add('relics-pure', 1, { sector: [30, 0, 0] });
    const m = manifestOf({ market, crew: 'rv', room: 20, t: T, areaName: () => 'Ship graveyard' });
    expect(m.used).toBe(7);
    expect(m.rows.map((r) => r.id)).toEqual(['iron', 'alloys', 'patches', 'relics-pure']);
    expect(m.rows[0]).toMatchObject({ n: 3, worth: 36, makes: ['Alloys'], story: 'Mined 2 sectors out, in Ship graveyard', use: null });
    expect(m.rows[1].makes).toEqual(['Hull patches', 'Hull plating', 'Control boards', 'Ammo packs']);
    expect(m.rows[2]).toMatchObject({ use: 'patch', makes: [] });
    expect(m.rows[3].look).toMatchObject({ grade: 'Pure', familyName: 'Rare' });
    expect(m.families.map((f) => [f.family, f.n])).toEqual([['raw', 3], ['refined', 2], ['made', 1], ['rare', 1]]);
  });

  it('names the best a known station would pay now', () => {
    const market = createMarket();
    const home = placeMarket('home');
    const post = placeMarket('starwars');
    market.know(home, T);
    market.know(post, T);
    market.hold('rv', 20).add('spice', 2, { sector: post.sector });
    const [row] = manifestOf({ market, crew: 'rv', room: 20, t: T }).rows;
    const at = (s) => priceAt(market, s, 'spice', { sector: post.sector, pocket: null }, T).sell;
    expect(row.best.sell).toBe(Math.max(at(home), at(post)));
  });
});
