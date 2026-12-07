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
// each piece taken (turned, lifted) as it reaches v, one by one
function eachAt(st, v) {
  const at = st.step;
  while (st.step === at) {
    for (const p of st.controls().pieces) if (!p.done && p.value >= v) st.act('tap', p.id);
    st.tick(DT);
  }
}
const drop = (st, n) => {
  for (let i = 0; i < n; i++) st.act('tap', 'drop');
  st.act('next');
};

describe('the fryer', () => {
  it('drops, fries one side, turns each, then the other side fries on its own till it’s lifted', () => {
    const st = make('medu_vada');
    expect(st.steps).toEqual(['drop', 'side1', 'side2']);
    expect(st.controls()).toMatchObject({ type: 'tap', options: [{ id: 'drop', label: 'Drop one in' }], hint: '2 to a plate', next: 'Fry' });
    drop(st, 2);
    expect(st.controls()).toMatchObject({ type: 'wait', next: 'Turn the rest', target: [0.5, 0.7], options: [{ id: 'p0' }, { id: 'p1' }] });
    eachAt(st, 0.6);
    expect(st.controls()).toMatchObject({ type: 'wait', finish: true, next: 'To the tray' });
    waitTo(st, 0.6);
    expect(st.done).toBe(true);
    expect(st.score().total).toBeGreaterThanOrEqual(95);
  });

  it('turns each piece on its own, as it gets there; all at once costs the uneven ones', () => {
    const st = make('punugulu', 3);
    drop(st, 6);
    st.tick(2);
    const [first] = st.controls().pieces;
    expect(st.act('tap', first.id)).toBe(true);
    expect(st.view().pieces[0].up).toBe(0);
    expect(st.controls().pieces[0]).toMatchObject({ done: true });
    expect(st.act('tap', first.id)).toBe(false);
    // the turned one stops browning its underside; the rest go on
    const was = st.view().pieces.map((p) => p.brown[0]);
    st.tick(0.5);
    expect(st.view().pieces[0].brown[0]).toBe(was[0]);
    expect(st.view().pieces[1].brown[0]).toBeGreaterThan(was[1]);
    const together = make('punugulu', 3);
    drop(together, 6);
    waitTo(together, 0.6);
    const careful = make('punugulu', 3);
    drop(careful, 6);
    eachAt(careful, 0.6);
    expect(careful.score().parts.side1).toBeGreaterThan(together.score().parts.side1);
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
    st.tick(8);
    for (const p of st.view().pieces) {
      expect(p.up).toBe(0);
      expect(p.brown[1]).toBeGreaterThan(0.1);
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
