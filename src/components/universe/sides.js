// The sides: whose universe each crew flies in, as data. Pick a crew and
// the whole map is theirs: who comes after you (the hunters' factions, by
// role), who helps (the wing that comes in a long fight, a convoy's
// escort), who passes by (the everyday traffic and the civilians, who calls
// for help and who's after them), what the director can set going (the set
// pieces), what enormous thing passes, and who comes at you on the ground.
// Every system on the map reads its crew's side from here instead of
// switching on a family of its own: scene.js, director.js, traffic.js,
// hunters.js, wingmen.js, skirmishes.js, leviathans.js, footScene.js and
// the wire (online/protocol.js). Pure (no three.js), so it's tested in
// Node; the design is docs/superpowers/specs/2026-10-06-universe-sides-design.md.
//
// A faction: { kinds: [[hunter kind, weight]…], ace?, laser: [r, g, b],
//   size: [least, most], role: 'hunt' (what a hunt sends, by `weight`) |
//   'bounty' (one tough one alone) | 'capital' (what a capital ship
//   launches) | 'council' (out of portals), weight?, portal? }
// A hunter kind: hunterRules.js's row (size, speed, accel, hp, fire, tail,
//   lead, spread, damage, trait: one of hunterRules.js's TRAITS, or traits:
//   several; model: the kind it's drawn as, when it has no model of its own; and for an ace
//   `stages`: [{ below: of its hull left, …what changes (speed, fire, trait…),
//   summon?: a faction it calls in }], hunterRules.js's `stage`); an ally: wingRules.js's row, with its bolts' colour.
// A side's `law` is the faction whose standing with you is the law's
//   (standing.js): its inspectors scan you, its patrols report you.
// A side's `police` is who comes when you're wanted (wanted.js): its
//   faction (role 'police', never sent by the director) and the kind for
//   each of wanted.js's RESPONSE units (cop, enforcer, heavy, medic).
// A troop: foot.js's TROOPS row by kind, with the gun it holds (gunplay.js's
//   GUNS) or null, and the figure it's drawn as (footScene.js's troopLook: a
//   Meshy cast kind, a model of its own, the 2017 game's body (gameTroop),
//   or built; the cast's own kind if none).

// a weighted pick from [[id, weight]…]
import { classOf, classRow } from '../../lib/combat/flight/classes';
import { bodyOf, cutsOf } from '../../lib/cast/bodies';
import { HULLS, mapLength } from '../../data/hulls';
import { pacedAll } from './ship';
import { isTieLaunchCraft } from './ships/destroyerCombat';

// A troop on the 2017 game's own body: its row of the site's one cast table
// (lib/cast/bodies.js: the file, the game's skeleton, the cuts, of which a
// landing draws the light one, committed), and the look built here that it
// stands in as until that has come (footScene.js's troopFig)
// (`built` left out: one with no look of its own built here stands in as the
// plain figure footScene.js gives any troop still waiting for its body)
const gameTroop = (kind, built) => {
  const row = bodyOf(kind);
  return { url: row.url, rig: row.rig, pack: row.pack ?? null, cuts: cutsOf(row), ...(built ? { built } : {}) };
};

const weighted = (list, rand) => {
  let r = rand() * list.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of list) if ((r -= w) <= 0) return id;
  return list[list.length - 1]?.[0] ?? null;
};

