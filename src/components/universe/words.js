// The universe map's rows of the glossary (src/lib/words.js has the site's):
// what the map is, its places, its drives and its verbs, written once so the
// panel, the nav map, the scene's prompts and the guide say the same thing.
// System text is plain; the crews keep their own words (crews.js).

import { keyLegend } from '../../lib/input/caps';
import { moneyName, priced } from '../../lib/money';

// What the map is, in one sentence, as the panel says it. The start choice,
// the guide's entry (guide/abouts.js) and the tour's briefs say the same in
// their own words; when one is next rewritten, it should read this.
export const ABOUT = 'the stations orbiting Earth are my pages, and the planets out in deep space are worlds I love';

// The first minute (arrival/): the line a new pilot reads as they arrive in
// the Core, parked at the home system's edge facing its stations
// (arrival/parks.js), and a returning pilot's as they come back where they
// left off; and the supergiant charted on arrival, by name.
export const ARRIVAL_WORDS = {
  giant: 'Tempest', // (the arrival's supergiant: expanse/gen/arrivalGiant.js's row says the same)
  here: 'My pages orbit Earth in the home system. Find Tempest on the map.',
  back: (name) => (name ? `Back where you left off: ${name}` : 'Back where you left off'),
};

// The map's loading page (UniverseLoading.jsx, loadingWhere.js): what it
// charts, the line over it saying where the ship is bound, and the tag on the
// chart's mark for it.
export const LOADING_WORDS = {
  universe: 'Charting the universe',
  pocket: (name) => `Charting ${name}`,
  pocketKicker: 'Pocket universe',
  arrive: 'Arriving at the home system',
  back: ARRIVAL_WORDS.back,
  bound: (name) => (name ? `Bound for ${name}` : 'Bound for deep space'),
  out: (n) => `${n} sector${n === 1 ? '' : 's'} out`,
  centre: { universe: 'Home system' },
  tags: { arrive: 'You arrive', resume: 'Your ship', bound: 'Destination' },
};

// The nav map, its views, and the way back from it to the 3D scene.
export const NAV = {
  name: 'Nav map',
  kicker: 'Nav map · everywhere there is to go',
  view: 'Nav map view', // the chart's group, for a screen reader
  back: 'Universe view', // the button that closes it
  out: 'Out to the universe', // from a star system or the Curve back to the whole chart
  mode: 'Show the places as', // a phone's two ways to see them
  list: 'List',
  chart: 'Chart',
  tap: 'Tap a region to explore it, or select a place to plot a course. Use the list to find places by name.',
  // the one press that takes a pilot far out back to the Core: always the jump
  home: 'Fly home',
  homeTitle: 'Jump back to the home system',
  homeWait: (s) => `Jumping home in ${s} s`, // (pressed while the jump charges)
  homeJammed: 'Jumping home once you’ve shaken off the hunters', // (pressed while hunters jam it: JAMMED)
};

// The way home out of a pocket of space (the Curve, reached by portal): the
// flight HUD's mark and U, as the galaxy's gate home has them.
export const WAY_HOME = {
  name: 'Home',
  label: 'The portal home · back to the universe',
};

// The flight round every stop, nearest first (not "the tour": that is the
// site's own tour of its pages).
export const FLY_PAST = {
  name: 'Fly past everything',
  short: 'Fly past',
  // (the way out's cap, which cannot be changed: lib/input/caps.js)
  title: `Fly past everything: every stop, nearest first (${keyLegend('Escape')} to stop)`,
  pill: (n, of, next) => `Flying past everything · ${n} of ${of}${next ? ` · next: ${next}` : ''}`,
};

// Hunters holding the jump down, said the same way on the HUD and the chart.
export const JAMMED = {
  long: 'Hunters are jamming the jump. Shake them off first.',
  short: 'Jump: jammed by hunters',
};

// The jump's charge, in the drive picker and the scene's note.
export const jumpState = (ready, wait) => (ready ? 'Jump: ready' : `Jump: charging, ${Math.ceil(wait)} s`);

// No ship yet: the one way to say how to get one.
export const PICK_A_SHIP = 'Pick a ship to fly out to it.';

// The crew's ships by name, as the scene says them on foot: the parked ship's
// label, and the prompt to get back in.
export const SHIP_NAMES = { rv: 'The RV', cruiser: 'The cruiser', xwing: 'The X-wing', falcon: 'The Falcon', destroyer: 'The Star Destroyer' };

// flying through a planet's rings (ringScene.js): its line on the HUD
export const RING_WORDS = {
  through: (name) => (name ? `Through the rings of ${name}` : 'Through the rings'),
  strings: 'Through the strings: the sitar rings out',
};

// Landing: E's run in at a planet (slowly down into its air, or in too fast
// for one), flying into a planet's air too fast, and the generated planets
// that won't take you (a giant has no ground; nothing in a pocket universe
// lands), then on the planet flight's page, climbing out of the air and
// finding somewhere flat to set down.
export const LAND_WORDS = {
  approach: (name) => `Taking the ship down into ${name}`,
  plunge: (name) => `Too fast to land: going into ${name} hard`,
  hot: (name) => `Too fast to fly into ${name}: ease off the boost`,
  gas: (name) => `${name} is a gas giant: there’s no ground under its clouds to come down on.`,
  pocket: 'Nothing lands in a pocket universe. Its planets are there to look at.',
  leaving: (name) => `Leaving ${name}’s air`,
  rough: 'Too rough to set down here. Find flatter ground.',
};

// On foot: the prompts to set the ship down, get out, get back in and take
// off, the way back to the parked ship (its name, from SHIP_NAMES, and how
// far), and the touch stick's name while it walks.
export const FOOT_WORDS = {
  land: 'Land',
  out: 'Get out',
  in: (ship) => `Get back in ${ship?.replace(/^The /, 'the ') ?? 'the ship'}`,
  takeoff: 'Take off',
  back: (ship, m) => `${ship ?? 'The ship'} · ${m}`,
  walk: 'Walk',
  harvest: 'Harvest', // (a generated planet's resources into the hold: useGroundHarvest)
  // (the planet flight's walk: the other one of the crew, and the portal gun in the hand)
  swap: (name) => `Play ${name}`,
  fire: 'Fire the portal gun',
};

// Docking into a station's bay (places/dockScene.js): E at a station you're
// parked by, the lift down and up, walking its rooms, and the way out
// A docked station's counter (places/StallDialog.jsx): its purse, and the hands' keys at its foot
// (a key cap and what it does; none on a touch screen)
export const COUNTER = Object.freeze({
  money: 'Money',
  hold: 'Hold',
  holdOf: (used, room) => `${used} / ${room}`,
  keys: Object.freeze({
    keys: [['Tab', 'along'], ['Enter', 'press'], ['Esc', 'leave']],
    pad: [['D-pad', 'along'], ['A', 'press'], ['B', 'leave']],
  }),
});

