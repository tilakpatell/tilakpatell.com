import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { GOLDEN } from './kit';
import { create, judge } from './fryer';

const DT = 1 / 30;
const ALL = Object.keys(DISHES);
const FRIED = ALL.filter((id) => DISHES[id].station === 'fryer');

// a hand at the kadai: the frames ticking by while it’s done
const wait = (st, secs) => {
  for (let t = 0; t < secs; t += DT) st.tick(DT);
};
const until = (st, test) => {
  for (let i = 0; i < 6000 && !test(); i++) st.tick(DT);
};
const drop = (st, id, n) => {
  for (let i = 0; i < n; i++) st.act(`raw:${id}`, 'drop');
};
const mid = ([a, b]) => (a + b) / 2;
const pieces = (st) => st.view().pieces;
// each turned as its underside gets to v, one by one
function turnEachAt(st, v) {
  until(st, () => {
    pieces(st).forEach((p, i) => p.up && p.brown[0] >= v && st.act('piece', 'click', i));
    return pieces(st).every((p) => !p.up);
  });
}
// the other sides, till they’re at v on the whole
const sideTwoAt = (st, v) => until(st, () => pieces(st).reduce((a, p) => a + p.brown[1], 0) / pieces(st).length >= v);

// a dish made as it should be, start to finish
function makeRight(st, id) {
  drop(st, id, DISHES[id].count);
  turnEachAt(st, mid(GOLDEN));
  sideTwoAt(st, mid(GOLDEN));
  return st.take();
}

