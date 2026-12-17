// What the capital ship says back: each refusal's reason (lib/capital's `why`) in the station's own
// words, for a console or a prompt. Restrained: a few words, sentence case, no blame.

export const WHY = Object.freeze({
  station: 'Not at this station',
  away: 'You are out: the officer has the ship',
  type: 'No such order',
  out: 'Out of action',
  empty: 'No fighter ready',
  hangar: 'Hangar out of action',
  docked: 'The fighter is in its bay',
  far: 'Come in under the bay',
  wide: 'Wide of the bay',
  fast: 'Too fast for the bay',
  angle: 'Climb into the bay from below',
  battery: 'No such battery',
  reload: 'Reloading',
  heat: 'Overheated: let it cool',
  arc: 'Outside this battery’s arc',
  size: 'Point-defence fires on fighters only',
  target: 'No target',
  parts: 'No gun of its own left to lay on',
  cooldown: 'Not ready yet',
  bridge: 'Bridge out of action',
  sensors: 'Sensors out of action',
  tractor: 'Tractor out of action',
  ion: 'No ion gun working',
  heavy: 'Too few heavy guns bear: bring the target onto a beam',
  hover: 'Hold the ship still over a world first',
  unknown: 'No such attack',
});

export const whyWords = (why) => (why ? WHY[why] ?? 'Order refused' : '');

// who has the ship, from its bay (lib/capital/hangar.js's commandOf) and its last order
export const connWords = (command, last) => (command === 'ship' ? 'The officer has the ship' : last?.by === 'officer' ? 'The officer has the helm' : 'You have the helm');