// your own ship's decks (aboard/): down from the bridge by turbolift, and back up to it
export const ABOARD_WORDS = {
  below: 'Go below',
  wait: 'The turbolift is coming',
  down: (ship) => `Turbolift · ${ship}`,
  ready: 'Making the deck ready',
  up: 'Turbolift · the bridge',
  bridge: 'Take the turbolift to the bridge',
  failed: 'The turbolift is out: back to the bridge',
};
export const DOCK_WORDS = {
  dock: (station) => `Dock · ${station}`,
  docking: (station) => `Docking · ${station}`,
  wait: 'The berth is opening',
  // (a lift's ride in and back out, by which way it goes: dockStates.js's liftGoes)
  down: (station) => `Going down · ${station}`,
  upTo: (station) => `Going up · ${station}`,
  ready: 'Making the station ready',
  up: 'Going up',
  downOut: 'Going down',
  failed: 'The berth closed: back out you go',
  leave: 'Leave the station',
  // (walking it: a stall's or the exchange's, places/spots.js's sign)
  trade: (sign) => `Trade · ${sign}`,
  // (any spot's, by its kind: a stall and the board trade, the services each their own word)
  at: (kind, sign) => `${SPOT_VERB[kind] ?? SPOT_VERB.stall} · ${sign}`,
  // (a service's dialog with nothing in it this hour: the job board's, the workshop's)
  noJobs: 'Nothing posted this hour. Check back later.',
  noWork: 'Nothing to work on here: no recipes, no wear, nothing to cover.',
};
// A home station's two acts, the same words wherever they are offered (the arriving design, J2): going in, and the
// page itself (dockAct.js)
export const STATION_ACTS = { dock: 'Dock', page: 'Open the page', fly: (name) => `Fly to ${name}` };
// Landing at a home station (places/homeBays.js): its bay's line, the two ways as the ship runs in, an
// exhibit's line and the screen's, walking in; the pill that takes you to the screen from anywhere inside
export const HOME_WORDS = {
  land: () => STATION_ACTS.dock, // (one act, one name, alone at the park: the arrival's line has said where; the card's button is “Dock” too)
  landing: (station) => `Landing · ${station}`,
  ask: 'How do you go in?',
  walk: 'Walk the station',
  page: 'Straight to the page',
  switch: 'switch',
  read: (title) => `Read · ${title}`,
  // things to do inside (places/homeDo.js): E at a thing to use, the HUD’s chip and list, a toast as one is done
  usable: (verb, sign) => `${verb} · ${sign}`,
  todo: 'Things to do',
  todoAt: (station) => `Things to do · ${station}`,
  todoCount: (done, all) => `${done}/${all}`,
  done: (name) => `Done · ${name}`,
  doneAll: (station) => `Everything done · ${station}`,
  talk: (name) => `Talk · ${name}`,
  open: (page) => `Open the ${page} page`,
  going: (page) => `To the ${page} screen`,
  into: (page) => `Into the ${page} page`,
  // its bay's doors and air, as the ship comes in and goes out (places/BayFilm.jsx, dockStates.js's bayAt)
  bay: (station) => `${station} · Landing bay`,
  // (its last step in is the deck lift taking the ship up into the station, seen from the bay: bayFx.js's hoist)
  stage: { shutting: 'Bay doors closing', pressurising: 'Pressurising', pressurised: 'Pressurised · Lift up', venting: 'Depressurising', opening: 'Bay doors opening', open: 'Clear to launch' },
  steps: { in: ['Doors', 'Air', 'Lift'], out: ['Air', 'Doors', 'Clear'] },
  // (how it came in, past the cruise: bayEntry.js's fast and hot; and out between doors still opening, its burst)
  rough: { fast: 'Hard landing · Retros on the deck', hot: 'Crash landing · Hull on the deck', burst: 'Through the doors · Full burn' },
  air: 'Bay pressure',
  kpa: (n) => `${n} kPa`,
};
const SPOT_VERB = { stall: 'Trade', board: 'Trade', bench: 'Work', jobs: 'Find work', bar: 'Talk', yard: 'Refit' };

// Haggling at a station's stall (places/MarketTab.jsx at a stall, market/haggle.js): the press, who
// the vendor is by their kind and the station's family, and what they say to a counter: its price, a
// price they won't move, the last of it, and walking away. Our own lines, in the manner of the
// research's scenes (a stall-keeper's patter, a clerk's rules, a Toydarian dealer who wants only
// money, Pawn Shop Planet's clerk), never quoted.
const VENDOR = {
  stall: { own: 'The stall-keeper', rm: 'The stall-keeper', sw: 'The stall-keeper' },
  clerk: { own: 'The port clerk', rm: 'The Federation clerk', sw: 'The Imperial clerk' },
  junk: { own: 'The dealer', rm: 'The dealer', sw: 'The Toydarian' },
  pawn: { own: 'The pawn clerk', rm: 'The pawn clerk', sw: 'The pawn clerk' },
};
const HAGGLE_LINES = {
  stall: {
    counter: [(p) => `Call it ${priced(p)}, then.`, (p) => `${priced(p)}. You drive a hard bargain.`, (p) => `${priced(p)}, and that’s me at cost.`],
    none: 'That’s the price, friend.',
    feared: 'I know your ship. Full price.',
    gone: 'Enough haggling. The price is the price.',
  },
  clerk: {
    counter: [],
    none: 'The tariff is fixed. No exceptions.',
    feared: 'The tariff is fixed. No exceptions.',
    gone: 'The tariff is fixed. No exceptions.',
  },
  junk: {
    counter: [(p) => `Bah! ${priced(p)}, and only because I like your face.`, (p) => `${priced(p)}! You think I’m made of money?`, (p) => `${priced(p)}. Last offer. Coin on the counter.`],
    none: 'Talk is cheap. Money isn’t.',
    feared: 'Money first, then we talk. Full price.',
    gone: 'No! No more talk. You pay, or you go!',
  },
  pawn: {
    counter: [(p) => `${priced(p)}, and I’m doing you a favour.`, (p) => `${priced(p)}. It’s half broken anyway.`, (p) => `${priced(p)}. Final. I have other customers.`],
    none: 'Take it or leave it.',
    feared: 'Full price. I’ve seen what you do to people.',
    gone: 'Get out of my shop. Come back next hour.',
  },
};
export const HAGGLE = {
  press: 'Haggle',
  // (a screen reader's name for the press, with the good)
  label: (good) => `Haggle over ${good}`,
  who: (kind, family) => VENDOR[kind]?.[family] ?? VENDOR.stall.own,
  // (a counter's answer: the kth's line with the price it came to, or why there's nothing to be had)
  said: (kind, family, { k, price, gone, moved, feared }) => {
    const l = HAGGLE_LINES[kind] ?? HAGGLE_LINES.stall;
    const line = gone ? l.gone : !moved ? (feared ? l.feared : l.none) : l.counter.length ? l.counter[Math.max(1, Math.min(l.counter.length, k)) - 1](price) : l.none;
    return `${HAGGLE.who(kind, family)}: “${line}”`;
  },
};