const STARWARS = {
  id: 'starwars',
  label: 'A galaxy far, far away',
  crews: ['xwing', 'falcon'],
  factions: {
    empire: { role: 'hunt', weight: 1, kinds: [['tie', 3], ['interceptor', 2], ['tiebomber', 1], ['missileboat', 0.6]], ace: 'tieadvanced', laser: [0.5, 5.5, 0.9], size: [3, 5] },
    // what the Star Destroyer launches: bombers and a gunboat among the TIEs,
    // a missile boat, and a repair shuttle that keeps them flying
    navy: { role: 'capital', weight: 1, kinds: [['tie', 2], ['tiebomber', 2], ['gunboat', 1], ['missileboat', 0.7], ['repairshuttle', 0.5]], laser: [0.5, 5.5, 0.9], size: [3, 4] },
    // bounty hunters: one at a time, tough and quick (director.js's bounty)
    fett: { role: 'bounty', weight: 1, kinds: [['slave1', 1]], laser: [5.5, 0.9, 0.5], size: [1, 1] },
    ig88: { role: 'bounty', weight: 1, kinds: [['ig2000', 1]], laser: [5.5, 1.2, 0.5], size: [1, 1] },
    bossk: { role: 'bounty', weight: 1, kinds: [['houndstooth', 1]], laser: [5.5, 2.4, 0.5], size: [1, 1] },
    dengar: { role: 'bounty', weight: 1, kinds: [['punishingone', 1]], laser: [5.5, 0.8, 0.8], size: [1, 1] },
    // pirates: Weequay skiffs, after anyone with cargo
    weequay: { role: 'pirates', weight: 1, kinds: [['skiff', 1]], laser: [6.0, 3.0, 0.6], size: [2, 3] },
    // the ISB: who comes when you're wanted (wanted.js)
    isb: { role: 'police', weight: 1, kinds: [['isbpatrol', 2], ['isbenforcer', 1], ['isbgunboat', 1], ['isbshuttle', 1]], laser: [0.5, 5.5, 0.9], size: [2, 4] },
  },
  kinds: {
    tie: { speed: 19, accel: 17, hp: 1, fire: [0.8, 1.6] },
    interceptor: { speed: 25, accel: 20, hp: 1, fire: [0.7, 1.3], tail: 0.25 },
    // Vader: hurt to half, he stops playing: faster, closer, on your tail
    tieadvanced: { speed: 26, accel: 22, hp: 7, fire: [0.45, 0.8], tail: 0.45, lead: 0.9, spread: 0.8, stages: [{ below: 0.5, speed: 29, accel: 25, fire: [0.3, 0.55], tail: 0.8, lead: 0.97 }] },
    // Fett: hurt to half, Slave I drops its seismic charges instead
    slave1: { speed: 24, accel: 20, hp: 8, fire: [0.5, 0.9], tail: 0.45, lead: 0.9, spread: 0.85, stages: [{ below: 0.5, trait: 'bomber', fire: [1.4, 2.0], speed: 22 }] },
    // slow, and it means it: one bomb a run (hunterRules.js's traits)
    tiebomber: { speed: 16, accel: 13, hp: 3, fire: [2.2, 3.2], trait: 'bomber' },
    gunboat: { speed: 18, accel: 15, hp: 4, fire: [0.45, 0.8], spread: 1.3, trait: 'holdoff' },
    // IG-88 overclocks; Bossk stands off and pounds you; Dengar's jammer hides him when he's hit
    ig2000: { speed: 25, accel: 21, hp: 7, fire: [0.45, 0.8], tail: 0.4, lead: 0.95, spread: 0.7, stages: [{ below: 0.5, speed: 29, accel: 24, fire: [0.3, 0.5], spread: 0.5 }] },
    houndstooth: { speed: 22, accel: 18, hp: 9, fire: [0.6, 1.0], tail: 0.3, lead: 0.85, spread: 0.9, stages: [{ below: 0.5, trait: 'holdoff', fire: [0.4, 0.7] }] },
    punishingone: { speed: 24, accel: 20, hp: 7, fire: [0.5, 0.9], tail: 0.5, lead: 0.9, spread: 0.85, stages: [{ below: 0.5, trait: 'flicker', speed: 27 }] },
    skiff: { speed: 17, accel: 15, hp: 1, fire: [1.0, 1.8], spread: 1.4 },
    // the missile boat: stands off, and its missiles come round after you
    missileboat: { speed: 17, accel: 14, hp: 5, fire: [0.9, 1.5], spread: 1.1, traits: ['holdoff', 'missile'], model: 'gunboat' },
    // a Lambda that patches up the TIEs round it: shoot it first
    repairshuttle: { speed: 15, accel: 12, hp: 5, fire: [1.4, 2.2], traits: ['medic', 'holdoff'], model: 'shuttle' },
    // the ISB: a patrol TIE, an interceptor with ion cannons that hold your
    // drive down, a gunboat with missiles, a shuttle that keeps them flying
    isbpatrol: { speed: 20, accel: 18, hp: 2, fire: [0.7, 1.3], model: 'tie' },
    isbenforcer: { speed: 26, accel: 22, hp: 2, fire: [0.6, 1.1], tail: 0.35, trait: 'ion', model: 'interceptor' },
    isbgunboat: { speed: 18, accel: 15, hp: 6, fire: [0.5, 0.9], spread: 1.1, traits: ['holdoff', 'missile'], model: 'gunboat' },
    isbshuttle: { speed: 16, accel: 13, hp: 5, fire: [1.4, 2.2], traits: ['medic', 'holdoff'], model: 'shuttle' },
  },
  names: { isbpatrol: 'ISB patrol', isbenforcer: 'ISB enforcer', isbgunboat: 'ISB gunboat', isbshuttle: 'ISB support shuttle', missileboat: 'Missile boat', repairshuttle: 'Repair shuttle', tie: 'TIE fighter', interceptor: 'TIE interceptor', tieadvanced: 'TIE Advanced', slave1: 'Slave I', tiebomber: 'TIE bomber', gunboat: 'Assault gunboat', ig2000: 'IG-2000', houndstooth: 'Hound’s Tooth', punishingone: 'Punishing One', skiff: 'Pirate skiff' },
  allies: {
    xwing: { speed: 24, accel: 20, turn: 2.6, fire: [0.9, 1.6], spread: 0.15, colour: [5.5, 0.6, 0.5] },
    // Gold Squadron: slow, and their bolts hit hard
    ywing: { speed: 21, accel: 16, turn: 2.0, fire: [1.3, 2.1], spread: 0.1, damage: 2, colour: [5.5, 1.2, 0.4] },
    // Green Squadron: quick, a few passes and gone
    awing: { speed: 30, accel: 26, turn: 3.2, fire: [0.6, 1.1], spread: 0.2, stay: 3, tour: 18, colour: [5.5, 0.6, 0.5] },
  },
  traffic: ['tie', 'interceptor', 'tiebomber', 'xwing', 'ywing', 'awing', 'shuttle', 'destroyer', 'slave1'],
  civil: ['freighter', 'transport', 'corvette'],
  convoy: { escort: 'xwing' },
  distress: { civil: 'transport', pirates: 'weequay' },
  skirmish: { faction: 'empire', escort: 'xwing', civil: 'transport' },
  pieces: ['destroyer'],
  law: 'empire', // (standing.js: whose inspectors and patrols)
  police: { faction: 'isb', units: { cop: 'isbpatrol', enforcer: 'isbenforcer', heavy: 'isbgunboat', medic: 'isbshuttle' } },
  capital: 'navy', // what the Star Destroyer launches
  capitalShip: 'destroyer', // (the model the director's capital ship jumps in as)
  leviathan: 'purrgil',
  // the Empire on the ground: stormtroopers and scout troopers (the 2017
  // game's, on its skeleton, so they walk, aim, flinch and fall on its own
  // clips as the galaxy's do: gameTroop), and a probe droid that hangs back
  // and calls more in (built: footScene.js's LOOKS)
  troops: { stormtrooper: { gun: 'rifle', figure: gameTroop('stormtrooper', 'stormtrooper') }, scout: { gun: 'blaster', figure: gameTroop('scouttrooper', 'scout') }, probe: { gun: null, figure: { built: 'probe' } } },
  squads: (n) => (n < 1 ? ['stormtrooper', 'stormtrooper', 'probe'] : n < 3 ? ['stormtrooper', 'stormtrooper', 'scout'] : ['stormtrooper', 'scout', 'scout', 'probe']),
  ahead: { tie: 3, tieadvanced: 1, tiebomber: 1, gunboat: 1 },
};

