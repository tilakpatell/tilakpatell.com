// V, flying: inside your ship, and back out behind it. Pure, tested (insideOf.test.js).
//
// Every playable character ship declares its interior capability, prompt labels,
// walkable stations/decks and whether it carries subsidiary craft in a launch bay.
// A ship big enough to stand up in is walked: the Falcon (34.75 m, two decks) and
// the RV coach (1.98 m standing headroom, aboard/rooms/rv.js) put you on your feet
// inside them (aboard/falconWalk.js); the Star Destroyer (1.6 km) takes you down to
// its command deck by turbolift (aboard/index.js and the dock), with its tactical
// hologram, bridge and ventral hangar bay; its `entry` is the bridge, where going
// aboard her by E, V or L is to land (the deck stays a station of hers). Single-seat
// and cramped craft (the X-wing and Rick’s space cruiser) open straight into their cockpits.
//
//   INSIDE: { [kind]: 'walk' | 'decks' | 'cockpit' }
//   SHIP_INTERIORS: { [kind]: { kind, name, crew, mode, hasCockpit, canWalk, canLaunch, prompts, stations, entry? } }
//   insideOf(kind) → 'walk' | 'decks' | 'cockpit' | null
//   interiorOf(kind) → SHIP_INTERIORS[kind] | null
//   stationsOf(kind) → readonly array of stations/views for that ship
//   entryOf(kind) → the station going aboard lands at (the Star Destroyer’s bridge), or null
//   canLaunchFrom(kind) → whether the ship can launch subsidiary craft or fighter wings
//   vPress({ kind, seat, aboard }) → 'out' | 'chase' | 'walk' | 'decks' | 'cockpit' | null
//   promptFor({ kind, seat, aboard }) → human-readable prompt label for V right now

const station = (id, label, mode, extra = {}) => Object.freeze({ id, label, mode, ...extra });

export const SHIP_INTERIORS = Object.freeze({
  falcon: Object.freeze({
    kind: 'falcon',
    name: 'Millennium Falcon',
    crew: 'Han and Chewie',
    mode: 'walk',
    hasCockpit: true,
    canWalk: true,
    canLaunch: false,
    prompts: Object.freeze({
      enter: 'Step inside the Falcon',
      cockpit: 'Pilot seat',
      exit: 'Back to flight',
    }),
    stations: Object.freeze([
      station('flight', 'Outside flight', 'chase'),
      station('cockpit', 'Pilot seat', 'cockpit'),
      station('walk-cockpit', 'Cockpit cabin', 'walk', { spot: 'seat', room: 'cockpit' }),
      station('hold', 'Main hold', 'walk', { spot: 'hold', room: 'hold' }),
      station('guns', 'Gun wells', 'walk', { spot: 'core', room: 'core' }),
    ]),
  }),
  destroyer: Object.freeze({
    kind: 'destroyer',
    name: 'Star Destroyer',
    crew: 'Vader and Piett',
    mode: 'decks',
    hasCockpit: false,
    canWalk: true,
    canLaunch: true,
    entry: 'bridge',
    prompts: Object.freeze({
      enter: 'Board the Star Destroyer bridge',
      cockpit: null,
      exit: 'Back to flight',
    }),
    stations: Object.freeze([
      station('flight', 'Outside flight', 'chase'),
      station('deck', 'Command deck', 'decks', { room: 'lift' }),
      station('holo', 'Tactical hologram', 'decks', { room: 'briefing' }),
      station('hangar', 'Hangar bay', 'lift', { liftStart: 'hangar' }),
      station('bridge', 'Command bridge', 'lift', { liftStart: 'bridge' }),
    ]),
  }),
  xwing: Object.freeze({
    kind: 'xwing',
    name: 'X-wing',
    crew: 'Luke and Artoo',
    mode: 'cockpit',
    hasCockpit: true,
    canWalk: false,
    canLaunch: false,
    prompts: Object.freeze({
      enter: 'Cockpit view',
      cockpit: 'Pilot seat',
      exit: 'Back to flight',
    }),
    stations: Object.freeze([
      station('flight', 'Outside flight', 'chase'),
      station('cockpit', 'Pilot seat', 'cockpit'),
    ]),
  }),
  cruiser: Object.freeze({
    kind: 'cruiser',
    name: 'Space cruiser',
    crew: 'Rick and Morty',
    mode: 'cockpit',
    hasCockpit: true,
    canWalk: false,
    canLaunch: false,
    prompts: Object.freeze({
      enter: 'Cockpit view',
      cockpit: 'Cockpit seat',
      exit: 'Back to flight',
    }),
    stations: Object.freeze([
      station('flight', 'Outside flight', 'chase'),
      station('cockpit', 'Cockpit seat', 'cockpit'),
    ]),
  }),
  rv: Object.freeze({
    kind: 'rv',
    name: 'The RV',
    crew: 'Walt and Jesse',
    mode: 'walk',
    hasCockpit: true,
    canWalk: true,
    canLaunch: false,
    prompts: Object.freeze({
      enter: 'Step inside the RV',
      cockpit: 'Driver’s seat',
      exit: 'Back to flight',
    }),
    stations: Object.freeze([
      station('flight', 'Outside flight', 'chase'),
      station('cockpit', 'Driver’s seat', 'cockpit'),
      station('cab', 'Cab', 'walk', { spot: 'seat', room: 'cab' }),
      station('saloon', 'Saloon and galley', 'walk', { spot: 'saloon', room: 'saloon' }),
      station('bedroom', 'Rear cabin', 'walk', { spot: 'bedroom', room: 'bedroom' }),
    ]),
  }),
});

export const INSIDE = Object.freeze(Object.fromEntries(Object.values(SHIP_INTERIORS).map((s) => [s.kind, s.mode])));

export const insideOf = (kind) => (typeof kind === 'string' && Object.hasOwn(INSIDE, kind) ? INSIDE[kind] : null);

export const interiorOf = (kind) => (typeof kind === 'string' && Object.hasOwn(SHIP_INTERIORS, kind) ? SHIP_INTERIORS[kind] : null);

export const stationsOf = (kind) => interiorOf(kind)?.stations ?? [];

export const entryOf = (kind) => {
  const info = interiorOf(kind);
  return (info?.entry && info.stations.find((s) => s.id === info.entry)) || null;
};

export const canLaunchFrom = (kind) => Boolean(interiorOf(kind)?.canLaunch);

export function vPress({ kind, seat = 'chase', aboard = false } = {}) {
  if (aboard) return 'out';
  const inside = insideOf(kind);
  if (!inside) return null;
  if (seat === 'cockpit') return 'chase';
  return inside;
}

// the words V's chip says, by what it would do
export const V_WORDS = Object.freeze({
  walk: 'Go inside',
  decks: 'Go below',
  cockpit: 'Cockpit',
  chase: 'Chase view',
  out: 'Back outside',
});

export function promptFor({ kind, seat = 'chase', aboard = false } = {}) {
  const action = vPress({ kind, seat, aboard });
  if (!action) return null;
  const info = interiorOf(kind);
  if (!info) return V_WORDS[action] ?? null;
  if (action === 'out' || action === 'chase') return info.prompts.exit;
  return info.prompts.enter;
}