// A station's bartender (places/BarTalk.jsx, places/barTalk.js): who keeps the
// bar by the station's family, and what they tell you, a tip (the best price a
// station you've docked at pays for a good) and where a good is wanted, or
// that they've heard nothing. Our own lines, a voice a family: the universe's
// own plain, the Rick and Morty bar's bored of everything, the cantina's
// keeper keeping out of it; never quoted.
const BARKEEP = { own: 'The barkeep', rm: 'The bartender', sw: 'The cantina keeper' };
const away = (d, pocket) => (pocket ? 'out past the rift' : d === 0 ? 'right here in this sector' : d === 1 ? 'a sector out' : `${d} sectors out`);
const BAR_LINES = {
  own: {
    tip: ({ label, price, good, d, pocket }) => `Word is ${label} pays ${price} for ${good}, ${away(d, pocket)}.`,
    want: ({ area, good, d }) => `${area} can’t get enough ${good}, ${away(d)}.`,
    none: 'Quiet lately. Nothing I’d fly for.',
  },
  rm: {
    tip: ({ label, price, good, d, pocket }) => `Some guy says ${label} pays ${price} for ${good}, ${away(d, pocket)}. He also says he invented soup, so.`,
    want: ({ area, good, d }) => `${area}’s buying ${good} like the universe ends Tuesday, ${away(d)}.`,
    none: 'Nothing. Everyone’s heard everything. Drink?',
  },
  sw: {
    tip: ({ label, price, good, d, pocket }) => `A spacer in the back says ${label} pays ${price} for ${good}, ${away(d, pocket)}. You didn’t hear it here.`,
    want: ({ area, good, d }) => `${area} pays well for ${good}, ${away(d)}. Ask no questions there.`,
    none: 'Nothing worth the fuel. Drink up or move along.',
  },
};
export const BAR = {
  who: (family) => BARKEEP[family] ?? BARKEEP.own,
  // (barTalk.js's tip and want, each a line, or the one line that there's nothing; each with `name`,
  // its good's name for a few, lower case)
  lines: (family, { tip = null, want = null } = {}) => {
    const l = BAR_LINES[family] ?? BAR_LINES.own;
    const out = [];
    if (tip) out.push(l.tip({ label: tip.label, price: priced(tip.sell), good: tip.name, d: tip.d, pocket: tip.pocket }));
    if (want) out.push(l.want({ area: want.area, good: want.name, d: want.d }));
    return out.length ? out : [l.none];
  },
};

// A Rick and Morty sector planet's way in and out, as its card and the nav
// map say it: a whole world (universes.js's `big`) is the cruiser's to land
// on, the rest are walked into (the guide's planet page says the same).
export const moonWay = (moon) =>
  moon.big
    ? 'It’s a whole world: the cruiser sets down and you climb out as Rick, Morty beside you; take off again and you’re back out in space.'
    : 'Land on it and you’re straight into it, on foot as Morty, with something to do there; its own portal brings you back out to space.';

// A generated place's card (places/cards.js): what each star, planet, moon,
// station and thing out in the endless universe is called, the line about it,
// its facts and its buttons, and the card a link shows before the scene has
// found the place, or with no scene to find it.
const count = (n, word) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : `no ${word}s`);
// Lane 4a's things in space: what E does there, and what's said when it does.
const LORE = [
  'The signs say the stars here were moved, once, by hand.',
  'A map, cut in stone, of a sky that hasn’t been seen for a million years.',
  'Names, thousands of them, and the last one left unfinished.',
  'A warning, repeated in seven scripts: do not wake the deep one.',
  'A count of days that stops at the day this slab was set here.',
  'Instructions for building a gate. Half the stone is missing.',
  'A poem about the cold between the galaxies. It rhymes in no tongue you know.',
  'The same face, over and over, smaller each time.',
  'A record of a trade: one star for one song.',
  'A list of worlds. Three of them are ones you’ve been to.',
  'A promise to come back. It’s signed with a handprint of six fingers.',
  'Nothing but a spiral, worn smooth by hands.',
];
export const THINGS = {
  verb: { mine: 'Mine', salvage: 'Salvage', scan: 'Scan', follow: 'Follow the signal', hail: 'Hail', survey: 'Survey', probe: 'Probe the anomaly', search: 'Search the moon', harvest: 'Harvest' },
  surveyed: (name, facts) => `Surveyed ${name}. ${facts.join(' · ')}.`,
  probed: (name, id) => `${name}: ${{ gravity: 'the probe falls up and comes back heavier', timeslip: 'the probe comes back a day older than it left', mirror: 'the probe sends back pictures of a planet that isn’t here', song: 'the probe records the ground singing, the same twelve notes', ghostlight: 'the probe follows the lights and they follow it back' }[id]}. The readings are worth something.`,
  searched: (name, kind) => `${name}: ${{ cache: 'a cache, sealed and still full', wreck: 'a wreck under the dust, its logs intact', signal: 'the signal’s source, a beacon older than anyone’s maps', machine: 'a machine, still running, that stops when you land' }[kind]}.`,
  hazard: (name, h) => `Low over ${name}: ${PLACE.danger(h.id, h.level).toLowerCase()}. The shields are taking it.`,
  braved: (name) => `You rode out ${name}’s worst. The readings are worth something.`,
  // (cap: the key the player holds, the last used: E on the keys, a pad's X; null on a touch screen, where the
  // line is said as a note no finger can press, and the prompt that follows is itself the button: no key named)
  prompt: (verb, name, grade = null, cap = 'E') => `${cap ? `${cap}: ` : ''}${THINGS.verb[verb]} · ${name}${THINGS.graded(grade)}`,
  // a field's ore grade (market/yields.js's gradeOf), after its name in the prompt and the scan's readout; nothing for common
  grade: { lean: 'lean', rich: 'rich' },
  graded: (grade) => (THINGS.grade[grade] ? ` · ${THINGS.grade[grade]}` : ''),
  richField: 'Rich asteroid field', // (a scanned rich field's kind on the nav map, its mark and its card: cargo/richFields.js)
  richRock: 'Rich asteroid', // (a rich lone rock the scan listed, the same on the nav map: cargo/richFields.js)
  did: ({ verb, pay, lore, leads, trap, name }) => {
    if (verb === 'mine') return pay ? 'Ore aboard. Worth something at any station.' : 'You’ve taken all this field will give for now.';
    if (verb === 'salvage') return !pay ? `Nothing left worth taking from ${name}.` : trap ? `Salvaged ${name}. Something on it has woken up.` : `Salvaged ${name}.`;
    if (verb === 'scan') return lore !== undefined ? LORE[lore % LORE.length] : pay ? `Scanned ${name}: the logs are worth something.` : `Already scanned ${name}.`;
    if (verb === 'follow') return leads === 'distress' ? 'A distress call. Somebody out here needs help.' : 'A signal with coordinates in it. Something’s hidden out there.';
    return `${name} answers your hail.`;
  },
  // (a mined-out moon's workings, salvaged: things/index.js)
  workings: (moon) => `${moon}’s workings`,
  tail: 'Through the comet’s tail: ice samples aboard.',
  beam: (kind) => (kind === 'magnetar' ? 'A magnetar’s beam: your screens scramble.' : 'A pulsar’s beam sweeps over you: your screens scramble.'),
  jet: 'Inside a quasar’s jet: the shields are burning off.',
  thrown: (key) => `Through the wormhole. You’re in ${key}, a long way from where you were.`,
  farSide: (name, n) => `Out of the far side: ${name} has thrown you clear, ${n} ${n === 1 ? 'sector' : 'sectors'} from where you fell in`,
  spatOut: 'Thrown back out, the hull in pieces',
};