const RICKMORTY = {
  id: 'rickmorty',
  label: 'Dimension C-137',
  crews: ['cruiser'],
  factions: {
    // (and their kamikaze drones, and a medic ship that keeps the rest flying)
    federation: { role: 'hunt', weight: 2, kinds: [['patrol', 3], ['gunship', 1], ['wardrone', 1], ['fedmedic', 0.5]], laser: [0.6, 2.2, 6.5], size: [3, 5] },
    // Evil Morty's guard: a swarm of quick yellow fighters, a sharpshooter or two, his own ship at their head
    mortys: { role: 'hunt', weight: 1, kinds: [['mortyfighter', 1], ['mortysniper', 0.35]], ace: 'evilmortyship', laser: [5.5, 4.8, 0.6], size: [4, 6] },
    // the Zigerions: a simulation ship that's gone when you hit it
    zigerions: { role: 'hunt', weight: 0.7, kinds: [['zigerion', 1]], laser: [0.6, 5.5, 5.0], size: [2, 3] },
    // what the Federation cruiser launches
    fedfleet: { role: 'capital', weight: 1, kinds: [['gunship', 1], ['patrol', 2], ['wardrone', 1], ['fedmedic', 0.5]], laser: [0.6, 2.2, 6.5], size: [3, 4] },
    council: { role: 'council', weight: 1, kinds: [['councilship', 1]], laser: [0.6, 5.5, 4.2], size: [2, 4], portal: true },
    // pirates: what's after someone in distress
    bugs: { role: 'pirates', weight: 1, kinds: [['gromflomite', 1]], laser: [0.6, 2.2, 6.5], size: [2, 3] },
    // the Federation's police: who comes when you're wanted (wanted.js)
    fedpolice: { role: 'police', weight: 1, kinds: [['fedcop', 2], ['fedenforcer', 1], ['fedwarden', 1], ['fedmedic', 1]], laser: [0.6, 2.2, 6.5], size: [2, 4] },
    phoenix: { role: 'bounty', weight: 1, kinds: [['phoenixperson', 1]], laser: [6.0, 2.6, 0.8], size: [1, 1] },
    // Krombopulos Michael: he just loves killing, but he waits for you to start it
    krombopulos: { role: 'bounty', weight: 1, kinds: [['krombopulos', 1]], laser: [5.5, 0.6, 2.4], size: [1, 1] },
  },
  kinds: {
    patrol: { speed: 19, accel: 17, hp: 2, fire: [0.8, 1.5] },
    councilship: { speed: 24, accel: 19, hp: 3, fire: [0.6, 1.1], tail: 0.2 },
    gromflomite: { speed: 18, accel: 16, hp: 1, fire: [0.9, 1.7] },
    // Phoenixperson: hurt to half, the Federation's upgrades kick in
    phoenixperson: { speed: 25, accel: 21, hp: 6, fire: [0.55, 1.0], tail: 0.4, lead: 0.9, stages: [{ below: 0.5, speed: 29, accel: 25, fire: [0.35, 0.6], tail: 0.7 }] },
    gunship: { speed: 17, accel: 14, hp: 4, fire: [0.45, 0.8], spread: 1.3, trait: 'holdoff' },
    mortyfighter: { speed: 24, accel: 22, hp: 1, fire: [0.8, 1.4], spread: 1.2 },
    // Evil Morty: hurt to half, he falls back and his guard comes in
    evilmortyship: { speed: 27, accel: 23, hp: 8, fire: [0.4, 0.75], tail: 0.5, lead: 0.95, spread: 0.7, stages: [{ below: 0.5, trait: 'holdoff', summon: 'mortys' }] },
    zigerion: { speed: 21, accel: 18, hp: 3, fire: [0.8, 1.4], trait: 'flicker' },
    // Krombopulos Michael: hurt to half, he goes dark between shots
    krombopulos: { speed: 25, accel: 21, hp: 7, fire: [0.45, 0.8], tail: 0.5, lead: 0.95, spread: 0.7, trait: 'quietUntilFired', stages: [{ below: 0.5, trait: 'flicker', speed: 28 }] },
    // no guns: straight at you, and it goes off
    wardrone: { speed: 26, accel: 24, hp: 1, fire: [9, 9], trait: 'rammer', model: 'gromflomite' },
    fedmedic: { speed: 16, accel: 13, hp: 5, fire: [1.2, 2.0], traits: ['medic', 'holdoff'], model: 'gunship' },
    mortysniper: { speed: 22, accel: 20, hp: 2, fire: [1.8, 2.6], trait: 'sniper', model: 'mortyfighter' },
    // the Federation's police: patrol cruisers, enforcers with stun guns,
    // wardens with missiles (and their medic ship)
    fedcop: { speed: 20, accel: 18, hp: 2, fire: [0.7, 1.3], model: 'patrol' },
    fedenforcer: { speed: 25, accel: 21, hp: 3, fire: [0.6, 1.1], tail: 0.35, trait: 'ion', model: 'citadelsaucer' },
    fedwarden: { speed: 17, accel: 14, hp: 6, fire: [0.5, 0.9], spread: 1.2, traits: ['holdoff', 'missile'], model: 'gunship' },
  },
  names: { fedcop: 'Federation police', fedenforcer: 'Federation enforcer', fedwarden: 'Federation warden', wardrone: 'Kamikaze drone', fedmedic: 'Federation medic ship', mortysniper: 'Morty sharpshooter', patrol: 'Federation patrol', councilship: 'Council cruiser', gromflomite: 'Gromflomite', phoenixperson: 'Phoenixperson', gunship: 'Federation gunship', mortyfighter: 'Morty fighter', evilmortyship: 'Evil Morty', zigerion: 'Zigerion ship', krombopulos: 'Krombopulos Michael' },
  allies: {
    birdperson: { speed: 22, accel: 22, turn: 3, fire: [1, 1.8], spread: 0.16, colour: [0.7, 5.5, 1.2] },
    // Squanchy: close in, and every bolt counts
    squanchship: { speed: 23, accel: 21, turn: 2.8, fire: [0.7, 1.2], spread: 0.25, damage: 2, colour: [6.0, 2.5, 0.5] },
    // Mr. Poopybutthole: quick and cheerful, and off again before long
    poopyship: { speed: 28, accel: 25, turn: 3.2, fire: [1.1, 1.8], spread: 0.3, stay: 3, tour: 16, colour: [5.5, 1.5, 3.5] },
  },
  // (other Ricks go by in cruisers like yours, and the Zigerions in theirs,
  // looking for someone to scam: not only the Federation and your friends)
  traffic: ['patrol', 'federation', 'gunship', 'gromflomite', 'mortyfighter', 'meeseeks', 'birdperson', 'squanchship', 'poopyship', 'councilship', 'zigerion'],
  civil: ['saucer', 'hauler', 'gearship'],
  convoy: { escort: 'patrol' },
  distress: { civil: 'saucer', pirates: 'bugs' },
  skirmish: { faction: 'federation', escort: 'birdperson', escorts: ['birdperson', 'squanchship', 'poopyship'], civil: 'saucer' }, // (`escorts`: whichever friend is about, escortOf)
  pieces: ['council', 'destroyer', 'remover'],
  law: 'federation',
  police: { faction: 'fedpolice', units: { cop: 'fedcop', enforcer: 'fedenforcer', heavy: 'fedwarden', medic: 'fedmedic' } },
  capital: 'fedfleet',
  capitalShip: 'fedcruiser',
  leviathan: 'cromulon',
  // the Federation's, and from the third squad Evil Morty's guard (the cast's
  // Morty, in the guard's yellow)
  troops: { gromflomite: { gun: 'rifle' }, cop: { gun: 'coppistol' }, gazorpian: { gun: null }, mortyguard: { gun: 'laser', figure: { meshy: 'mortyclone' } } },
  squads: (n) => (n < 1 ? ['gromflomite'] : n < 2 ? ['gromflomite', 'gromflomite', 'cop'] : n < 4 ? ['gromflomite', 'cop', 'mortyguard', 'mortyguard'] : ['cop', 'gazorpian', 'mortyguard', 'mortyguard']),
  ahead: { patrol: 4, councilship: 3, gromflomite: 2, gunship: 1, mortyfighter: 3, zigerion: 1 },
};

