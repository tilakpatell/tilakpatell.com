// The tawa: the dosas, the pesarattus and the uttapam. Pour the batter
// (hold, and let go with a ladle's worth), spread it (circle, at an even
// pace: too fast tears it, too slow leaves it thick), cook it (watch it
// brown and take it off at golden: it keeps browning until you do; oil
// round its edge as it lifts), the toppings and fillings (tap the right
// ones), then the fold. An uttapam is poured thick and small, its onions go
// on before it cooks, it is turned once as its bubbles set (the moment to
// catch), and it is not folded.
//
// create(dish, opts) → a station (./kit.js's), its steps 'pour', 'spread',
//   'cook', 'toppings' (left out for a dish that takes none) and 'fold'.
// view() → { mix ('rice' | 'pesara' | 'rava', the batter's colour: as
//   ../../dosa/rules.js's BATTERS), batter (0–1, the ladle's share poured),
//   spread (0–1), radius (m), brown (0–1, golden [0.5, 0.7]), flipped,
//   oiled (its edge oiled), bubbles (0–1: an uttapam's, rising to setting),
//   toppings ([ids] over the top), filling (an id or null), folded (null,
//   'roll', 'triangle' or 'half') }.

import { TOPPINGS } from '../menu';
import { clamp01, station } from './kit';
import { chooseStep, circleStep, holdStep, pickStep, watchStep } from './steps';

export const FOLDS = [
  { id: 'roll', label: 'Roll it' },
  { id: 'triangle', label: 'Fold to a triangle' },
  { id: 'half', label: 'Fold in half' },
];

const SHELF = Object.values(TOPPINGS).map((t) => ({ id: t.id, label: t.name }));
const MIX = { pesarattu: 'pesara', mla_pesarattu: 'pesara', onion_rava_dosa: 'rava' };
// the widest it goes on the tawa, in metres
const REACH = { onion_uttapam: 0.11, pesarattu: 0.17, mla_pesarattu: 0.17 };

const POUR = [0.65, 0.8];
const POUR_RATE = 0.35; // of the ladle, a second
const BROWN_RATE = 0.13; // a second: golden from about 4 s to 5.4 s
const PACE = [0.5, 1.6]; // turns a second the batter spreads evenly at
const LIFT = [0.3, 0.46]; // the browning while a dosa's edge lifts (oil it then), or an uttapam's bubbles set (turn it)

export function create(dish) {
  const uttapam = !dish.fold;
  const reach = REACH[dish.id] ?? 0.19;
  const state = { batter: 0, spread: 0, brown: 0, flipped: false, oiled: false, picked: [], folded: null };

  const pour = holdStep({
    id: 'pour',
    label: 'Hold to pour the batter',
    hint: uttapam ? 'A thick pour, let go at the mark' : 'Let go at the mark',
    rate: POUR_RATE,
    target: POUR,
    get: (s) => s.batter,
    set: (s, k, v) => (s.batter = v),
    weight: 15,
    low: 'Too little batter',
    high: 'Too much batter',
  });
  const turns = uttapam ? 1.5 : 3;
  const spread = circleStep({
    id: 'spread',
    label: uttapam ? 'Circle to round it off' : 'Circle to spread it thin',
    hint: 'Round and round with the ladle',
    turns,
    onTurn: (s, n) => (s.spread = clamp01(n / turns)),
    pace: { band: PACE, fast: 'Torn: spread it slower', slow: 'Thick: spread it quicker' },
    weight: 15,
    low: 'Thick in the middle',
  });
  const cook = {
    ...watchStep({
      id: 'cook',
      label: 'Let it brown; take it off at golden',
      hint: 'It keeps browning until you stop it',
      get: (s) => s.brown,
      advance: (s, dt) => (s.brown = Math.min(1, s.brown + BROWN_RATE * (uttapam ? 0.85 : 1) * dt)),
      weight: 35,
      next: uttapam ? 'Lift it off' : 'Off the heat',
      moment: uttapam
        ? { id: 'flip', label: 'Turn it', window: LIFT, then: (s) => (s.flipped = true), early: 'Turned too soon', late: 'Turned too late', missed: 'Never turned' }
        : { id: 'oil', label: 'Oil the edge', window: LIFT, then: (s) => (s.oiled = true), early: 'Oiled too soon', late: 'Oiled too late', missed: 'Edge not oiled' },
    }),
    end: (s) => (s.flipped = uttapam),
  };
  const wants = [...(dish.extras ?? [])];
  const toppings =
    wants.length || dish.optional?.length
      ? pickStep({
          id: 'toppings',
          label: uttapam ? 'Tap the toppings onto the batter' : 'Tap the toppings and filling',
          hint: dish.optional?.length ? `${dish.optional.map((t) => TOPPINGS[t].name).join(', ')} if you like` : undefined,
          options: SHELF,
          want: wants,
          optional: dish.optional ?? [],
          get: (s) => s.picked,
          set: (s, v) => (s.picked = v),
          weight: 20,
        })
      : null;
  const fold = dish.fold ? chooseStep({ id: 'fold', label: 'Fold it', options: FOLDS, want: dish.fold, set: (s, v) => (s.folded = v), weight: 15, wrong: 'Wrong fold' }) : null;

  const steps = (uttapam ? [pour, spread, toppings, cook] : [pour, spread, cook, toppings, fold]).filter(Boolean);
  const view = (s) => {
    const fill = s.picked.find((t) => TOPPINGS[t]?.fill) ?? null;
    return {
      mix: MIX[dish.id] ?? 'rice',
      batter: s.batter,
      spread: s.spread,
      radius: s.batter ? reach * (0.3 + 0.7 * s.spread) * Math.sqrt(Math.min(1.4, Math.max(0.2, s.batter / 0.72))) : 0,
      brown: s.brown,
      flipped: s.flipped,
      oiled: s.oiled,
      bubbles: uttapam ? clamp01((s.brown - 0.05) / (LIFT[1] - 0.05)) : 0,
      toppings: s.picked.filter((t) => t !== fill),
      filling: fill,
      folded: s.folded,
    };
  };
  return station({ kind: 'tawa', dish, steps, state, view });
}