// the events out in the generated universe (director.js, events/): the
// HUD's notes, and every event's name (`name`: what the registry lists and
// the map shows, one for each of the director's thirty)
export const EVENT = {
  stranded: 'A distress beacon: someone’s stranded out there',
  saved: 'They’re safe: they’ll remember it',
  treasure: 'A signal: something worth finding',
  cache: 'A cache, and it’s yours',
  wormhole: 'A wormhole has opened: fly into it before it closes',
  thrown: (n) => `Thrown ${n} sectors from where you were`,
  // (cap: the Jump's key, J or a pad's; null on a touch screen, where the Jump button is named by its own label)
  trader: (who, where, cap = 'J') => `${who} has a deal at ${where}: ${cap ? `${cap} to go` : 'tap Jump to go'}`,
  noTrader: 'No trader out here: nobody to deal with, or no station near',
  waylaid: 'Pulled out of the jump: pirates',
  smuggler: 'The law’s after a runner: help either side',
  battle: (a, b) => `${a} and ${b} are fighting: pick a side`,
  picked: (who) => `You’re with ${who}`,
  derelict: 'The derelict’s powering up',
  storm: 'An ion storm front: your shields are draining',
  tidal: 'Caught in the pull: throttle up',
  noHole: 'No black hole near: nothing to pull you in',
  migration: 'A migration: give them room',
  salvage: 'Recovery tug. They’ve got an engine section under tow.',
  calibration: 'Station tender aligning the navigation buoy.',
  bloom: 'Something’s glowing out there',
  noRoom: 'No room for it here: too much in the way',
  name: {
    hunt: 'Hunters',
    destroyer: 'A capital ship',
    council: 'The Council of Ricks',
    roadblock: 'A DEA roadblock',
    distress: 'Someone in trouble',
    convoy: 'A convoy',
    comet: 'A comet',
    supernova: 'A supernova',
    flare: 'A solar flare',
    rift: 'A rift',
    leviathan: 'Leviathans',
    meteors: 'A meteor stream',
    bounty: 'A bounty hunter',
    remover: 'The Planet Remover',
    minefield: 'A minefield',
    escort: 'An escort',
    eclipse: 'An eclipse',
    waylay: 'Pirates',
    stranded: 'A distress beacon',
    battle: 'A battle',
    derelict: 'A derelict',
    wormhole: 'A wormhole',
    cometpass: 'A comet, close',
    stormfront: 'An ion storm front',
    bloom: 'A bloom',
    salvage: 'A salvage tow',
    calibration: 'A buoy calibration',
    trader: 'A trader',
    migration: 'A migration',
    tidal: 'A black hole’s pull',
    treasure: 'A signal',
    smuggler: 'A smuggler',
  },
};

// a long jump into generated space, in hops (explore/route.js): the HUD's note
export const HOPS = {
  going: (k, n, name) => `Hop ${k} of ${n}${name ? ` · ${name}` : ''}: past the hyperdrive’s range, it goes in hops.`,
  last: (k, n) => `Hop ${k} of ${n}: the last.`,
  stopped: 'Remaining hops cancelled.',
};
// the scan, charting and the data bank (explore/): the HUD's notes
export const EXPLORE = {
  charted: (id, n) => `Sector charted · ${id} · +${n} data`,
  loading: 'Scanner waiting for local charts',
  ore: (list) => `Ore: ${list}`, // (the fields in reach with ore left, explore/scan.js's ore)
  charging: (s) => `Scanner charging · ${Math.ceil(s)} s`,
  paid: (n) => `Exploration data sold · +${priced(n)}`,
};
// the ships' signatures and the cargo pod (signatures/): the HUD's notes
export const SIGNS = {
  portal: 'Portal gun: straight there.',
  lab: (name) => `The lab: one more ${name.toLowerCase()}.`,
  seized: (fine) => `Contraband found in the open and taken${fine ? `, and a fine of ${priced(fine)}` : ''}.`,
  // a patrol's scan in flight (signatures/'s patrolScan)
  patrolSeized: (fine) => `A patrol scanned the hold: contraband taken${fine ? `, and a fine of ${priced(fine)}` : ''}.`,
  patrolClean: 'A patrol scanned the hold and found nothing.',
  // (a pod taken back: the claim the insurer paid for it repaid, signatures/pod.js's settlePod)
  podTaken: (n, more, took = 0) => `Pod recovered: ${n} ${n === 1 ? 'unit' : 'units'}${more ? '; the hold’s full, the rest left in it' : ''}.${took > 0 ? ` The insurer took back ${priced(took)}.` : ''}`,
  // (after the respawn: where it is, and the way to it; in another space, said plainly with no way from here)
  // (cap: the key the prompt by the pod answers to, the scene's keyCap: E, a pad's X, or null on a touch screen, where
  // its line is itself the button)
  podLeft: (elsewhere = null, cap = 'E') => (elsewhere ? `Your hold’s in a pod in ${elsewhere}: go back there to take it.` : `Your hold went into a pod where you were shot down: Fly there from the Cargo tab, and ${cap ? `press ${cap}` : 'tap its line'} beside it.`),
  // (the prompt by the pod, within its reach: E, a pad's X or a tap takes it aboard)
  podPrompt: (n) => `Take the cargo pod aboard · ${n} ${n === 1 ? 'unit' : 'units'}`,
  // one of the ships after you, or in someone else's fight, taken by a black hole (wellFall.js)
  swallowed: (name) => `${name ? `The ${name}` : 'One of them'} went over the edge: the dark has it.`,
  // breaking free of a black hole's grip, by how (escape.js), and a jump fired in it straining first
  escaped: { narrow: 'Torn free of it. Just.', pole: 'Up over its pole and out along the jet.', disk: 'Slung round with its disk and out.', open: 'Out of its pull.' },
  strain: 'The hyperdrive’s fighting the well…',
};
// a docked station's market (places/MarketTab.jsx)
// (a sum in the money of the ship you fly: lib/money.js)
const credits = (n) => priced(n);
const POCKET_NAME = { curve: 'the Curve', starwars: 'the Star Wars galaxy', main: 'the universe' };
// a station you know only as the scan charted it (market/store.js's see: never docked at), said as such
export const charted = (label, seen = false) => (seen ? `${label ?? 'A station'} (charted)` : label);

