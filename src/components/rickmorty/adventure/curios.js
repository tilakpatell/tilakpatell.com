// The curios (P13's last part, lane R5): thirty oddities of the site's own
// invention, hidden through C-137, the places through its portal and the
// Citadel, and kept on Rick's bench in the garage once found. Each is a
// Meshy model of its own design (public/models/c137/rm/curio<id>.glb, made by
// scripts/meshy-rm-local.mjs's curios), with a name and a line of its own.
//
// What's found is kept under `tp-rm-curios` (version 1, on the runtime's
// saves): their ids, in the order found. Pure: no React, no three.
//
// CURIOS [{ id, world: 'c137' | 'portal' | 'citadel', name, says, model }];
// curioById(id); createCurios({ saves }) → { found, has(id), find(id) →
//   true the first time, on(fn) → off }

export const CURIOS_KEY = 'tp-rm-curios';

const c = (world, id, name, says) => ({ id, world, name, says, model: `/models/c137/rm/curio${id}.glb` });

export const CURIOS = Object.freeze([
  c('c137', 'barometer', 'A barometer for Tuesdays', 'It forecasts one day of the week, very accurately.'),
  c('c137', 'thunder', 'Bottled thunder', 'Don’t take the cork out indoors.'),
  c('c137', 'owl', 'The three-eyed owl', 'Porcelain. It sees slightly more than it should.'),
  c('c137', 'snail', 'A clockwork snail', 'Wind it up and it gets there eventually.'),
  c('c137', 'teacup', 'The upward teacup', 'The tea pours up. Drinking it is your problem.'),
  c('c137', 'crane', 'A map, half a crane', 'It keeps folding itself. It hasn’t decided what into.'),
  c('c137', 'lunchbox', 'The humming lunchbox', 'Hums a lullaby whenever it’s shut. Sandwiches sleep well.'),
  c('c137', 'gnome', 'A gnome with a dish', 'Picks up three channels and the neighbour’s thoughts.'),
  c('c137', 'egglamp', 'The pickled-egg lamp', 'Gives a warm, faintly vinegary light.'),
  c('c137', 'marble', 'A storm in a marble', 'Rains on the inside. Keep it off the carpet anyway.'),
  c('portal', 'shell', 'The whispering shell', 'Hold it to your ear: it reads out coordinates, mostly wrong.'),
  c('portal', 'candle', 'A cold candle', 'Burns blue and leaves frost on the wick.'),
  c('portal', 'cube', 'The seven-faced cube', 'Knitted. Count the faces twice and get two answers.'),
  c('portal', 'hourglass', 'A sideways hourglass', 'The sand runs sideways, so time goes nowhere in particular.'),
  c('portal', 'compass', 'The four-needle compass', 'Every needle is sure. They disagree.'),
  c('portal', 'fish', 'A fish with legs', 'Carved, painted and, on quiet nights, wandering.'),
  c('portal', 'globe', 'An upside-down city', 'Shake it and the snow falls up onto the rooftops.'),
  c('portal', 'slipper', 'A centipede’s slipper', 'Glass, with forty toe pockets. The other forty went missing.'),
  c('portal', 'trumpet', 'The knotted trumpet', 'Plays one note, the same one, however you blow.'),
  c('portal', 'pebble', 'A pebble with a door', 'Someone lives in there. They don’t answer.'),
  c('portal', 'feather', 'A copper feather', 'From a bird nobody wants to meet.'),
  c('portal', 'robot', 'The backwards robot', 'Wind it up and it walks home.'),
  c('citadel', 'spoon', 'A parade spoon', 'A souvenir of a parade nobody remembers going to.'),
  c('citadel', 'stamp', 'The probably stamp', 'Stamps everything “approved, probably”.'),
  c('citadel', 'tag', 'A tag for nothing', 'Lost property. Whatever was lost, it’s still lost.'),
  c('citadel', 'capsule', 'A moon in a capsule', 'Fifty credits from a machine on the concourse. The tide in the toilets has been strange since.'),
  c('citadel', 'bell', 'The double desk bell', 'Rings twice, so someone comes twice.'),
  c('citadel', 'lanyard', 'A pass for floor minus nine', 'The lifts don’t go there. The pass insists.'),
  c('citadel', 'queue', 'A queue under glass', 'The tiny people have been waiting a very long time.'),
  c('citadel', 'key', 'The not-this-door key', 'It opens every door but the one you need.'),
]);

const BY_ID = new Map(CURIOS.map((k) => [k.id, k]));
export const curioById = (id) => BY_ID.get(id) ?? null;

export function createCurios({ saves = null } = {}) {
  saves?.register({ key: CURIOS_KEY, version: 1 });
  const stored = saves?.get(CURIOS_KEY, null);
  const found = Array.isArray(stored) ? [...new Set(stored.filter((id) => BY_ID.has(id)))] : [];
  const fns = new Set();
  return {
    get found() {
      return [...found];
    },
    has: (id) => found.includes(id),
    find(id) {
      if (!BY_ID.has(id) || found.includes(id)) return false;
      found.push(id);
      saves?.set(CURIOS_KEY, [...found]);
      [...fns].forEach((fn) => fn());
      return true;
    },
    on(fn) {
      fns.add(fn);
      return () => fns.delete(fn);
    },
  };
}
