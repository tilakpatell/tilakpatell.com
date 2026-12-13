import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { BOARD, INGREDIENTS, PREP, RECIPES, STICK, create, curveOf, judge } from './stove';

const DT = 1 / 30;
const ALL = Object.keys(DISHES);
const STOVE = ALL.filter((id) => DISHES[id].station === 'stove');
const UNSTIRRED = ['gutti_vankaya', 'chepala_pulusu', 'biryani'];

// a hand at the stove: the frames ticking by while it’s done
const wait = (st, secs) => {
  for (let t = 0; t < secs; t += DT) st.tick(DT);
};
const until = (st, test) => {
  for (let i = 0; i < 6000 && !test(); i++) st.tick(DT);
};
// the ladle round at an even turn a second
function stir(st, turns) {
  for (let t = 0; t < turns; t += DT) {
    st.act('stir', 'circle', Math.PI * 2 * DT);
    st.tick(DT);
  }
}
// the knife let fall on each mark as it comes over it, then each one stuffed or cleaned
function boardWork(st) {
  const b = st.view().board;
  if (!b.of) {
    for (const m of b.marks) {
      until(st, () => Math.abs(st.view().board.knife - m) <= 0.012);
      st.act('cut', 'click');
    }
  }
  while (st.view().board.done < st.view().board.of) st.act('cut', 'click');
}
const add = (st, ids) => ids.forEach((id) => st.act(`add:${id}`, 'drop'));
const prepped = (id) => RECIPES[id].find((x) => PREP[id]?.some((p) => p.what === BOARD[x]));
// cooked under the lid to the middle of its band
const done = (st) => until(st, () => st.gauge().value >= (st.gauge().target[0] + st.gauge().target[1]) / 2);

// a dish made as it should be, from nothing
function makeRight(st, id, { skip = null, cut = true } = {}) {
  const prep = prepped(id);
  if (prep && cut) {
    st.act(`add:${prep}`, 'drop', 'board');
    boardWork(st);
  }
  for (const x of RECIPES[id]) {
    if (x === skip) continue;
    if (x === prep && cut) st.act('board', 'drop');
    else st.act(`add:${x}`, 'drop');
  }
  if (!UNSTIRRED.includes(id)) stir(st, 3.4);
  st.act('lid', 'drop');
  if (id === 'biryani') st.act('seal', 'circle', Math.PI * 2 * 1.6);
  done(st);
  return st.take();
}