// (an event's shock, MARKET.shockNews: the goods it's short of, and why; dearer there, not paid more for)
const SHOCK_GOODS = { war: 'war goods', trade: 'trade goods', electronics: 'electronics', raw: 'ore and ice' };
const SHOCK_WHY = { war: 'after the battle', trade: 'with the convoy lost', electronics: 'with the storm front through', raw: 'with the meteors about' };
export const MARKET = {
  title: 'Market',
  opening: 'The market’s opening…',
  type: (name) => `${name} station`,
  hold: (used, room) => `Hold ${used} / ${room}`,
  buy: (p) => `Buy · ${credits(p)}`,
  sell: (p) => `Sell · ${credits(p)}`,
  sellAll: 'Sell all',
  yoursDown: (pct, minutes) => `Down ${pct}% from your selling here · back to full in ~${minutes} min`,
  // (all of a family at once, market/trade.js's sellKind: a delivery's goods kept aboard)
  sellKind: (family, n, got) => `Sell all ${family.toLowerCase()} · ${n} · ${credits(got)}`,
  // (sold at the press's price: where that's not what the button quoted, the line says the price moved, trade.js's priceMoved)
  soldKind: (n, got, kept, moved = false) => `Sold ${n} ${n === 1 ? 'unit' : 'units'} for ${credits(got)}${moved ? '; the price moved' : ''}.${kept ? ` Kept ${kept} aboard for a delivery.` : ''}`,
  kinds: 'All at once',
  dump: 'Dump one',
  bought: (name, p, moved = false) => `Bought one ${name.toLowerCase()} for ${credits(p)}${moved ? '; the price moved' : ''}.`,
  sold: (n, name, got, moved = false) => `Sold ${n} ${name.toLowerCase()} for ${credits(got)}${moved ? '; the price moved' : ''}.`,
  dumped: (name) => `Dumped one ${name.toLowerCase()}.`,
  // a trader's hail (market/events.js's dealAt): the station it points you to pays well for one good a while
  deal: (name, minutes) => `They’re paying well for ${name.toLowerCase()} there, for ${minutes} minutes`,
  // the delivery contracts (market/contracts.js)
  jobs: 'Contracts',
  offer: (o, name) => `${o.n} ${name.toLowerCase()} to ${charted(o.toLabel, o.toSeen) ?? 'a station you know'}${o.toPocket ? `, in ${POCKET_NAME[o.toPocket] ?? 'another universe'}` : o.d === 0 ? ', this sector' : `, ${o.d} sector${o.d === 1 ? '' : 's'} off`}`,
  offerTerms: (o) => `Pays ${credits(o.pay)} in ${o.minutes} min · a ${credits(o.deposit)} deposit, back on delivery`,
  take: 'Take it',
  // what a station needs (market/stations.js), paid for at PRICE.need; and now and then an order for one (contracts.js's orderAt)
  wants: (k) => `Pays ${k}× for`,
  wanted: 'Wanted here',
  // (a far fight's shortage on a war good here, market/shortage.js: by how much and how long it has left)
  shortHere: (mul, min) => `Short here · ×${mul} · ${min} min`,
  // (an event's shock at the nearest station, market/events.js's EVENT_SHOCKS: its goods by their words' key)
  shockNews: (what, label, mul, min) => `${label ?? 'A station near'} is short of ${SHOCK_GOODS[what] ?? 'goods'} ${SHOCK_WHY[what] ?? 'after that'}: they cost ×${mul} there for ${min} min`,
  // (an event's shock on a good here: dearer to buy, never paid more for)
  dearHere: (mul, min) => `Dearer here · ×${mul} · ${min} min`,
  shortNews: (label, mul, min) => `${label ?? 'A station near'} is short of war goods while its fight burns: paid ×${mul} for ${min} min`,
  order: (o, name) => `Wanted here: ${o.n} ${name.toLowerCase()}, brought in ${o.minutes} min`,
  orderTerms: (o) => `Pays ${credits(o.pay)} on delivery · no deposit, nothing loaded: make or buy them`,
  // the orders at the stations you know, seen from afar (contracts.js's ordersKnown): the Cargo tab's panel
  orders: 'Orders at stations you know',
  ordersMore: (n) => `Show all ${n}`,
  ordersLess: 'Show fewer',
  orderFar: (label, o, name) => `${label ?? 'A station you know'} wants ${o.n} ${name.toLowerCase()} within ${o.minutes} min`,
  orderPays: (o, d) => `Pays ${credits(o.pay)} on delivery${Number.isFinite(d) ? (d === 0 ? ', this sector' : `, ${d} sector${d === 1 ? '' : 's'} off`) : ''}`,
  orderHave: (have, n, where) => (have >= n ? `All ${n} aboard` : `${have} of ${n} aboard${where ? ` · ${where}` : ''}`),
  orderGone: 'That order’s gone: the station’s posted another, or it’s taken.',
  tookOrderFar: (o, name, label) => `Taken on: bring ${o.n} ${name.toLowerCase()} to ${label ?? 'the station'} within ${o.minutes} minutes.`,
  tookOrder: (o, name) => `Taken on: bring ${o.n} ${name.toLowerCase()} here in ${o.minutes} minutes.`,
  flyThere: 'Fly there',
  // the hull's wear and its repair at a dock (ships/repairs.js)
  worn: (pct, slower) => `Hull ${pct}% worn: the shields come back ${slower}% slower`,
  repair: (p) => `Repair · ${credits(p)}`,
  repaired: (p) => `Repaired for ${credits(p)}: the hull’s sound again.`,
  // the hold insured at a dock (market/sinks.js)
  coverOff: (worth) => `The hold’s worth ${credits(worth)}, uninsured: shot down, there’s only the pod`,
  coverOn: (cover, worth) => (cover >= worth ? `Insured: half of ${credits(cover)} back if you’re shot down` : `Insured for ${credits(cover)} of ${credits(worth)}`),
  insure: (fee) => `Insure · ${credits(fee)}`,
  insured: (worth, fee) => `Insured ${credits(worth)} of goods for ${credits(fee)}.`,
  flyTo: (label) => `Fly to ${label ?? 'that station'}`,
  took: (o, name) => `Loaded: ${o.n} ${name.toLowerCase()}. Deliver to ${charted(o.toLabel, o.toSeen) ?? 'the station'} in ${o.minutes} minutes.`,
  onJob: (j, name, left) => `${j.n} ${name.toLowerCase()} to ${charted(j.toLabel, j.toSeen) ?? 'a station'} · ${left ? `${left} min left` : 'late'}`,
  deliver: (paid) => `Deliver · ${credits(paid)}`,
  delivered: (paid) => `Delivered: ${credits(paid)}, the deposit and the pay.`,
  // (short of money said in the ship's own, lib/money.js: Schmeckles in the cruiser, as its prices are)
  jobWhy: {
    shop: 'The market’s opening…',
    taken: 'You’ve taken that one already.',
    most: 'Three jobs at a time: deliver one first.',
    room: 'Not enough room in the hold.',
    get credits() {
      return `Not enough ${moneyName()} for the deposit.`;
    },
    short: 'The goods for it aren’t all aboard.',
  },
  // the trade log's tip under a good: the best a station you've docked at pays now (market/tips.js)
  tip: ({ sell, label, d, pocket, seen }) => `${credits(sell)} at ${charted(label, seen) ?? 'a station you know'}${pocket ? `, in ${POCKET_NAME[pocket] ?? 'another universe'}` : d === 0 ? ', this sector' : `, ${d} sector${d === 1 ? '' : 's'} off`}`,
  why: {
    shop: 'The market’s opening…',
    unsold: 'They don’t sell that here.',
    room: 'The hold’s full.',
    get credits() {
      return `Not enough ${moneyName()}.`;
    },
    none: 'Nothing of that to sell.',
    kept: 'All of that is kept aboard for a delivery.',
  },
  // the station's works (market/works.js): its refinery and its workshop
  works: 'Refinery and workshop',
  worksNone: 'Nothing aboard they can work here.',
  recipe: (ins, one) => `${ins} → 1 ${one.toLowerCase()}`,
  run: (k, fee) => `${k > 1 ? `Make ${k}` : 'Make one'} · ${credits(fee)}`,
  runAll: (k, fee) => `All ${k} · ${credits(fee)}`,
  recipeGain: (sells, frees) => `Sells for ${credits(sells)} here · ${frees > 0 ? `frees ${frees} unit${frees === 1 ? '' : 's'} of room a batch` : 'frees no room'}`,
  needsMore: (short) => `Needs ${short.map((x) => `${x.n} more ${x.name.toLowerCase()}`).join(' and ')}`,
  countOf: (name) => `How many ${name.toLowerCase()} to make`,
  fewer: 'One fewer',
  more: 'One more',
  ran: (k, out, paid) => `Made ${k} ${out.toLowerCase()}${paid ? ` for ${credits(paid)}` : ''}.`,
  worksWhy: {
    shop: 'The works are opening…',
    unrun: 'They don’t run that here.',
    goods: 'Not enough aboard for a batch.',
    get credits() {
      return `Not enough ${moneyName()} for the fee.`;
    },
  },
  makes: (names) => `Makes ${names.map((x) => x.toLowerCase()).join(', ')}`,
};