// Albuquerque's sky: the RV grew wings, and so did everyone after it
const BREAKINGBAD = {
  id: 'breakingbad',
  label: 'Albuquerque',
  crews: ['rv'],
  factions: {
    // the DEA: black SUVs in twos and threes, Hank's own now and then
    // (and a chopper with a marksman in the door)
    dea: { role: 'hunt', weight: 3, kinds: [['suv', 1], ['deachopper', 0.35]], ace: 'suvace', laser: [0.8, 1.8, 6.2], size: [3, 5] },
    // the cartel: Tuco's lowriders, quick and wild, and a car bomb now and then
    cartel: { role: 'hunt', weight: 2, kinds: [['lowrider', 1], ['carbomb', 0.4]], laser: [6.0, 4.2, 0.6], size: [2, 4] },
    // Gus's people: box trucks with rockets, tough, that hold their range
    pollos: { role: 'capital', weight: 1, kinds: [['pollostruck', 1], ['pollosrocket', 0.5]], ace: 'gusvolvo', laser: [6.0, 1.2, 0.6], size: [2, 3] },
    // the Cousins: two Mercedes, one hunter, who never say a word
    cousins: { role: 'bounty', weight: 1, kinds: [['cousins', 1]], laser: [5.5, 5.5, 5.5], size: [1, 1] },
    // Jack's crew: pickups, after anyone with something to take
    jacks: { role: 'pirates', weight: 1, kinds: [['pickup', 1]], laser: [6.0, 2.5, 0.5], size: [2, 3] },
    // Albuquerque PD and the DEA's tactical team: who comes when you're wanted (wanted.js)
    apd: { role: 'police', weight: 1, kinds: [['apdcruiser', 2], ['deatactical', 1], ['swattruck', 1], ['apdsupport', 1]], laser: [0.8, 1.8, 6.2], size: [2, 4] },
  },
  kinds: {
    suv: { speed: 19, accel: 17, hp: 2, fire: [0.8, 1.5] },
    // Hank: hurt to half, he falls back and calls in the DEA
    suvace: { speed: 25, accel: 21, hp: 7, fire: [0.5, 0.9], tail: 0.4, lead: 0.9, spread: 0.85, trait: 'spotlight', stages: [{ below: 0.5, trait: 'holdoff', summon: 'dea' }] },
    lowrider: { speed: 25, accel: 20, hp: 1, fire: [0.6, 1.1], tail: 0.3, spread: 1.6 },
    pollostruck: { speed: 17, accel: 14, hp: 4, fire: [0.9, 1.5], trait: 'holdoff' },
    // Gus himself: he doesn't fire first, and he doesn't miss
    // Gus: hurt to half, he keeps his distance and his trucks come; the Cousins just get faster
    gusvolvo: { speed: 24, accel: 20, hp: 8, fire: [0.5, 0.85], tail: 0.3, lead: 0.95, spread: 0.6, trait: 'quietUntilFired', stages: [{ below: 0.5, trait: 'holdoff', fire: [0.35, 0.6], summon: 'pollos' }] },
    cousins: { speed: 25, accel: 21, hp: 9, fire: [0.5, 0.9], tail: 0.5, lead: 0.9, spread: 0.8, trait: 'quietUntilFired', stages: [{ below: 0.5, fire: [0.3, 0.55], tail: 0.85, speed: 28 }] },
    pickup: { speed: 18, accel: 16, hp: 1, fire: [0.9, 1.7] },
    // Albuquerque PD's cruisers, the DEA's tactical team with tasers, a
    // SWAT truck with rockets, and a support van that keeps them going
    apdcruiser: { speed: 20, accel: 18, hp: 2, fire: [0.7, 1.3], model: 'suv' },
    deatactical: { speed: 25, accel: 21, hp: 3, fire: [0.6, 1.1], tail: 0.35, trait: 'ion', model: 'suv' },
    swattruck: { speed: 17, accel: 14, hp: 6, fire: [0.5, 0.9], traits: ['holdoff', 'missile'], model: 'pollostruck' },
    apdsupport: { speed: 16, accel: 13, hp: 4, fire: [1.4, 2.2], traits: ['medic', 'holdoff'], model: 'pestvan' },
    deachopper: { speed: 18, accel: 15, hp: 4, fire: [1.6, 2.4], trait: 'sniper' },
    carbomb: { speed: 27, accel: 23, hp: 1, fire: [9, 9], trait: 'rammer', model: 'lowrider' },
    pollosrocket: { speed: 16, accel: 13, hp: 5, fire: [1.0, 1.6], traits: ['holdoff', 'missile'], model: 'pollostruck' },
  },
  names: { apdcruiser: 'APD cruiser', deatactical: 'DEA tactical', swattruck: 'SWAT truck', apdsupport: 'APD support van', deachopper: 'DEA chopper', carbomb: 'Car bomb', pollosrocket: 'Pollos rocket truck', suv: 'DEA SUV', suvace: 'Hank’s SUV', lowrider: 'Cartel lowrider', pollostruck: 'Pollos truck', cousins: 'The Cousins', pickup: 'Jack’s pickup', gusvolvo: 'Gus’s Volvo' },
  allies: {
    saulcaddy: { speed: 24, accel: 20, turn: 2.6, fire: [0.9, 1.6], spread: 0.15, colour: [5.5, 5.0, 1.2] },
    mikesedan: { speed: 21, accel: 18, turn: 2.2, fire: [1.6, 2.4], spread: 0.05, damage: 2, colour: [4.5, 3.6, 2.2] },
    // Badger and Skinny Pete: chatty, and they miss a lot
    beater: { speed: 21, accel: 17, turn: 2.3, fire: [0.6, 1.1], spread: 0.6, colour: [1.2, 3.5, 6.0] },
  },
  traffic: ['suv', 'lowrider', 'beater', 'gusvolvo'],
  civil: ['pollostruck', 'madrigal', 'pestvan', 'balloon'],
  convoy: { escort: 'mikesedan' },
  distress: { civil: 'madrigal', pirates: 'jacks' },
  skirmish: { faction: 'cartel', escort: 'saulcaddy', civil: 'madrigal' },
  pieces: ['roadblock', 'destroyer'],
  law: 'dea',
  police: { faction: 'apd', units: { cop: 'apdcruiser', enforcer: 'deatactical', heavy: 'swattruck', medic: 'apdsupport' } },
  capital: 'pollos',
  capitalShip: 'madrigal', // (a Madrigal freighter jumps in, and Gus's trucks come out of it)
  leviathan: 'bear',
  // DEA agents (Hank's figure), the cartel's gunmen (Tuco's), and Jack's crew
  // (built: there's no model of them)
  troops: { dea: { gun: 'coppistol', figure: { url: '/models/albuquerque/hank.glb' } }, cartel: { gun: 'rifle', figure: { url: '/models/albuquerque/tuco.glb' } }, jackscrew: { gun: 'rifle', figure: { built: 'jackscrew' } } },
  squads: (n) => (n < 1 ? ['dea'] : n < 3 ? ['dea', 'dea', 'cartel'] : n < 4 ? ['dea', 'cartel', 'cartel', 'cartel'] : ['cartel', 'jackscrew', 'jackscrew']),
  ahead: { suv: 3, lowrider: 2, pollostruck: 1, deachopper: 1 },
};

