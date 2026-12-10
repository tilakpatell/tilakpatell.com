// One meter for a place's game, whichever kind it runs (./power.js,
// ./deal.js, ./freeze.js, ./find.js, ./sequence.js, ./climb.js, ./hold.js): the stage (../dimensions/stage.js) answers its
// `meter` action with the running kind's readout, RmWorld writes it into
// one HUD cluster through refs, and RmHud names that cluster by the place's
// kind. A place runs one kind at most. Pure and import-free.
//
//   KINDS          the kinds a place may run, by their place() key
//   kindOf(d)      the kind a destination runs, or null
//   METER          each kind's cluster: its title (the cluster's label) and its word for the bar
//                  (and the street's stone, `skip`, and its Mega Seed rush, `seeds`)
//   meterOf(d)     a destination's meter: its kind's, with the place's own `meter`
//                  ({ title, label, icon }) over it, as { kind, title, label, icon? }; or null
//   METER_OFF      the readout when no game runs

export const KINDS = ['power', 'deal', 'freeze', 'find', 'sequence', 'climb', 'hold'];

export const kindOf = (d) => KINDS.find((k) => d?.[k]) ?? null;

export const METER = Object.freeze({
  power: { title: 'The world’s charge', label: 'Charge' },
  deal: { title: 'The deal', label: 'Looks' },
  freeze: { title: 'Who’s looking', label: 'Eyes' },
  find: { title: 'Pick-up time', label: 'Time' },
  sequence: { title: 'Going live', label: 'Time' },
  climb: { title: 'Up the beanstalk', label: 'Height' },
  hold: { title: 'The ring', label: 'Held' },
  // (not a place's: the street's stone at the park's pond, ../town/skip.js,
  // its Mega Seed rush, ../town/seeds.js, and Szechuan Palace's sauce rush,
  // ../town/sauce.js, whose readouts name them by `kind`)
  skip: { title: 'The throw', label: 'Power' },
  seeds: { title: 'Mega Seed rush', label: 'Time' },
  sauce: { title: 'The Szechuan sauce rush', label: 'Time' },
});

export function meterOf(d) {
  const kind = kindOf(d);
  return kind && { kind, ...METER[kind], ...d[kind].meter };
}

export const METER_OFF = Object.freeze({ on: false, vitals: null, line: '' });