// a fight's aids, used from the Cargo tab (market/aids.js): what each does, and why it can't be used now
export const AIDS = {
  use: { cells: (n) => `Use one · +${n} shield`, ammo: 'Use one · refill the heavy rack' },
  done: { cells: (pct) => `Shield cell spent: the shields at ${pct}%.`, ammo: (n) => `Ammo pack spent: the heavy rack’s full again, ${n} rounds.` },
  why: {
    unknown: 'That isn’t a thing to use.',
    foot: 'Back in the ship first: it’s the ship’s.',
    crashed: 'Not while the ship’s wrecked.',
    diving: 'Not going down into a world.',
    spooling: 'Not while the jump spools up.',
    docked: 'Docked, the shields come back by themselves: keep the cell for a fight.',
    full: 'Already full.',
    noheavy: 'No heavy weapon fitted to load.',
    map: 'Only flying, out in space.',
    none: 'None aboard.',
  },
};

// the Cargo tab's hold (menu/CargoTab.jsx; market/manifest.js's rows)
export const CARGO_TAB = {
  empty: 'Nothing in the hold. What you mine, salvage and buy to trade is kept here, and a station’s works make it into more.',
  tradeHere: (name) => `Trade here · ${name ?? 'this station'}`,
  worth: (n) => `worth ${credits(n)}`,
  fill: (used, room) => `${used} of ${room} units of room used`,
  base: (n) => `${credits(n)} a unit`,
  best: ({ sell, label, seen }) => `${credits(sell)} at ${charted(label, seen) ?? 'a station you know'}`,
  makes: (names) => `Makes ${names.map((x) => x.toLowerCase()).join(', ')} at a station’s works`,
  // (where it's paid more, market/wanted.js: the nearest area that wants it and how far, said as the tips say it,
  // else the areas by name; and the kinds of station that need it), or null where nowhere does
  // (and the nearest station you know that pays more for it, wanted.js's bestKnown: its way there; with none, not charted yet)
  wantedAt: (label, d, short = null, seen = false) => `Nearest you know: ${charted(label, seen) ?? 'a station'}${Number.isFinite(d) ? (d === 0 ? ', this sector' : `, ${d} sector${d === 1 ? '' : 's'} off`) : ''}${short ? ` · short, ×${short.mul} for ${short.min} min` : ''}`,
  wantedNone: 'Nearest you know: not charted yet',
  // (your cargo pod, where you went down: menu/CargoTab.jsx; in another space, with no way there from here)
  pod: (n, worth, d) => `Your cargo pod: ${n} ${n === 1 ? 'unit' : 'units'}, worth ${credits(worth)}${Number.isFinite(d) ? (d === 0 ? ', this sector' : `, ${d} sector${d === 1 ? '' : 's'} off`) : ''}`,
  podAway: (n, worth, where) => `Your cargo pod: ${n} ${n === 1 ? 'unit' : 'units'}, worth ${credits(worth)}, in ${where}: go back there to take it`,
  wantedGo: 'Fly there',
  wanted: ({ areas = [], types = [] } = {}, near = null) => {
    const parts = [];
    if (near && areas.length) parts.push(`${areas[0].mul}× in ${near.name}${near.d === 0 ? ', this sector' : `, ${near.d} sector${near.d === 1 ? '' : 's'} off`}`);
    else if (areas.length) parts.push(`${areas[0].mul}× in ${areas.map((a) => a.name).join(' or ')}`);
    if (types.length) parts.push(`${types[0].mul}× at ${types.map((t) => t.name.toLowerCase()).join(' and ')} stations`);
    return parts.length ? `Paid ${parts.join(' · ')}` : null;
  },
  patch: (pct, mends) => `Patch the hull · ${pct}% worn, −${mends}%`,
  sound: 'Hull sound: kept for when it’s worn',
  patched: (pct) => (pct > 0 ? `Patched: the hull’s ${pct}% worn now.` : 'Patched: the hull’s sound again.'),
};

// the hold (market/): what mining and salvage put in it, and when there's no room
export const HOLD = {
  stowed: (list) => `Into the hold: ${list}.`,
  full: 'The hold’s full. Sell at a station, or dump something.',
  minedOut: 'This field is mined out for now. Come back in a couple of hours.',
  stripped: (name) => `${name ?? 'This wreck'} has been stripped already.`,
  closed: 'The hold’s not ready yet.',
  workedOut: 'Worked out here for now. Come back in a couple of hours.',
  // the money sinks at a dock (market/sinks.js): the hold insured, the insurer's payout, a busy market's fee
  // (your cargo pod's tag in flight: how far it is)
  podTag: (dist) => `Cargo pod · ${dist}`,
  insuredPaid: (n) => `The insurer pays ${priced(n)} for the hold you lost, repaid if you take the pod back.`,
  dockFee: (n) => `Docking fee: ${priced(n)}`,
  dockWaived: () => `Docking fee waived: you’re short of ${moneyName()}`,
};