// The same galaxy from the other side: Vader's Star Destroyer flies for the
// Empire, so nothing of the Empire's comes after it. Who hunts it is the
// Rebel Alliance (X-wings, A-wings and Y-wings, Wedge Antilles at their
// head: the galaxy's own numbers for them, galaxy/hunted.js, whose rows these
// are), who jumps in on it is a Rebel blockade runner launching more, who
// comes alone is Gold Leader on a bombing run, and who comes when the
// Alliance has it marked is a strike group. Its friends are the TIEs: a
// wing of them in a long fight, the escort of its convoys. The pirates are
// the same Weequay skiffs, in a faction row of this side's own. On the
// ground it meets the Alliance's troopers and its downed pilots, on the 2017
// game's own bodies. Every ship and body here is one the site already draws.
const IMPERIAL = {
  id: 'imperial',
  label: 'The Galactic Empire',
  crews: ['destroyer'],
  factions: {
    rebellion: { role: 'hunt', weight: 1, kinds: [['xwing', 3], ['awing', 2], ['ywing', 1]], ace: 'redleader', laser: [5.5, 0.6, 0.5], size: [3, 5] },
    // what the Rebel blockade runner launches
    rebelnavy: { role: 'capital', weight: 1, kinds: [['xwing', 2], ['ywing', 1], ['awing', 1], ['rebelmedic', 0.5]], laser: [5.5, 0.6, 0.5], size: [3, 4] },
    // Gold Leader, alone: a Y-wing flown by someone who has done this before
    gold: { role: 'bounty', weight: 1, kinds: [['goldleader', 1]], laser: [5.5, 1.2, 0.4], size: [1, 1] },
    corsairs: { role: 'pirates', weight: 1, kinds: [['skiff', 1]], laser: [6.0, 3.0, 0.6], size: [2, 3] },
    // an Alliance strike group: who comes when the Rebellion has you marked (wanted.js)
    alliance: { role: 'police', weight: 1, kinds: [['rebelpatrol', 2], ['rebelinterceptor', 1], ['rebelbomber', 1], ['rebelmedic', 1]], laser: [5.5, 0.6, 0.5], size: [2, 4] },
  },
  kinds: {
    xwing: { speed: 21, accel: 18, hp: 3, fire: [0.8, 1.5] },
    awing: { speed: 26, accel: 23, hp: 2, fire: [0.6, 1.1], tail: 0.3 },
    // slow, and it means it: one bomb a run
    ywing: { speed: 16, accel: 13, hp: 3, fire: [2.2, 3.2], trait: 'bomber' },
    // Wedge, with the TIE Advanced's numbers: hurt to half, he stops playing
    redleader: { speed: 26, accel: 22, hp: 7, fire: [0.45, 0.8], tail: 0.45, lead: 0.9, spread: 0.8, model: 'xwing', stages: [{ below: 0.5, speed: 29, accel: 25, fire: [0.3, 0.55], tail: 0.8, lead: 0.97 }] },
    // Gold Leader: hurt to half, the guns go quiet and the bombs come
    goldleader: { speed: 22, accel: 18, hp: 8, fire: [0.6, 1.0], tail: 0.3, lead: 0.85, spread: 0.9, model: 'ywing', stages: [{ below: 0.5, trait: 'bomber', fire: [1.4, 2.0], speed: 20 }] },
    skiff: STARWARS.kinds.skiff,
    // the strike group: a patrol X-wing, an A-wing with ion cannons that hold
    // your drive down, a Y-wing with missiles, a transport that keeps them flying
    rebelpatrol: { speed: 22, accel: 19, hp: 2, fire: [0.7, 1.3], model: 'xwing' },
    rebelinterceptor: { speed: 27, accel: 23, hp: 2, fire: [0.6, 1.1], tail: 0.35, trait: 'ion', model: 'awing' },
    rebelbomber: { speed: 17, accel: 14, hp: 6, fire: [0.5, 0.9], spread: 1.1, traits: ['holdoff', 'missile'], model: 'ywing' },
    rebelmedic: { speed: 15, accel: 12, hp: 5, fire: [1.4, 2.2], traits: ['medic', 'holdoff'], model: 'transport' },
  },
  names: { xwing: 'X-wing', awing: 'A-wing', ywing: 'Y-wing', redleader: 'Wedge Antilles', goldleader: 'Gold Leader', skiff: 'Pirate skiff', rebelpatrol: 'Rebel patrol', rebelinterceptor: 'Rebel interceptor', rebelbomber: 'Rebel bomber', rebelmedic: 'Rebel medical transport' },
  allies: {
    tie: { speed: 23, accel: 20, turn: 2.8, fire: [0.9, 1.6], spread: 0.18, colour: [0.5, 5.5, 0.9] },
    // bombers: slow, and their bolts hit hard
    tiebomber: { speed: 21, accel: 16, turn: 2.0, fire: [1.3, 2.1], spread: 0.1, damage: 2, colour: [0.5, 5.5, 0.9] },
    // interceptors: quick, a few passes and gone
    interceptor: { speed: 30, accel: 26, turn: 3.2, fire: [0.6, 1.1], spread: 0.2, stay: 3, tour: 18, colour: [0.5, 5.5, 0.9] },
  },
  traffic: ['tie', 'interceptor', 'tiebomber', 'shuttle', 'destroyer', 'xwing', 'ywing', 'awing'],
  civil: ['freighter', 'transport'],
  convoy: { escort: 'tie' },
  distress: { civil: 'freighter', pirates: 'corsairs' },
  skirmish: { faction: 'rebellion', escort: 'tie', civil: 'transport' },
  pieces: ['destroyer'],
  law: 'rebellion', // (standing.js: whose patrols report you. Nobody's inspectors stop a Star Destroyer but the Rebels' scouts)
  police: { faction: 'alliance', units: { cop: 'rebelpatrol', enforcer: 'rebelinterceptor', heavy: 'rebelbomber', medic: 'rebelmedic' } },
  capital: 'rebelnavy', // what the blockade runner launches
  capitalShip: 'corvette', // (a CR90 jumps in: capitalRules.js's LENGTH has its size)
  leviathan: 'purrgil',
  // the Alliance on the ground: its troopers and its pilots, shot down and still armed
  // (the 2017 game's bodies from the one cast table, as the Empire's are)
  troops: { rebel: { gun: 'rifle', figure: gameTroop('rebel') }, rebelpilot: { gun: 'blaster', figure: gameTroop('rebelpilot') } },
  squads: (n) => (n < 1 ? ['rebel', 'rebel'] : n < 3 ? ['rebel', 'rebel', 'rebelpilot'] : ['rebel', 'rebel', 'rebelpilot', 'rebelpilot']),
  ahead: { xwing: 3, awing: 2, ywing: 1 },
};

