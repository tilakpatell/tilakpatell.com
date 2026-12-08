import { describe, expect, it } from 'vitest';
import { DECOR, DISHES, LAST_RANK, RANKS, SIDES, TOPPINGS, billOf, dishesFor, newAt, rankOf, unlockedAt } from './menu';

const IDS = [
  'plain_dosa',
  'masala_dosa',
  'ghee_karam_dosa',
  'podi_dosa',
  'onion_rava_dosa',
  'pesarattu',
  'mla_pesarattu',
  'onion_uttapam',
  'idli',
  'medu_vada',
  'punugulu',
  'mirchi_bajji',
  'poori',
  'upma',
  'pongal',
  'andhra_meals',
  'curd_rice',
  'biryani',
  'tomato_pappu',
  'pulihora',
  'bendakaya_fry',
  'gutti_vankaya',
  'kodi_kura',
  'chepala_pulusu',
  'gongura_mutton',
  'royyala_iguru',
  'filter_coffee',
  'irani_chai',
];
const TELUGU = /[ఀ-౿]/;

describe('the menu', () => {
  it('has exactly the house’s twenty-eight dishes', () => {
    expect(Object.keys(DISHES).sort()).toEqual([...IDS].sort());
    for (const [id, d] of Object.entries(DISHES)) expect(d.id).toBe(id);
  });

  it('names each dish in English and Telugu, at a fair Hyderabad price', () => {
    for (const d of Object.values(DISHES)) {
      expect(d.name.length).toBeGreaterThan(3);
      expect(d.te).toMatch(TELUGU);
      expect(Number.isInteger(d.price)).toBe(true);
      expect(d.price).toBeGreaterThanOrEqual(40);
      expect(d.price).toBeLessThanOrEqual(340);
      expect(d.secs).toBeGreaterThan(0);
    }
    expect(DISHES.gongura_mutton.price).toBe(Math.max(...Object.values(DISHES).map((d) => d.price)));
  });

  it('sends each dish to its station and out on its base', () => {
    const at = (station) => IDS.filter((id) => DISHES[id].station === station).sort();
    expect(at('tawa')).toEqual(['ghee_karam_dosa', 'masala_dosa', 'mla_pesarattu', 'onion_rava_dosa', 'onion_uttapam', 'pesarattu', 'plain_dosa', 'podi_dosa']);
    expect(at('steamer')).toEqual(['idli']);
    expect(at('fryer')).toEqual(['medu_vada', 'mirchi_bajji', 'poori', 'punugulu']);
    expect(at('stove')).toEqual(['andhra_meals', 'bendakaya_fry', 'biryani', 'chepala_pulusu', 'curd_rice', 'gongura_mutton', 'gutti_vankaya', 'kodi_kura', 'pongal', 'pulihora', 'royyala_iguru', 'tomato_pappu', 'upma']);
    expect(at('coffee')).toEqual(['filter_coffee', 'irani_chai']);
    for (const d of Object.values(DISHES)) {
      expect(['tiffin', 'meal', 'drink']).toContain(d.kind);
      expect(['plate', 'leaf', 'tumbler']).toContain(d.serve);
      expect(d.serve === 'tumbler').toBe(d.kind === 'drink');
    }
    expect(DISHES.andhra_meals.serve).toBe('leaf');
    expect(DISHES.biryani.serve).toBe('plate');
  });

  it('serves only sides that exist, and the tawa’s toppings and folds are the shelf’s', () => {
    for (const d of Object.values(DISHES)) {
      for (const s of d.sides) expect(SIDES[s]).toBeTruthy();
      expect(new Set(d.sides).size).toBe(d.sides.length);
      if (d.station === 'tawa') {
        for (const t of [...d.extras, ...(d.optional ?? [])]) expect(TOPPINGS[t]).toBeTruthy();
        expect([null, 'roll', 'triangle', 'half']).toContain(d.fold);
      }
      if (d.station === 'fryer' || d.station === 'steamer') expect(d.count).toBeGreaterThan(0);
    }
    expect(DISHES.onion_uttapam.fold).toBeNull();
    expect(DISHES.podi_dosa.fold).toBe('triangle');
    expect(DISHES.masala_dosa.fold).toBe('half');
    expect(DISHES.plain_dosa.fold).toBe('roll');
    expect(DISHES.mla_pesarattu.extras).toContain('upma');
    expect([DISHES.idli.count, DISHES.medu_vada.count, DISHES.punugulu.count, DISHES.poori.count]).toEqual([2, 2, 6, 2]);
    expect(DISHES.filter_coffee.sides).toEqual([]);
  });

  it('gives every side a name, a Telugu name and a colour', () => {
    expect(Object.keys(SIDES).sort()).toEqual(
      ['coconut_chutney', 'palli_chutney', 'tomato_chutney', 'allam_chutney', 'gongura', 'avakaya', 'sambar', 'rasam', 'podi_ghee', 'curd', 'appadam', 'aloo_curry', 'salan', 'raita', 'pappu'].sort(),
    );
    for (const [id, s] of Object.entries(SIDES)) {
      expect(s.id).toBe(id);
      expect(s.te).toMatch(TELUGU);
      expect(Number.isInteger(s.colour)).toBe(true);
      expect(s.colour).toBeGreaterThanOrEqual(0);
      expect(s.colour).toBeLessThanOrEqual(0xffffff);
    }
  });
});