// loose cargo gathered with the ship (cargo/): the gauge on the flight HUD, and what breaks loose
export const CARGO = {
  dust: 'Only dust broke off that time. Try again: a better ship breaks off more.',
  label: 'Hold',
  took: (name, n) => `+${n} ${name.toLowerCase()}`,
  near: (left) => `Room for ${left} more`,
  full: 'Hold full',
  fullLeft: 'Hold full: the rest will drift',
  drawing: (n) => `Tractor: ${n} drawing in`,
  // (said as a thing breaks loose: once a spill, as the prompt's note)
  spilled: (what) => `${what} breaking loose: fly through it, or slow down and the tractor draws it in.`,
  ore: 'Ore',
  ice: 'Ice',
  salvage: 'Salvage',
  // jettison in flight (cargo/jettison.js): the gauge's button, its key, what went
  dump: 'Jettison',
  dumped: (n, name) => `Jettisoned ${n} ${name}: it drifts behind you. Fly back through it to take it again.`,
  dumpNone: 'Nothing aboard to jettison.',
  dumpContract: 'Only contract cargo aboard: it stays.',
  // a shot rock that's given all it will for now, said once a rock
  spent: 'That rock’s given all it will for now.',
};

// the attack sight (cataclysm/sight.js): B, or the planet power's tile, opens it; B again or Fire uses the power
export const ATTACK = {
  label: 'Attack',
  fire: 'Fire',
  cancel: 'Cancel',
  target: 'Target',
  kind: 'Kind',
  range: 'Range',
  none: 'No target',
  on: 'On',
  // what the power will do to what it's on
  breaks: 'Breaks apart',
  knocked: 'Cratered and knocked off its orbit',
  boils: (s) => `Boils away in ${s} s`,
  lifted: 'Held in the Force, then thrown',
  towed: 'Towed behind the RV',
  nova: (s, n) => `Goes nova in ${s} s: ${n === 1 ? 'its world' : `its ${n} worlds`} thrown`,
  supernova: (s) => `Supernova in ${s} s: the whole system`,
  aimWorld: 'Aim at a world in range',
  aimAny: 'Aim at a world or a sun in range',
  back: (clock) => `Next use in ${clock}`,
  // B while a power is on, by power (a payload in flight goes on: it has none)
  verbs: { lift: 'Throw', magnet: 'Let go', vaporiser: 'Stop' },
};

export const PLACE = {
  star: { O: 'Blue giant', B: 'Blue giant', A: 'White star', F: 'Yellow-white star', G: 'Yellow star', K: 'Orange star', M: 'Red dwarf', 'white dwarf': 'White dwarf', neutron: 'Neutron star' },
  system: (star) => `${star} system`,
  planet: { rock: 'Rocky world', ice: 'Ice world', gas: 'Gas giant', lava: 'Lava world', ocean: 'Ocean world', desert: 'Desert world', forest: 'Forest world', ringed: 'Ringed giant' },
  moon: { rocky: 'Rocky moon', icy: 'Icy moon' },
  station: 'Station',
  thing: { rock: 'Asteroid', ice: 'Ice shard', derelict: 'Derelict', rogue: 'Rogue planet', nebula: 'Nebula', pulsar: 'Pulsar', outpost: 'Abandoned outpost', beacon: 'Beacon', relay: 'Relay array', monolith: 'Monolith', field: 'Asteroid field', icefield: 'Ice field', comet: 'Comet', rig: 'Mining rig', fleet: 'Fleet at anchor', shipyard: 'Shipyard', pocket: 'Nebula', remnant: 'Supernova remnant', storm: 'Ion storm', herd: 'Leviathan herd', swarm: 'Swarm', debris: 'Battle debris', magnetar: 'Magnetar', protostar: 'Forming star', wormhole: 'Wormhole', hole: 'Black hole', arc: 'Ringworld arc', hulk: 'Derelict hulk', giant: 'Supergiant', dyson: 'Dyson swarm', dwarf: 'Brown dwarf', quasar: 'Quasar', default: 'Something in space' },
  about: {
    system: ({ star, planets, station, held, companions = [] }) => `${/^[aeiou]/i.test(star) ? 'An' : 'A'} ${[star.toLowerCase(), ...companions.map((c) => `${/^[aeiou]/i.test(c) ? 'an' : 'a'} ${c}`)].join(', ').replace(/, ([^,]*)$/, ' and $1')} with ${count(planets, 'planet')}${station ? ' and a station' : ''}, held by ${held}.`,
    planet: ({ type, system, moons, rings }) => `${type} round ${system}, with ${count(moons, 'moon')}${rings ? ' and rings' : ''}.`,
    moon: ({ type, planet, system }) => `${type} of ${planet}, round ${system}.`,
    mined: ({ planet }) => `A moon of ${planet} mined out by someone long gone: its scars cut deep, a few of their rigs still lit.`,
    station: ({ system, held }) => `A station over ${system}’s star, held by ${held}. Dock for the hangar and the shop.`,
    rock: 'A drifting rock, pitted and slow.',
    ice: 'A shard of ice, catching the light.',
    derelict: 'A dead ship, drifting. Nobody aboard answers.',
    rogue: 'A planet with no star of its own, dark and cold.',
    nebula: 'A cloud of gas and dust. Not solid: fly right through it.',
    pulsar: 'A dead star, spinning, its beams sweeping round.',
    outpost: 'An outpost nobody runs any more. Some of it might still be worth taking.',
    beacon: 'A beacon, blinking. Something out here is calling for someone.',
    relay: 'A relay array, still listening. Worth a scan.',
    monolith: 'A dark slab older than the stars round it, cut all over with signs.',
    field: 'A drift of rock round the edge of a system. Shoot a rock for its ore.',
    icefield: 'A drift of ice shards. Shoot one for what’s frozen inside.',
    comet: 'A comet on its long way round, its tail pointing away from its star.',
    rig: 'A mining rig on a big rock, its haulers coming and going.',
    fleet: 'Ships at anchor, flying their colours. Hail them.',
    shipyard: 'A hull going up in its scaffold, the cranes still working.',
    pocket: 'A pocket of glowing gas. Fly in.',
    remnant: 'The shell a star threw off when it blew. Fly through it.',
    storm: 'An ion storm, drifting. Inside it the shields drain.',
    herd: 'A herd of space leviathans going their own way.',
    swarm: 'Glowing drifters that live in the nebula.',
    debris: 'What’s left of an old battle. Salvage what you can.',
    magnetar: 'A dead star with a field strong enough to scramble a ship’s screens.',
    protostar: 'A star still forming in its disc of dust.',
    wormhole: 'A tear in space. Fly in and it throws you far away, one way only.',
    hole: 'A black hole, its disc burning round the dark.',
    arc: 'A ringworld left unfinished: a band of land as wide as a world, curving round nothing.',
    hulk: 'A dead ship the size of a moon.',
    giant: 'A gas giant big enough to swallow a system, a storm turning on its face.',
    dyson: 'A star wrapped in a swarm of collectors, most of its light caught.',
    dwarf: 'A failed star, too small to burn: a dull red glow through bands of cloud.',
    quasar: 'A black hole feeding so hard its core outshines a galaxy, two jets blazing from its poles. Keep out of the jets.',
    default: 'Out here between the stars.',
  },
  held: (name) => name.replace(/^The /, 'the '), // (a faction's name mid-sentence)
  hazard: { storm: 'Ion storms', pirates: 'Pirates', minefield: 'A minefield' },
  traffic: (k) => (k >= 0.66 ? 'Busy' : k >= 0.33 ? 'Some' : 'Quiet'),
  facts: { system: 'System', planet: 'Planet', planets: 'Planets', moons: 'Moons', rings: 'Rings', held: 'Held by', traffic: 'Traffic', hazard: 'Hazard', mined: 'Mined', resources: 'Resources', rare: 'Rare find', anomaly: 'Anomaly', ruins: 'Ruins', secret: 'A moon’s secret', station: 'Station', danger: 'Danger' },
  good: { organics: 'Organics' },
  anomaly: { gravity: 'Gravity runs wrong here', timeslip: 'Clocks drift in orbit', mirror: 'The sky shows another world', song: 'The ground sings on the radio', ghostlight: 'Lights move on the night side' },
  secret: (moon, kind) => `${moon}: ${{ cache: 'a hidden cache', wreck: 'a buried wreck', signal: 'a signal from under the ice', machine: 'an old machine, still running' }[kind]}`,
  danger: (id, level) => `${{ radiation: 'Radiation', quakes: 'Quakes', duststorms: 'Dust storms', heat: 'Heat', blizzards: 'Blizzards', cold: 'Deep cold', predators: 'Predators', spores: 'Spores', storms: 'Storms', crushing: 'Crushing winds', debris: 'Ring debris', pirates: 'Pirates' }[id]}${['', '', ', bad', ', deadly'][level] ?? ''}`,
  mined: 'Stripped by someone long gone',
  yes: 'Yes',
  fly: 'Fly here',
  dock: 'Dock here',
  hangar: 'Hangar and shop',
  // (cap: H on the keys; null with a pad or a finger, where the station's card has the button, PLACE.hangar)
  docked: (name, cap = 'H') => `Docked at ${name} · ${cap ? `${cap} for the hangar and shop` : `${PLACE.hangar} on its card`}`,
  plotting: 'Plotting a course…', // (a link's card while the scene finds the place)
  flat: 'Out in the endless universe. Fly here in 3D.', // (a link's card with 3D off, failed or lost: no scene runs to find it)
};

