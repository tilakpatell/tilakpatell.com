// The tawa: the dosas, the pesarattus and the uttapam, made as you like.
// Out on its worktop: a bucket of each batter open (rice, pesara, rava),
// the ladle's back to spread it, the oil, the turner and every topping in
// its pan (../bins.js). Pour a batter (hold the ladle over
// the tawa), spread it round (circle it: too fast tears it, too slow leaves
// it thick), and from the pour it browns on its own: its edge lifts after
// about a quarter of a minute (oil it then), it's golden after about half a
// minute and burnt after three quarters. Top it, fold it (by hand: its
// edge dragged over, foldGesture), take it off onto your tray whenever you
// like. An uttapam is poured and only rounded off,
// topped on the batter and turned as its bubbles set (the turner), not
// folded. Nothing is asked: what it is is judged when it's served.
//
// create({ open }) → a station (./free.js's). `open`: the dish ids open.
// judge(facts, dish) → { total, parts, notes }.
// view() → { mix ('rice' | 'pesara' | 'rava', as ../../dosa/rules.js's
//   BATTERS), batter (0–1.4, the ladle's share poured), spread (0–1),
//   radius (m), brown (0–1, golden [0.5, 0.7]), flipped, oiled, bubbles
//   (0–1: rising to setting, once it's poured thick), toppings ([ids] over
//   the top), filling (an id or null), folded (null, 'roll', 'triangle' or
//   'half'), folding (a fold under way, as the hand has it: { fold, p, yaw },
//   or null), foldYaw (the folded edge's turn) }.
// acts, past the tools': 'fold' with 'fold-move' (value: a gesture, the
//   fold so far) and 'fold-end' (the same: kept if it's gone over far
//   enough, else let fall back).
//
// foldGesture({ start, now, centre, r, folded, u }) → { fold, p, yaw } or
//   null: an edge of the dosa grabbed at `start` and dragged to `now` ([x,
//   z] in the station's frame; `centre` the tawa's, `r` the dosa's radius,
//   `u` toward the cook): the near edge (the cook's) rolls it up, another
//   edge folds it in half, and a half folded again makes a triangle; p is
//   how far over it's gone (a half's 1 at the far edge; a triangle's half
//   to 1 on the second fold), yaw the sheet's turn, its folding edge the
//   one grabbed (../dosasheet.js folds from its -z edge). grabbable(…) the
//   same, whether a press there starts one.

import { TOPPINGS } from '../menu';
import { GOLDEN, bandScore, clamp01, tone, TONE_NOTE } from './kit';
import { TAU, dishesAt, foodOf, pacer, picks, scored } from './free';

export const FOLDS = ['roll', 'triangle', 'half'];
export const MIXES = ['rice', 'pesara', 'rava'];
export const MIX = { pesarattu: 'pesara', mla_pesarattu: 'pesara', onion_rava_dosa: 'rava' };
export const mixOf = (dish) => MIX[dish.id] ?? 'rice';
const MIX_NAME = { rice: 'Dosa batter', pesara: 'Pesara batter', rava: 'Rava batter' };

export const POUR = [0.65, 0.8];
const POUR_RATE = 0.35; // of the ladle, a second
const MAX = 1.4;
export const RATE = 0.0193; // browning a second from the pour: the edge lifts at 16–24 s, golden 26–36 s, burnt past 44 s
export const LIFT = [0.3, 0.46];
const PACE = [0.5, 1.6]; // turns a second the batter spreads evenly at
export const TURNS = 3; // a dosa's spreading, thin
export const ROUND = [0.8, 2]; // an uttapam's: rounded off, still thick
const KEEP = 0.5; // (how far over a fold must go, of its own, to stay)
const NEAR = Math.cos(Math.PI / 4); // (an edge this square to the cook is the near one)

// a press at `start` on the dosa: where it can take a fold from (its outer part: a press in
// its middle takes it off)
export function grabbable({ start, centre, r, folded }) {
  if (!(r > 0.02) || folded === 'roll' || folded === 'triangle') return false;
  const d = Math.hypot(start[0] - centre[0], start[1] - centre[1]);
  return d >= r * 0.45 && d <= r * (folded === 'half' ? 1.15 : 1.25);
}

export function foldGesture({ start, now, centre, r, folded = null, yaw = 0, u = [0, 1] }) {
  if (!grabbable({ start, centre, r, folded })) return null;
  let ex = start[0] - centre[0];
  let ez = start[1] - centre[1];
  const d = Math.hypot(ex, ez) || 1;
  ex /= d;
  ez /= d;
  // (how far the edge has come in, toward the middle and over)
  const over = -((now[0] - start[0]) * ex + (now[1] - start[1]) * ez);
  if (folded === 'half') return { fold: 'triangle', p: 0.5 + 0.5 * clamp01(over / r), yaw };
  const fold = ex * u[0] + ez * u[1] > NEAR ? 'roll' : 'half';
  return { fold, p: clamp01(over / (2 * r)), yaw: Math.atan2(-ex, -ez) };
}