// A hunter's hull against the guns' rate (the living cast's lane B,
// 2026-12-13). The rows give hits as they were tuned when a bolt was a
// kill; the guns fire five to eight a second, so a kill was a frame and
// a pack was gone before it could shoot. Every row's hp is PLATING.per
// of that, never under PLATING.floor: a fighter is a moment of holding
// the sights on it, a heavy a second or more, an ace a fight
export const PLATING = { per: 4, floor: 4 };
// And how long a ship lasts is its class's (the space combat design, §4.4; lib/combat/flight/classes.js's `lasts`,
// seconds under fire that is on it): a bot's pilot by pad or by thumb cleared four TIEs in under eight seconds and
// was never shot down, because a fighter was four hits. A kind is never under its class's hull, `lasts` × ON_TARGET
// hits (a fighter's guns land about seven a second held on a target); a row tuned above that (an ace, a rebel with
// shields) keeps its own. A kind with no class, and a corvette or a capital ship (fought by their parts), keep the row's.
export const ON_TARGET = 7;
// Only the gunship for now (the orchestrator's ruling on #2883, way (b), its first step: #3001, 7797934434).
// The bomber was to come with it, but the fight bench's packs fly TIE bombers, and at their class's hull a
// pad's jinking pilot won 27 of 40 against the line's 28 (30 before): it comes with the fighters' step, which
// slows the hunters' hit budget on Normal to pay for the longer fight. A gunship at its class's hull leaves
// every line of the bench where it was.
export const HEAVY = new Set(['gunship']);
export const classHull = (id, tuned = Infinity) => {
  const row = id && HEAVY.has(classOf(id)) ? classRow(id) : null;
  // (and never more than a second of that fire for each hit its row was tuned at: a pickup with a gun on it, tuned
  // as a one-hit kill, is not made a gunship's hull by flying as one)
  return row && !row.parts && Number.isFinite(row.lasts) ? Math.min(Math.round(row.lasts * ON_TARGET), Math.round(tuned * ON_TARGET)) : 0;
};
export const plated = (kind, id = null) => ({ ...kind, hp: Math.max(PLATING.floor, Math.round((kind.hp ?? 1) * PLATING.per), classHull(id, kind.hp ?? 1)) });

