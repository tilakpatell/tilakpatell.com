import { describe, expect, it } from 'vitest';
import { DISHES } from '../menu';
import { create } from './fryer';

const DT = 1 / 60;
const make = (id, seed = 1) => create(DISHES[id], { seed });

function waitTo(st, v) {
  const at = st.step;
  while (st.step === at && st.controls().value < v) st.tick(DT);
  if (st.step === at) st.act('next');
}
const drop = (st, n) => {
  for (let i = 0; i < n; i++) st.act('tap', 'drop');
  st.act('next');
};

describe('the fryer', () => {
  it('drops, fries one side, turns, fries the other and lifts', () => {
    const st = make('medu_vada');
    expect(st.steps).toEqual(['drop', 'side1', 'side2']);
    expect(st.controls()).toMatchObject({ type: 'tap', options: [{ id: 'drop', label: 'Drop one in' }], hint: '2 to a plate', next: 'Fry' });
    drop(st, 2);
    expect(st.controls()).toMatchObject({ type: 'wait', next: 'Turn them', target: [0.5, 0.7] });
    waitTo(st, 0.6);
    expect(st.controls()).toMatchObject({ type: 'wait', next: 'Lift them out' });
    waitTo(st, 0.6);
    expect(st.done).toBe(true);
    expect(st.score().total).toBeGreaterThanOrEqual(90);
  });

  it('scores too many, burnt on both sides, 50 or less', () => {
    const st = make('punugulu');
    drop(st, 9);
    waitTo(st, 1);
    waitTo(st, 1);
    const s = st.score();
    expect(s.total).toBeLessThanOrEqual(50);
    expect(s.notes).toEqual(['Too many', 'Burnt']);
  });

  it('browns the underside only, then the other once turned, and lifts them out', () => {
    const st = make('mirchi_bajji');
    expect(st.view()).toEqual({ pieces: [], inOil: false, lifted: false, count: 2 });
    st.act('tap', 'drop');
    expect(st.view().pieces).toHaveLength(1);
    expect(st.view().inOil).toBe(true);
    st.act('tap', 'drop');
    st.act('next');
    st.tick(2);
    for (const p of st.view().pieces) {
      expect(p.up).toBe(1);
      expect(p.brown[0]).toBeGreaterThan(0.2);
      expect(p.brown[1]).toBe(0);
    }
    st.act('next');
    st.tick(2);
    for (const p of st.view().pieces) {
      expect(p.up).toBe(0);
      expect(p.brown[1]).toBeGreaterThan(0.2);
    }
    st.act('next');
    expect(st.view()).toMatchObject({ inOil: false, lifted: true });
  });

  it('browns each piece at its own pace, the same for a seed', () => {
    const fry = (seed) => {
      const st = make('punugulu', seed);
      drop(st, 6);
      st.tick(3);
      return st.view().pieces.map((p) => p.brown[0]);
    };
    expect(fry(4)).toEqual(fry(4));
    expect(new Set(fry(4)).size).toBeGreaterThan(1);
    expect(fry(4)).not.toEqual(fry(5));
  });

  it('puffs a poori as its first side fries, and fries it faster', () => {
    const poori = make('poori');
    drop(poori, 2);
    poori.tick(2);
    const vada = make('medu_vada');
    drop(vada, 2);
    vada.tick(2);
    expect(poori.view().pieces[0].puff).toBeGreaterThan(0.5);
    expect(vada.view().pieces[0].puff).toBe(0);
    expect(poori.controls().value).toBeGreaterThan(vada.controls().value);
  });

  it('marks a pale first side and a short plate down', () => {
    const st = make('medu_vada');
    drop(st, 1);
    waitTo(st, 0.3);
    waitTo(st, 0.6);
    const s = st.score();
    expect(s.parts.drop).toBe(65);
    expect(s.parts.side1).toBeLessThan(60);
    expect(s.notes).toEqual(['Too few', 'Pale']);
  });
});