export function judge(f, dish) {
  const uttapam = !dish.fold;
  const mixOk = f.mix === mixOf(dish);
  const parts = [];
  parts.push({ id: 'pour', weight: 15, v: mixOk ? bandScore(f.batter, POUR) : 0, note: !mixOk ? 'Wrong batter' : f.batter < POUR[0] ? 'Too little batter' : 'Too much batter' });
  if (uttapam) {
    const v = f.turns < ROUND[0] ? clamp01(f.turns / ROUND[0]) : f.turns > ROUND[1] ? clamp01(1 - (f.turns - ROUND[1]) / 1.5) : 1;
    parts.push({ id: 'spread', weight: 15, v, note: f.turns < ROUND[0] ? 'Not rounded off' : 'Spread too thin' });
  } else {
    const k = clamp01(f.turns / TURNS);
    parts.push({ id: 'spread', weight: 15, v: k * (0.5 + 0.5 * f.even), note: k < 0.9 ? 'Thick in the middle' : f.fast ? 'Torn: spread it slower' : 'Thick: spread it quicker' });
  }
  // (the moment: a dosa's edge oiled as it lifts, an uttapam turned as its bubbles set)
  const at = uttapam ? f.turnedAt : f.oiledAt;
  const [early, late, missed] = uttapam ? ['Turned too soon', 'Turned too late', 'Never turned'] : ['Oiled too soon', 'Oiled too late', 'Edge not oiled'];
  let moment = at == null ? 0 : at < LIFT[0] || at > LIFT[1] ? 0.4 : 1;
  if (!uttapam && f.turnedAt != null) moment *= 0.5;
  parts.push({ id: 'moment', weight: 10, v: moment, note: at == null ? missed : at < LIFT[0] ? early : at > LIFT[1] ? late : 'Turned a dosa over' });
  const p = picks(f.toppings, dish.extras ?? [], dish.optional ?? []);
  const lateOn = uttapam && f.lateToppings;
  parts.push({ id: 'toppings', weight: 20, v: p.v * (lateOn ? 0.7 : 1), note: p.extra ? 'Wrong topping' : p.short ? 'Missed a topping' : 'Toppings on after turning' });
  if (uttapam) parts.push({ id: 'fold', weight: 15, v: f.folded ? 0 : 1, note: 'An uttapam isn’t folded' });
  else parts.push({ id: 'fold', weight: 15, v: f.folded === dish.fold ? 1 : 0, note: f.folded ? 'Wrong fold' : 'Not folded' });
  parts.push({ id: 'cook', weight: 30, v: bandScore(f.brown, GOLDEN), note: TONE_NOTE[tone(f.brown)] ?? null });
  return scored(parts);
}

