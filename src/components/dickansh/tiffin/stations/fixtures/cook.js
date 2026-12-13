// A good cook, for the tests: any dish made right at its free station
// (../free.js), from an empty station to the food taken off it, by the
// same acts the hands in 3D send (../../worksets.js). Each station's own
// test has its own hand for the ways it goes wrong; this one only gets it
// right, so the job's tests (../../job.test.js) can play a whole day.
//
// make(station, dishId) → whether it was made (left on the station, done)
// makeRight(station, dishId) → the food taken off (null if it can't be made)
// madeRight(dishId, { open, seed }) → the same, on a fresh station of its kind

import { DISHES } from '../../menu';
import { BEAT } from '../coffee';
import { createStation } from '../index';
import { GOLDEN } from '../kit';
import { FILL, STEAM } from '../steamer';
import { BOARD, PREP, RECIPES } from '../stove';
import { LIFT } from '../tawa';

const DT = 1 / 30;
const mid = ([a, b]) => (a + b) / 2;
const wait = (st, secs) => {
  for (let t = 0; t < secs; t += DT) st.tick(DT);
};
const until = (st, test) => {
  for (let i = 0; i < 6000 && !test(); i++) st.tick(DT);
};
const circle = (st, id, turns) => {
  for (let t = 0; t < turns; t += DT) {
    st.act(id, 'circle', Math.PI * 2 * DT);
    st.tick(DT);
  }
};
const pour = (st, id, full, value) => {
  st.act(id, 'pour-start', value);
  until(st, full);
  st.act(id, 'pour-end', value);
};

const HANDS = {
  tawa(st, id) {
    const d = DISHES[id];
    const mix = { pesarattu: 'pesara', mla_pesarattu: 'pesara', onion_rava_dosa: 'rava' }[id] ?? 'rice';
    pour(st, `batter:${mix}`, () => st.view().batter >= 0.72);
    const at = (v) => until(st, () => st.view().brown >= v);
    if (d.fold) {
      circle(st, 'spread', 3.2);
      at(mid(LIFT));
      st.act('oil', 'drop');
      for (const t of d.extras) st.act(`top:${t}`, 'drop');
      st.act(`fold:${d.fold}`, 'drop');
    } else {
      circle(st, 'spread', 1.4);
      for (const t of d.extras) st.act(`top:${t}`, 'drop');
      at(mid(LIFT));
      st.act('turn', 'drop');
    }
    at(mid(GOLDEN));
  },
  steamer(st) {
    for (const i of [0, 1, 2, 3]) pour(st, 'batter', () => st.facts().moulds[i] >= mid(FILL), i);
    st.act('lid', 'click');
    wait(st, STEAM.secs + STEAM.band / 2);
  },
  fryer(st, id) {
    for (let i = 0; i < DISHES[id].count; i++) st.act(`raw:${id}`, 'drop');
    const pieces = () => st.view().pieces;
    until(st, () => {
      pieces().forEach((p, i) => p.up && p.brown[0] >= mid(GOLDEN) && st.act('piece', 'click', i));
      return pieces().every((p) => !p.up);
    });
    until(st, () => pieces().reduce((a, p) => a + p.brown[1], 0) / pieces().length >= mid(GOLDEN));
  },
  stove(st, id) {
    const prep = RECIPES[id].find((x) => PREP[id]?.some((p) => p.what === BOARD[x]));
    if (prep) {
      st.act(`add:${prep}`, 'drop', 'board');
      const b = st.view().board;
      if (!b.of) {
        for (const m of b.marks) {
          until(st, () => Math.abs(st.view().board.knife - m) <= 0.012);
          st.act('cut', 'click');
        }
      }
      while (st.view().board.done < st.view().board.of) st.act('cut', 'click');
    }
    for (const x of RECIPES[id]) {
      if (x === prep) st.act('board', 'drop');
      else st.act(`add:${x}`, 'drop');
    }
    if (!['gutti_vankaya', 'chepala_pulusu', 'biryani'].includes(id)) circle(st, 'stir', 3.4);
    st.act('lid', 'drop');
    if (id === 'biryani') st.act('seal', 'circle', Math.PI * 2 * 1.6);
    until(st, () => st.gauge().value >= mid(st.gauge().target));
  },
  coffee(st, id) {
    const chai = id === 'irani_chai';
    pour(st, chai ? 'pour:tea' : 'pour:decoction', () => st.view().decoction >= 0.72);
    pour(st, 'pour:milk', () => st.view().milk >= 0.72);
    for (let i = 0; i < (chai ? 2 : 1); i++) st.act('sugar', 'drop');
    for (let i = 0; i < 3; i++) {
      st.tick(DT);
      until(st, () => st.gauge().beat < DT / BEAT);
      st.act('pull', 'click');
    }
  },
};

export function make(st, id) {
  const hand = HANDS[st.kind];
  if (!hand || DISHES[id]?.station !== st.kind) return false;
  hand(st, id);
  return true;
}

export const makeRight = (st, id) => (make(st, id) ? st.take() : null);

export function madeRight(id, { open = [id], seed = 1 } = {}) {
  const kind = DISHES[id]?.station;
  if (!kind || !HANDS[kind]) return null;
  return makeRight(createStation(kind, { open, seed }), id);
}