// The nav map's chart: its tools, its readout of where the ship is (its
// sector, lib/space/address.js, and how far above or below the disc the
// hand-made places sit in), its keys, and the way back's name (the wormhole,
// or the point, a throw took you from). ("3D view" is retired: the chart
// tilts and turns, and looks straight down again.) And the side panel's:
// whose space the ship is in (lane 4b's holder, as a place's card says it),
// what the law there has on you, and the search's line while the places you
// know are still being found.
export const CHART_WORDS = {
  tools: 'Chart',
  // (a generated planet's traits under its name: places/genMarks.js's glyphs)
  tags: { surveyed: 'surveyed', anomaly: 'an anomaly', rare: 'a rare find', exotic: 'something strange', ruins: 'ruins', secret: 'a moon’s secret', station: 'a station', hazard: 'dangerous' },
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  toShip: 'Back to the ship',
  flat: 'Look straight down',
  wide: 'Expand the chart',
  narrow: 'Bring the panel back',
  tilt: 'Tip the chart back up',
  levels: { system: 'Local space', neighbourhood: 'Neighbourhood', universe: 'Universe overview' },
  nearby: 'Nearby places',
  exploreArea: 'Zoom into this region',
  expanseUnavailable: 'Turn on 3D to see the systems in this area.',
  expanseLoading: 'Charting systems in this region…',
  // (the chart's rule and the ship's rings: a round length, in ship-lengths close in and in sectors further out)
  scale: ({ lengths, sectors }) => (sectors ? (sectors === 1 ? '1 sector' : sectors > 1 ? `${sectors.toLocaleString('en-US')} sectors` : `1/${Math.round(1 / sectors)} sector`) : lengths === 1 ? '1 ship-length' : `${(lengths ?? 0).toLocaleString('en-US')} ship-lengths`),
  fit: 'Show everything',
  sector: ([sx, sy, sz]) => `Sector ${[sx, sy, sz].map((n) => String(n).replace('-', '−')).join(', ')}`,
  between: (nearest) => `Between the galaxies · the nearest is ${nearest}`, // (out of a galaxy's band: regionOf.js's galaxyNote)
  into: (galaxy) => `Into ${galaxy}`,
  height: (far, side) => (side === 0 ? 'Level with the disc' : `${far} ${side > 0 ? 'above' : 'below'} the disc`),
  keys: 'zoom in and out, 0 back to the ship',
  cameFrom: 'Where you came from',
  // (your cargo pod, where you went down: chart/marks.js)
  pod: (n) => `Your cargo pod · ${n} ${n === 1 ? 'unit' : 'units'}`,
  // (the Maw's wake on the chart, one name for all it has torn up, and a place it has torn up in the list and on its card: chart/wake.js)
  wake: 'The Maw’s wake',
  torn: (back) => `Torn up by the Maw · re-forms in ${back >= 5400 ? `${Math.round(back / 3600)} h` : back >= 90 ? `${Math.round(back / 60)} min` : 'a moment'}`,
  tornAbout: 'The Maw tore it up as it passed. There’s nothing there to go to till its wake has gone on by and it re-forms.',
  tornName: (name) => `${name} · torn up by the Maw`, // (the sky's name with the nose where a torn star was: scene.js's aimAt)
  spot: 'Star system', // (a spot picked on the open plane, till the scene has found its system: chart/spot.js)
  holder: (name) => `${PLACE.facts.held} ${PLACE.held(name)}`,
  // the law where the ship is (wanted.js: it's a sector's): the stars on
  // you and the bounty known here, a haven's no law, and where else there's a price on you
  law: {
    wanted: (stars, bounty) => `Wanted ${'★'.repeat(stars)} in this sector${bounty ? `: ${priced(bounty)} on your head` : ''}`,
    bounty: (bounty) => `${priced(bounty)} on your head in this sector`,
    lawless: 'A pirate haven: nobody’s law runs here',
    elsewhere: (list) => `Bounties elsewhere: ${list.map((n) => `${n.name} ${priced(n.bounty)}`).join(', ')}`,
  },
  looking: 'Still looking through the places you know…',
  // the helm (chart/helm.js): the ship driven across the chart; what its bar says, and why it can't be driven
  helm: {
    keys: 'W A S D to drive',
    tap: 'Tap the chart to send the ship there', // (a touch screen's: no keys, and a tap on the open chart is a click on it)
    drive: 'or the arrows drive the ship across the chart, and a click on it sends the ship there;',
    under: 'Under way',
    none: '',
    foot: 'Back in the ship to drive it',
    down: 'The ship is down',
    jumping: 'Mid-jump',
    jammed: 'Jammed: the helm is held',
  },
};