describe('the ranks', () => {
  it('are eight, their thresholds rising from nothing', () => {
    expect(RANKS).toHaveLength(8);
    expect(RANKS[0].points).toBe(0);
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i].points).toBeGreaterThan(RANKS[i - 1].points);
    expect(RANKS[0].name).toBe('Helper');
    expect(RANKS[LAST_RANK].name).toBe('Owner');
    for (const r of RANKS) expect(r.te).toMatch(TELUGU);
  });

  it('unlock every dish exactly once, at the rank the dish names', () => {
    const listed = RANKS.flatMap((r) => r.dishes);
    expect(listed.sort()).toEqual([...IDS].sort());
    RANKS.forEach((r, i) => r.dishes.forEach((id) => expect(DISHES[id].rank).toBe(i)));
    expect(RANKS[0].dishes.sort()).toEqual(['filter_coffee', 'idli', 'masala_dosa', 'medu_vada', 'plain_dosa']);
    expect(DISHES.biryani.rank).toBe(6);
    expect(DISHES.andhra_meals.rank).toBe(5);
    expect(DISHES.gutti_vankaya.rank).toBe(4);
    expect(RANKS[LAST_RANK].dishes).toEqual([]);
  });

  it('unlock each piece of decor once, from the second rank to the last', () => {
    const listed = RANKS.flatMap((r) => r.decor);
    expect(listed.sort()).toEqual(Object.keys(DECOR).sort());
    expect(listed).toHaveLength(8);
    expect(RANKS[0].decor).toEqual([]);
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i].decor.length).toBeGreaterThan(0);
    expect(RANKS[LAST_RANK].decor).toContain('chandelier');
  });

  it('reads a rank off the points', () => {
    expect(rankOf(0)).toBe(0);
    expect(rankOf(-5)).toBe(0);
    RANKS.forEach((r, i) => {
      expect(rankOf(r.points)).toBe(i);
      if (i) expect(rankOf(r.points - 1)).toBe(i - 1);
    });
    expect(rankOf(1e9)).toBe(LAST_RANK);
  });

  it('opens everything up to a rank, and what each rank adds', () => {
    expect(unlockedAt(0).dishes.sort()).toEqual([...RANKS[0].dishes].sort());
    expect(unlockedAt(0).decor).toEqual([]);
    expect(unlockedAt(LAST_RANK).dishes.sort()).toEqual([...IDS].sort());
    expect(unlockedAt(LAST_RANK).decor.sort()).toEqual(Object.keys(DECOR).sort());
    for (let i = 1; i < RANKS.length; i++) {
      const before = new Set(unlockedAt(i - 1).dishes);
      expect(
        unlockedAt(i)
          .dishes.filter((d) => !before.has(d))
          .sort(),
      ).toEqual([...newAt(i).dishes].sort());
      expect(dishesFor(i)).toEqual(unlockedAt(i).dishes);
    }
    expect(unlockedAt(99).dishes).toHaveLength(IDS.length);
    expect(newAt(99)).toEqual({ dishes: [], decor: [] });
  });

  it('adds up a bill', () => {
    expect(billOf({ items: [{ dish: 'masala_dosa' }, { dish: 'idli' }], drink: 'filter_coffee' })).toBe(80 + 50 + 40);
    expect(billOf({ items: [], drink: null })).toBe(0);
    expect(billOf(null)).toBe(0);
  });
});