// How big a ship flies: the length of the model it is drawn with, nose to tail, from data/hulls.js, as the
// fleet fits it (shipFit.js: along its nose, or the few BY_SPAN by their biggest side, measured so in the
// table), never a number typed here (hunters.sized.test.js). Owed: the rows #3353 gives as it remakes those
// ships; the Federation's gunship is still drawn under the LAAT/i's row's name until its own, `fedgunship`
export const OWED_SIZE = Object.freeze({ evilmortyship: 0.4, krombopulos: 0.42, gunship: 0.44 });
const sized = (kind, v) => {
  const drawn = v.model ?? kind;
  if (Object.hasOwn(OWED_SIZE, drawn)) return { ...v, size: OWED_SIZE[drawn] };
  if (!HULLS[drawn]) throw new Error(`sides.js: ${kind} is drawn as ${drawn}, which hulls.js has no row for`);
  return { ...v, size: mapLength(drawn) };
};
const sizedAll = (rows) => Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, sized(k, v)]));

const finish = (s) => {
  // (their speeds as tuned, at the ship's pace: ship.js's PACE; their hulls
  // against the guns' rate: PLATING)
  s.kinds = Object.fromEntries(Object.entries(pacedAll(sizedAll(s.kinds))).map(([k, v]) => [k, plated(v, v.model && !classRow(k) ? v.model : k)]));
  s.allies = pacedAll(sizedAll(s.allies));
  const roles = new Set(Object.values(s.factions).map((f) => f.role));
  // what the director's events need of a side
  s.has = (need) => roles.has(need) || s.pieces.includes(need) || (need === 'pirates' && Boolean(s.distress.pirates)) || (need === 'leviathan' && Boolean(s.leviathan));
  for (const f of Object.values(s.factions)) f.family = s.id; // (hunterRules.js reads it)
  return s;
};