describe('the stove, free', () => {
  it('has a recipe for every dish it cooks, and board work only for its own', () => {
    expect(Object.keys(RECIPES).sort()).toEqual([...STOVE].sort());
    for (const recipe of Object.values(RECIPES)) for (const id of recipe) expect(INGREDIENTS[id]).toBeTruthy();
    expect(RECIPES.upma).toEqual(['oil', 'mustard', 'curry_leaves', 'onion', 'rava', 'water']);
    for (const id of Object.keys(PREP)) {
      expect(DISHES[id].station).toBe('stove');
      expect(prepped(id), id).toBeTruthy();
    }
  });

  it('puts everything out at once: a bin of each thing the dishes open put in, a few they don’t, the ladle and the lid', () => {
    const st = create({ open: ['upma'] });
    const tools = st.tools();
    const ids = tools.map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining([...RECIPES.upma.map((x) => `add:${x}`), 'stir', 'lid']));
    const bins = tools.filter((t) => t.bin).map((t) => t.id.slice(4));
    const extra = bins.filter((x) => !RECIPES.upma.includes(x));
    expect(extra.length).toBeGreaterThanOrEqual(2);
    expect(extra.length).toBeLessThanOrEqual(4);
    expect(new Set(bins).size).toBe(bins.length);
    // (nothing to take off an empty pot, no board work, and no dough without the biryani)
    expect(ids).not.toContain('take');
    expect(ids).not.toContain('cut');
    expect(ids).not.toContain('seal');
    expect(tools.find((t) => t.id === 'stir')).toMatchObject({ look: 'ladle', how: 'circle', to: 'work' });
    // (the same for a seed)
    expect(create({ open: ['upma'], seed: 3 }).tools()).toEqual(create({ open: ['upma'], seed: 3 }).tools());
    // (all open: every ingredient, the dough, and the raw things the board takes)
    const every = create({ open: ALL }).tools();
    expect(every.map((t) => t.id)).toEqual(expect.arrayContaining([...new Set(Object.values(RECIPES).flat())].map((x) => `add:${x}`).concat('seal')));
    expect(every.find((t) => t.id === 'add:tomato')).toMatchObject({ look: 'tomato', how: 'drop', to: 'work', bin: true, board: true });
    expect(every.find((t) => t.id === 'add:rice').board).toBeUndefined();
  });

  it('makes each dish right, from nothing, and takes it for that dish, near full marks', () => {
    for (const id of STOVE) {
      const food = makeRight(create({ open: ALL }), id);
      expect(food.as, id).toBe(id);
      expect(judge(food.facts, DISHES[id]).total, id).toBeGreaterThanOrEqual(90);
    }
  });

  it('cooks on its own while the lid is on: done after half a minute or so, then catching', () => {
    const st = create({ open: ALL });
    expect(st.phase).toBe('empty');
    expect(st.gauge()).toBe(null);
    add(st, RECIPES.upma);
    stir(st, 3);
    st.act('lid', 'drop');
    const { secs, band } = curveOf('upma');
    expect(st.phase).toBe('cooking');
    wait(st, secs + 1);
    expect(st.phase).toBe('ready');
    expect(st.gauge()).toMatchObject({ kind: 'time', inBand: true });
    wait(st, band);
    expect(st.phase).toBe('burning');
    expect(judge(st.facts(), DISHES.upma).notes).toContain('Stuck to the pot');
    // (meat takes longer, prawns less)
    expect(curveOf('gongura_mutton').secs).toBeGreaterThan(secs);
    expect(curveOf('royyala_iguru').secs).toBeLessThan(secs);
  });

  it('catches at the bottom when it’s left unstirred with the lid off, and the ladle scrapes it off', () => {
    const st = create({ open: ALL });
    add(st, RECIPES.upma);
    let most = 0;
    for (let t = 0; t < 6; t += DT) {
      st.tick(DT);
      most = Math.max(most, st.view().spots.length);
    }
    expect(most).toBeGreaterThan(0);
    expect(st.facts().caught).toBeGreaterThan(0);
    for (const [, heat] of st.view().spots) expect(heat).toBeLessThan(1);
    // (stirred steadily, what catches is scraped off before it burns)
    const caught = st.facts().caught;
    stir(st, 4);
    expect(st.facts().scraped).toBeGreaterThan(0);
    expect(st.facts().caught - caught).toBeLessThanOrEqual(1);
    // (the lid on, nothing catches)
    st.act('lid', 'drop');
    expect(st.view().spots).toEqual([]);
    wait(st, STICK.burn * 3);
    expect(st.view().spots).toEqual([]);
    expect(st.facts().caught - caught).toBeLessThanOrEqual(1);
    const r = judge(st.facts(), DISHES.upma);
    expect(r.notes).toContain('Caught at the bottom');
  });

  it('judges what was done against the ticket’s dish: the order, what’s missing, the board, the stirring', () => {
    const right = judge(makeRight(create({ open: ALL }), 'upma').facts, DISHES.upma).total;
    // (the rava before the onion)
    const swapped = create({ open: ALL });
    add(swapped, ['oil', 'mustard', 'curry_leaves', 'rava', 'onion', 'water']);
    stir(swapped, 3.4);
    swapped.act('lid', 'drop');
    done(swapped);
    const order = judge(swapped.take().facts, DISHES.upma);
    expect(order.total).toBeLessThan(right);
    expect(order.notes).toContain('Wrong order');
    // (no onion; and something it doesn’t want)
    const short = makeRight(create({ open: ALL }), 'upma', { skip: 'onion' });
    expect(judge(short.facts, DISHES.upma).notes).toContain('Missed an ingredient');
    const sweet = create({ open: ['upma'] });
    const other = sweet.tools().find((t) => t.bin && !RECIPES.upma.includes(t.look)).look;
    add(sweet, [...RECIPES.upma, other]);
    expect(sweet.facts().added).toContain(other);
    expect(judge(sweet.facts(), DISHES.upma).notes).toContain('Wrong ingredient');
    // (the tomatoes in whole)
    const whole = makeRight(create({ open: ALL }), 'tomato_pappu', { cut: false });
    const w = judge(whole.facts, DISHES.tomato_pappu);
    expect(whole.facts.uncut).toEqual(['tomato']);
    expect(w.parts.prep).toBe(0);
    expect(w.notes).toContain('Tomatoes not chopped');
    // (never stirred, and the fish stirred to bits)
    const lumpy = create({ open: ALL });
    add(lumpy, RECIPES.upma);
    lumpy.act('lid', 'drop');
    done(lumpy);
    expect(judge(lumpy.facts(), DISHES.upma).notes).toContain('Lumpy');
    const fish = create({ open: ALL });
    add(fish, RECIPES.chepala_pulusu);
    stir(fish, 3);
    expect(judge(fish.facts(), DISHES.chepala_pulusu).notes).toContain('The fish broke up');
    // (the biryani unsealed)
    const open = create({ open: ALL });
    add(open, RECIPES.biryani);
    open.act('lid', 'drop');
    done(open);
    expect(judge(open.facts(), DISHES.biryani).notes).toContain('Steam escaping');
    // (left on far too long)
    const burnt = create({ open: ALL });
    add(burnt, RECIPES.upma);
    stir(burnt, 3.4);
    burnt.act('lid', 'drop');
    wait(burnt, 60);
    const b = judge(burnt.facts(), DISHES.upma);
    expect(b.total).toBeLessThan(70);
    expect(b.notes).toContain('Stuck to the pot');
  });

  it('cuts on the board where the knife is, and tips it into the pot', () => {
    const st = create({ open: ALL });
    expect(st.act('add:rice', 'drop', 'board')).toBe(false);
    expect(st.act('add:kodi', 'drop', 'board')).toBe(true);
    expect(st.act('add:fish', 'drop', 'board')).toBe(false);
    expect(st.view().board).toMatchObject({ what: 'chicken', knife: 0, cuts: [], of: 0 });
    expect(st.view().board.marks).toHaveLength(5);
    expect(st.tools().map((t) => t.id)).toEqual(expect.arrayContaining(['cut', 'board']));
    // the knife sweeps on its own, there and back
    st.tick(1);
    expect(st.view().board.knife).toBeCloseTo(0.55);
    st.tick(1);
    expect(st.view().board.knife).toBeCloseTo(0.9);
    // (a careless cook: eight cuts in a heap)
    for (let i = 0; i < 8; i++) st.act('cut', 'click');
    st.act('board', 'drop');
    expect(st.view().board).toBe(null);
    expect(st.view().added).toEqual(['kodi']);
    const f = st.facts();
    expect(f.prepped.kodi).toBeLessThan(0.4);
    expect(judge(f, DISHES.kodi_kura).notes).toContain('Cut it twice');
  });

  it('slits then stuffs the brinjals, and cleans the prawns, on the board', () => {
    const st = create({ open: ALL });
    st.act('add:brinjal', 'drop', 'board');
    expect(st.view().board).toMatchObject({ what: 'brinjal', of: 0 });
    boardWork(st);
    expect(st.view().board).toMatchObject({ what: 'brinjal', done: 4, of: 4 });
    expect(st.view().board.cuts).toHaveLength(4);
    st.act('board', 'drop');
    expect(st.facts().prepped.brinjal).toBeGreaterThan(0.9);
    const p = create({ open: ALL });
    p.act('add:prawns', 'drop', 'board');
    expect(p.view().board).toMatchObject({ what: 'prawn', done: 0, of: 6 });
    for (let i = 0; i < 3; i++) p.act('cut', 'click');
    p.act('board', 'drop');
    expect(p.facts().prepped.prawns).toBeCloseTo(0.5);
    expect(judge(p.facts(), DISHES.royyala_iguru).notes).toContain('Prawns not cleaned');
  });

  it('is drawn as the biryani’s handi once it’s like it, and empty again once it’s taken off', () => {
    const st = create({ open: ALL });
    expect(st.look).toBe('upma');
    add(st, RECIPES.biryani);
    expect(st.look).toBe('biryani');
    expect(st.view()).toMatchObject({ pot: 'handi', added: RECIPES.biryani, lid: false });
    expect(st.view().level).toBeGreaterThan(0.6);
    // (won’t go in twice, nor under the lid, and the lid lifted breaks the seal)
    expect(st.act('add:rice', 'drop')).toBe(false);
    st.act('lid', 'click');
    expect(st.act('add:sugar', 'drop')).toBe(false);
    st.act('seal', 'circle', Math.PI * 2 * 2);
    expect(st.view().seal).toBe(1);
    st.act('lid', 'click');
    expect(st.view().seal).toBe(0);
    expect(st.tools().map((t) => t.id)).toContain('take');
    expect(st.take()).toMatchObject({ kind: 'stove', as: 'biryani' });
    expect(st.phase).toBe('empty');
    expect(st.take()).toBe(null);
  });
});