describe('the fryer, free', () => {
  it('puts everything out at once: the raw things of each dish open, and the spoon once there’s something in', () => {
    const st = create({ open: ALL });
    const ids = st.tools().map((t) => t.id);
    expect(ids).toEqual(['raw:medu_vada', 'raw:punugulu', 'raw:mirchi_bajji', 'raw:poori']);
    expect(st.tools()[0]).toMatchObject({ look: 'raw:medu_vada', how: 'drop', to: 'work' });
    // (nothing to lift out of bare oil)
    expect(ids).not.toContain('take');
    expect(st.act('raw:punugulu', 'drop')).toBe(true);
    expect(st.tools().at(-1)).toMatchObject({ id: 'take', look: 'take:fryer', how: 'take', to: 'tray' });
    // (only the raw things of the dishes open)
    const day = create({ open: ['plain_dosa', 'medu_vada'] });
    expect(day.tools().map((t) => t.id)).toEqual(['raw:medu_vada']);
    expect(day.act('raw:poori', 'drop')).toBe(false);
  });

  it('makes each dish right, from nothing, and takes it for that dish, near full marks', () => {
    for (const id of FRIED) {
      const food = makeRight(create({ open: ALL }), id);
      expect(food.as, id).toBe(id);
      expect(food).toMatchObject({ kind: 'fryer', name: DISHES[id].name });
      expect(judge(food.facts, DISHES[id]).total, id).toBeGreaterThanOrEqual(90);
    }
  });

  it('fries on its own while you’re away: golden 20–28 s after the turn, burnt by 34 s', () => {
    const st = create({ open: ALL });
    drop(st, 'medu_vada', 2);
    expect(st.phase).toBe('cooking');
    turnEachAt(st, mid(GOLDEN));
    expect(st.phase).toBe('cooking');
    wait(st, 22);
    expect(st.phase).toBe('ready');
    expect(st.gauge()).toMatchObject({ kind: 'brown', target: GOLDEN, inBand: true });
    wait(st, 12);
    expect(st.phase).toBe('burning');
    const r = judge(st.take().facts, DISHES.medu_vada);
    expect(r.notes).toContain('Burnt');
    expect(r.parts.side2).toBeLessThan(50);
  });

  it('burns a piece never turned, and says so', () => {
    const st = create({ open: ALL });
    drop(st, 'mirchi_bajji', 2);
    wait(st, 2);
    expect(st.phase).toBe('cooking');
    wait(st, 10);
    expect(st.phase).toBe('burning');
    const r = judge(st.take().facts, DISHES.mirchi_bajji);
    expect(r.parts.side2).toBe(0);
    expect(r.notes).toEqual(expect.arrayContaining(['Burnt', 'Not turned']));
    expect(r.total).toBeLessThan(40);
  });

  it('counts the pieces of the ticket’s kind against its number', () => {
    const few = create({ open: ALL });
    drop(few, 'punugulu', 4);
    turnEachAt(few, mid(GOLDEN));
    sideTwoAt(few, mid(GOLDEN));
    const r = judge(few.take().facts, DISHES.punugulu);
    expect(r.parts.drop).toBe(30);
    expect(r.notes).toEqual(['Too few']);
    const many = makeRight(create({ open: ALL }), 'medu_vada');
    many.facts.pieces.push(many.facts.pieces[0]);
    expect(judge(many.facts, DISHES.medu_vada).notes).toEqual(['Too many']);
    expect(judge(many.facts, DISHES.medu_vada).total).toBeLessThan(95);
  });

  it('says the wrong thing was fried, and takes the food for what it’s most like', () => {
    const st = create({ open: ALL });
    drop(st, 'medu_vada', 2);
    drop(st, 'punugulu', 1);
    turnEachAt(st, mid(GOLDEN));
    sideTwoAt(st, mid(GOLDEN));
    const food = st.take();
    expect(food.as).toBe('medu_vada');
    const r = judge(food.facts, DISHES.medu_vada);
    expect(r.notes).toEqual(['Wrong thing fried']);
    expect(r.total).toBeLessThan(95);
    // (against a dish of another kind altogether, far worse)
    const other = judge(food.facts, DISHES.poori);
    expect(other.total).toBeLessThan(30);
    expect(other.notes).toContain('Wrong thing fried');
  });

  it('turns a piece once, by a click on it; the turned side stops browning, the other goes on', () => {
    const st = create({ open: ALL });
    drop(st, 'punugulu', 3);
    wait(st, 2);
    expect(st.act('piece', 'click', 0)).toBe(true);
    expect(st.act('piece', 'click', 0)).toBe(false);
    expect(st.act('piece', 'click', 7)).toBe(false);
    expect(st.act('piece', 'click', 'p1')).toBe(true);
    const was = pieces(st);
    wait(st, 0.5);
    const now = pieces(st);
    expect(now[0]).toMatchObject({ kind: 'punugulu', up: 0 });
    expect(now[0].brown[0]).toBe(was[0].brown[0]);
    expect(now[0].brown[1]).toBeGreaterThan(0);
    expect(now[2].brown[0]).toBeGreaterThan(was[2].brown[0]);
    expect(now[2].brown[1]).toBe(0);
    expect(st.facts().pieces.map((p) => p.turned)).toEqual([true, true, false]);
  });

  it('browns each piece at its own pace, the same for a seed', () => {
    const fry = (seed) => {
      const st = create({ open: ALL, seed });
      drop(st, 'punugulu', 6);
      wait(st, 3);
      return pieces(st).map((p) => p.brown[0]);
    };
    expect(fry(4)).toEqual(fry(4));
    expect(new Set(fry(4)).size).toBeGreaterThan(1);
    expect(fry(4)).not.toEqual(fry(5));
  });

  it('puffs a poori as its first side fries, and fries it faster', () => {
    const st = create({ open: ALL });
    drop(st, 'poori', 1);
    drop(st, 'medu_vada', 1);
    wait(st, 2);
    const [poori, vada] = pieces(st);
    expect(poori.puff).toBeGreaterThan(0.5);
    expect(vada.puff).toBe(0);
    expect(poori.brown[0]).toBeGreaterThan(vada.brown[0]);
  });

  it('holds eight at most, is drawn piece by piece, and is empty again once lifted out', () => {
    const st = create({ open: ALL });
    expect(st.gauge()).toBe(null);
    expect(st.phase).toBe('empty');
    expect(st.look).toBe(null);
    drop(st, 'mirchi_bajji', 1);
    drop(st, 'punugulu', 9);
    expect(pieces(st)).toHaveLength(8);
    expect(st.look).toBe('mirchi_bajji');
    expect(st.view()).toMatchObject({ inOil: true, lifted: false, count: 2 });
    expect(pieces(st)[0]).toEqual({ kind: 'mirchi_bajji', brown: [0, 0], up: 1, puff: 0, out: false });
    expect(pieces(st)[1].kind).toBe('punugulu');
    expect(st.take()).toMatchObject({ kind: 'fryer' });
    expect(st.phase).toBe('empty');
    expect(st.view()).toEqual({ pieces: [], inOil: false, lifted: false, count: 0 });
    expect(st.take()).toBe(null);
  });
});