export function create({ open } = {}) {
  const dishes = dishesAt('tawa', open);
  const mixes = MIXES.filter((m) => dishes.some((id) => (MIX[id] ?? 'rice') === m));
  let s;
  let pace;
  const reset = () => {
    s = { mix: null, batter: 0, pouring: false, turns: 0, brown: 0, oiledAt: null, turnedAt: null, toppings: [], lateToppings: false, folded: null, folding: null, foldYaw: 0 };
    pace = pacer(PACE);
  };
  reset();
  const on = () => s.batter > 0.04;
  const facts = () => ({ mix: s.mix, batter: s.batter, turns: s.turns, even: pace.even(), fast: pace.fast(), brown: s.brown, oiledAt: s.oiledAt, turnedAt: s.turnedAt, toppings: [...s.toppings], lateToppings: s.lateToppings, folded: s.folded });
  const thick = () => on() && s.turns < ROUND[1];

  const api = {
    kind: 'tawa',
    get phase() {
      if (!on()) return 'empty';
      return s.brown > GOLDEN[1] ? 'burning' : s.brown >= GOLDEN[0] ? 'ready' : 'cooking';
    },
    // (drawn as an uttapam once it's turned: thick, on its other side)
    get look() {
      return s.turnedAt != null ? 'onion_uttapam' : 'plain_dosa';
    },
    tools() {
      const list = mixes.map((m) => ({ id: `batter:${m}`, look: `batter:${m}`, how: 'pour', to: 'work', name: MIX_NAME[m] }));
      list.push({ id: 'spread', look: 'spreader', how: 'circle', to: 'work', name: 'Spread it' });
      list.push({ id: 'oil', look: 'oil', how: 'drop', to: 'work', name: 'Oil' });
      list.push({ id: 'turn', look: 'turner', how: 'drop', to: 'work', name: 'Turn it over' });
      for (const t of Object.values(TOPPINGS)) list.push({ id: `top:${t.id}`, look: t.id, how: 'drop', to: 'work', bin: true, name: t.name });
      if (on()) list.push({ id: 'take', look: 'take:tawa', how: 'take', to: 'tray', name: 'Take it off' });
      return list;
    },
    act(id, type, value) {
      if (id.startsWith('batter:')) {
        const m = id.slice(7);
        if (type === 'pour-end') return (s.pouring = false), true;
        if (type !== 'pour-start' || !mixes.includes(m)) return false;
        // (onto a bare tawa, or more of the same before it's spread)
        if (on() && (s.mix !== m || s.turns > 0.3 || s.folded)) return false;
        s.mix = m;
        s.pouring = true;
        return true;
      }
      if (!on() || s.pouring) return false;
      if (id === 'spread') {
        if (type !== 'circle' || s.folded) return false;
        const d = Math.abs(Number(value) || 0) / TAU;
        s.turns += d;
        pace.turn(d);
        return true;
      }
      // (folded by hand: the edge dragged over, followed as it goes, kept if it's gone far enough)
      if (id === 'fold' && (type === 'fold-move' || type === 'fold-end')) {
        const g = value;
        const ok = g && (g.fold === 'triangle' ? s.folded === 'half' : FOLDS.includes(g.fold) && !s.folded);
        if (!ok) return (s.folding = null), false;
        if (type === 'fold-move') {
          s.folding = { fold: g.fold, p: clamp01(g.p), yaw: Number(g.yaw) || 0 };
          return true;
        }
        s.folding = null;
        const keep = g.fold === 'triangle' ? g.p >= 0.5 + KEEP / 2 : g.p >= KEEP;
        if (!keep) return false;
        s.folded = g.fold;
        s.foldYaw = Number(g.yaw) || 0;
        return true;
      }
      if (type !== 'drop') return false;
      if (id === 'oil') {
        if (s.oiledAt == null) s.oiledAt = s.brown;
        return true;
      }
      if (id === 'turn') {
        if (s.turnedAt != null || s.folded) return false;
        s.turnedAt = s.brown;
        return true;
      }
      // (a fold said outright, as a test or a bot has it)
      if (id.startsWith('fold:')) {
        const f = id.slice(5);
        if (!FOLDS.includes(f) || s.folded) return false;
        s.folded = f;
        return true;
      }
      if (id.startsWith('top:')) {
        const t = id.slice(4);
        if (!TOPPINGS[t] || s.folded || s.toppings.includes(t)) return false;
        s.toppings.push(t);
        if (s.turnedAt != null) s.lateToppings = true;
        return true;
      }
      return false;
    },
    tick(dt) {
      if (!(dt > 0)) return;
      pace.tick(dt);
      if (s.pouring) {
        s.batter = Math.min(MAX, s.batter + POUR_RATE * dt);
        if (s.batter >= MAX) s.pouring = false;
      }
      if (on()) s.brown = Math.min(1, s.brown + RATE * dt);
    },
    view() {
      const spread = clamp01(s.turns / TURNS);
      const fill = s.toppings.find((t) => TOPPINGS[t]?.fill) ?? null;
      return {
        mix: s.mix ?? 'rice',
        batter: s.batter,
        spread,
        radius: s.batter ? 0.19 * (0.3 + 0.7 * spread) * Math.sqrt(Math.min(1.4, Math.max(0.2, s.batter / 0.72))) : 0,
        brown: s.brown,
        flipped: s.turnedAt != null,
        oiled: s.oiledAt != null,
        bubbles: thick() ? clamp01((s.brown - 0.05) / (LIFT[1] - 0.05)) : 0,
        toppings: s.toppings.filter((t) => t !== fill),
        filling: fill,
        folded: s.folded,
        folding: s.folding,
        foldYaw: s.folding?.yaw ?? s.foldYaw,
      };
    },
    gauge() {
      if (!on()) return null;
      return { kind: 'brown', value: s.brown, target: GOLDEN, inBand: s.brown >= GOLDEN[0] && s.brown <= GOLDEN[1] };
    },
    get canTake() {
      return on() && !s.pouring;
    },
    facts,
    take() {
      if (!api.canTake) return null;
      const food = foodOf('tawa', facts(), judge, open);
      reset();
      return food;
    },
  };
  return api;
}