// (IMPERIAL's skiff row is STARWARS's own, read before either is finished)
export const SIDES = { starwars: finish(STARWARS), rickmorty: finish(RICKMORTY), breakingbad: finish(BREAKINGBAD), imperial: finish(IMPERIAL) };
const ALL = Object.values(SIDES);
const BY_CREW = new Map(ALL.flatMap((s) => s.crews.map((c) => [c, s])));

export const sideFor = (crewId) => BY_CREW.get(crewId) ?? (isTieLaunchCraft(crewId) ? SIDES.imperial : null);
export const sideOf = (crewId) => sideFor(crewId)?.id ?? null;

// Whose space it is where the ship is: a sector of the map that's one
// side's own (layout.js's SECTORS: the Rick and Morty sector is the Rick and
// Morty side's) has that side's hunters, traffic and goings-on, whoever's
// flying; then a generated system held by one of the sides' factions
// (events/holder.js's holder, null for nobody's) has its side's; anywhere
// else, the crew's own side's. sideAt(crewId, sector, holder) → a side;
// crewAt(crewId, sector, holder) → the crew whose side that is (the traffic
// is set by crew: traffic.js setCrew), the crew itself where it's its own.
// lawAt(crewId, holder) → whose law is on you: nobody's (null) where the
// holder is lawless, the holder's side's where it has one, else the crew's
// own (the Rick and Morty pocket's law is the crew's, as ever: no holder)
export const SECTOR_SIDES = { rickmorty: 'rickmorty' };
export const sideAt = (crewId, sector = 'main', holder = null) => SIDES[SECTOR_SIDES[sector]] ?? SIDES[holder?.side] ?? sideFor(crewId);
export const crewAt = (crewId, sector = 'main', holder = null) => {
  const side = sideAt(crewId, sector, holder);
  return !side || sideFor(crewId) === side ? crewId : side.crews[0];
};
export const lawAt = (crewId, holder = null) => (holder && !holder.lawful ? null : (SIDES[holder?.side] ?? sideFor(crewId)));

const sidesOf = (sideId) => (sideId ? [SIDES[sideId]].filter(Boolean) : ALL);
// the hunters' factions (hunterRules.js's shape) and kinds: one side's, or every side's (null: for another pilot's hunters, whoever they are)
export const factionsOf = (sideId = null) => Object.assign({}, ...sidesOf(sideId).map((s) => s.factions));
export const kindsOf = (sideId = null) => Object.assign({}, ...sidesOf(sideId).map((s) => s.kinds));
export const namesOf = (sideId = null) => Object.assign({}, ...sidesOf(sideId).map((s) => s.names));
export const allKinds = Object.keys(kindsOf(null));
// who guards a side's freighter in a skirmish this time: one of its
// `escorts` where it has several friends who would, or its one `escort`
export const escortOf = (side, rand = Math.random) => {
  const list = side?.skirmish?.escorts;
  return list?.length ? list[Math.min(list.length - 1, Math.floor(rand() * list.length))] : (side?.skirmish?.escort ?? null);
};

// every side's allies (wingRules.js's shape, the colour too)
export const alliesOf = (sideId = null) => Object.assign({}, ...sidesOf(sideId).map((s) => s.allies));
export const AHEAD_OF = (side) => side?.ahead ?? {};

// a faction of the side by role ('hunt', 'bounty', 'capital', 'council', 'pirates'), or null
export function pick(side, role, rand = Math.random) {
  if (!side) return null;
  if (role === 'pirates') return side.distress.pirates ?? null;
  if (role === 'capital') return side.capital ?? null;
  const list = Object.entries(side.factions).filter(([, f]) => f.role === role).map(([id, f]) => [id, f.weight ?? 1]);
  return list.length ? weighted(list, rand) : null;
}
// who comes in a long fight
export const wingOf = (side, rand = Math.random) => weighted(Object.keys(side?.allies ?? {}).map((k) => [k, 1]), rand);
// who comes on the n-th squad on the ground
export const squadKinds = (side, n) => side?.squads(n) ?? ['gromflomite'];
