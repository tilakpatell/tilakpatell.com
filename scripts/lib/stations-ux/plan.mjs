// What scripts/stations-ux-shots.mjs shoots, and how it is asked: every station screen a visitor meets, a surface
// at a time, each surface a fixed, named list of states (the space stations lane's UX audit, 17 December 2026;
// docs/superpowers/evidence/space-stations/README.md). Pure, tested in plan.test.mjs. The arguments and the names
// of what is written are the combat UI lane's (scripts/lib/combat-ui/plan.mjs on #3305), so the two audits read
// alike and the desktop runner's line is the same.
//
//   SURFACES: [{ id, what, hands, states: [{ id, what, each?, only?, hands? }] }], in the order of work; a state with
//     `each` is shot once a thing of that kind the page has (a room of the layout, a spot), as `<id>-<its id>`; with
//     `only`, at those stations or families alone; with `hands`, by those hands alone
//   PLANS: the twenty generated stations' plans, `<family>-<archetype>`
//   HOMES: the six home stations, in the map's order; FAMILIES: the generated stations' families shot
//   HANDS: 'keys' (and the mouse), 'pad' (a standard controller), 'touch' (a finger on a supported tablet)
//   statesOf(surface) → its states; surfaceById(id) → the surface
//   absentAtStart() → [{ surface, state, why }]: the states known before a shot not to exist, with their reason
//   parseArgs(argv, env) → { surfaces, stations, hands, part, sizes, quality, out, port, tag, serve, patience }
//   sizeOf('1180x820t') → { width, height, touch, scale?, name }: a size ending in `t` is a tablet by touch; `@1.5` a
//     device scale (a visitor's 4K screen is 2560x1440@1.5)
//   shotName({ surface, n, state, size, quality, tag?, plate? }) → '<surface>/<nn>-<state>-<size>-<quality>[-<tag>][-plate].png'

export const HOMES = Object.freeze(['home', 'experience', 'projects', 'resume', 'contact', 'terminal']);
// (the universe's own, Rick and Morty's (the Curve's kit) and Star Wars' (the weathered kit): places/stationKit.js's
// FAMILIES, stationPlansCurve.js, stationPlansWeathered.js), and the sector each is parked in, in sectors
// (scripts/lib/dock-walk.mjs's SECTOR): dock-check.mjs's own, the Curve Rift's and the Maelstrom's centres
// (src/components/universe/neighbourhoods.js)
export const FAMILIES = Object.freeze(['own', 'rm', 'sw']);
export const FAMILY_SECTOR = Object.freeze({ own: [0, 0, 3], rm: [-392000 / 120000, 0, -55000 / 120000], sw: [401000 / 120000, 0, 54000 / 120000] });
export const HANDS = Object.freeze(['keys', 'pad', 'touch']);

const st = (id, what, more = {}) => Object.freeze({ id, what, ...more });
const ALL = HANDS;

// a home station, from parked by its bay to on foot in it
// (at the start, far, near and parked each picture carries where the station is on the screen, and a `-bare` picture
// of the same moment with the side panel hidden by its own button)
const homeApproach = (h) => [
  st(`${h}-start`, 'the map as it opens, before the ship is put anywhere: where the station is on the screen'),
  st(`${h}-start-bare`, 'the same with the side panel hidden'),
  st(`${h}-far`, 'the station ahead from about ten of its lengths, before the ship is parked: what the page shows'),
  st(`${h}-far-bare`, 'the same with the side panel hidden'),
  st(`${h}-near`, 'at the edge of the dock’s reach: when the first prompt comes'),
  st(`${h}-near-bare`, 'the same with the side panel hidden'),
  st(`${h}-parked`, 'parked by the bay’s mouth on the map: the dock’s line and the place card'),
  st(`${h}-parked-bare`, 'the same with the side panel hidden'),
  st(`${h}-card-scrolled`, 'the place card scrolled to its foot (its Market and refinery below the fold)', { only: ['home', 'terminal'] }),
  st(`${h}-dock-by-card`, 'the place card’s own dock button pressed, beside the key'),
  st(`${h}-way-asked`, 'the way in asked as the ship runs in, on a first visit: walk the station, or straight to its page'),
  st(`${h}-way-asked-kept`, 'the way in asked with the kept way (tp-home-way) set to the page'),
  st(`${h}-way-page`, 'the other way taken, straight to the page: the dive, the page, the Landed card'),
  st(`${h}-flown-in`, 'flown into the mouth by hand, nose in'),
  st(`${h}-crash-dive`, 'flown into the station’s body: the dive to the page'),
  st(`${h}-seal`, 'the bay’s doors shutting on the ship and its air let in, the film’s caption'),
  st(`${h}-lift`, 'the lift taking the ship up into the station while the inside is built'),
  st(`${h}-arrived`, 'out on foot by the ship: the first prompt, the HUD on foot'),
];
// a home station walked, from its lobby to the launch
const homeInside = (h) => [
  st(`${h}-room`, 'each room of the station’s layout, stood in at its south end looking north', { each: 'room' }),
  st(`${h}-directory`, 'the lobby’s directory of the site’s pages, read'),
  st(`${h}-todo`, 'the station’s things to do, its list opened at the lobby’s board'),
  st(`${h}-todo-anywhere`, 'the list by its key and by a controller’s B, away from the board'),
  st(`${h}-todo-done`, 'every row done and the prize paid', { only: ['terminal'] }),
  st(`${h}-first-person`, 'through your own eyes (P), the mouse captured and let go: what Esc does at each step'),
  st(`${h}-talk`, 'someone of the station’s cast faced: their prompt, then their line'),
  st(`${h}-use`, 'a use spot faced: its prompt, then the sheet or the act it opens', { each: 'spot' }),
  st(`${h}-card`, 'an exhibit’s card opened'),
  st(`${h}-screen`, 'before the screen into the classic page: its prompt'),
  st(`${h}-r-far`, 'R pressed far from the screen: the blink, the walk, the dolly, and a walking key pressed during it'),
  st(`${h}-page`, 'the classic page come up over the dock, with the card on the page and its way back'),
  st(`${h}-page-walk`, 'the page’s card: “Walk the station” pressed'),
  st(`${h}-back`, 'back from the page to the bay: the air let out, the doors opening'),
  st(`${h}-launch`, 'the launch out of the bay, flying again'),
  st(`${h}-by-the-ship`, 'by the ship on foot: the prompt to board, then the lift and the launch'),
  st(`${h}-leave-menu`, 'the menu’s Leave the station, if a home station has it'),
];
// every generated station's plan (places/stationPlans*.js), parked by and run into at 1920 × 1080 by the keys only
export const PLANS = Object.freeze([
  ...['farming', 'frontier', 'grave', 'haven', 'industry', 'military', 'mining', 'research'].map((k) => `own-${k}`),
  ...['farming', 'frontier', 'industry', 'military', 'mining', 'research'].flatMap((k) => [`rm-${k}`, `sw-${k}`]),
]);
// a generated station of a family, from parked by it to on foot in its bay
const dockApproach = (f) => [
  st(`${f}-parked`, 'parked by the station’s mouth: the dock’s line, the place card'),
  st(`${f}-market-tab`, 'the place card’s Market tab, from outside'),
  st(`${f}-hangar-and-shop`, 'the place card’s “Hangar and shop” pressed from outside', { only: ['own'] }),
  st(`${f}-run-in`, 'the run in onto the mouth, before the field'),
  st(`${f}-lift`, 'the lift down into the station, its lamps counting the build down'),
  st(`${f}-arrived`, 'out on foot by the ship in the hangar bay'),
];
// the universe's own station walked whole: every room that has an interface of its own
const OWN_INSIDE = [
  st('own-lobby-outfitter', 'the lift lobby’s outfitter: its prompt, then its counter'),
  st('own-shipyard', 'the Shipyard the outfitter opens'),
  st('own-concourse-job-board', 'the concourse’s job board: its prompt, then the deliveries and orders'),
  st('own-stall', 'a stall’s counter: the goods, the ship’s money and hold, the hands’ keys'),
  st('own-haggle', 'a counter haggled: the vendor’s line over the rows'),
  st('own-bought-loader', 'a good bought, the loader taking it to the ship'),
  st('own-sold', 'a good sold at a stall'),
  st('own-sold-elsewhere', 'the good bought here sold at a second station: the journey across two'),
  st('own-delivery-taken', 'a delivery taken at the job board'),
  st('own-delivery-handed-in', 'the delivery handed in at the second station'),
  st('own-work-made', 'something made at the workshop’s bench'),
  st('own-repair', 'the ship repaired at the bench, come in damaged'),
  st('own-stall-falcon', 'a counter under the Falcon’s skin'),
  st('own-stall-cruiser', 'a counter under the cruiser’s skin'),
  st('own-exchange', 'the exchange’s terminals: the whole board'),
  st('own-bar-bartender', 'the bartender: a tip and where a good is wanted'),
  st('own-workshop-bench', 'the workshop’s bench: the works, the repairs and the cover'),
  st('own-type-room', 'the station type’s own room (an ore hall, a greenhouse, a lab…), which has no interface of its own'),
  st('own-leave-menu', 'the flight menu’s Leave the station, from inside'),
  st('own-launch', 'boarded by the ship: the lift up and the launch, flying again'),
];
// the other families: what the family’s look and voice change
const familyInside = (f) => [
  st(`${f}-stall`, 'a stall’s counter in the family’s look and money'),
  st(`${f}-haggle`, 'a counter haggled: the vendor’s line in the family’s voice'),
  st(`${f}-bartender`, 'the bartender in the family’s voice'),
];

export const SURFACES = Object.freeze([
  { id: 'home-approach', what: 'the six home stations, from parked by the bay to on foot inside', hands: ALL, states: HOMES.flatMap(homeApproach) },
  { id: 'home-inside', what: 'the six home stations walked, to the classic page and the launch', hands: ALL, states: HOMES.flatMap(homeInside) },
  { id: 'dock-approach', what: 'a generated station of each family, from parked to on foot in its bay; every plan parked by and run into', hands: ALL, states: [...FAMILIES.flatMap(dockApproach), ...PLANS.flatMap((k) => [st(`plan-${k}-parked`, `the ${k} plan parked by: where the dock parks the ship, where the mouth is`, { hands: ['keys'] }), st(`plan-${k}-run-in`, `the ${k} plan run into: what the ship runs into`, { hands: ['keys'] })])] },
  { id: 'dock-inside', what: 'a generated station walked: its stalls, services, loader and leaving', hands: ALL, states: [...OWN_INSIDE, ...FAMILIES.filter((f) => f !== 'own').flatMap(familyInside)] },
  {
    id: 'galaxy-port',
    what: 'the Star Wars galaxy’s ports: the system panel’s Market tab',
    hands: ALL,
    states: [
      st('port-panel', 'the system’s panel at a port, before its Market'),
      st('port-market', 'the port’s Market tab: the goods, the ship’s money and hold'),
      st('port-bought', 'a good bought at the port'),
      st('port-sold', 'a good sold at the port'),
    ],
  },
  {
    id: 'menus',
    what: 'what reaches a station from elsewhere',
    hands: ALL,
    states: [
      st('flight-menu-market', 'the flight menu’s Market, parked by a station'),
      st('flight-menu-market-away', 'the flight menu’s Market away from any station: what it says'),
      st('nav-map-stations', 'the nav map where it shows the home stations and a generated station'),
      st('chart-station', 'the chart with a station picked'),
      st('chart-route', 'a course routed to a station, its line on the HUD'),
      st('guide-home-station', 'the guide’s page of a home station’s keys, for the hands in use'),
      st('guide-docked', 'the guide’s page of a generated station’s keys on foot'),
      st('saved-visit', 'a saved visit reopened while inside a station: where the page opens'),
    ],
  },
  {
    id: 'refused',
    what: 'every way a station says no',
    hands: ['keys'],
    states: [
      st('hull-too-large', 'a hull no pad holds, parked by a station: its line, holding off outside'),
      st('failed-seal', 'a home bay’s seal failed (the inside not built): the doors open again, the ship let down'),
      st('hard-landing', 'a home bay taken too fast: the three cut shots and the stop'),
      st('lift-held', 'the lift held past its time with a lamp going round, the inside not ready'),
      st('too-little-money', 'a good bought with too little money: the counter’s answer'),
      st('hold-full', 'a good bought with the hold full: the counter’s answer'),
      st('contraband-at-military-post', 'a military post’s counter: no contraband sold, and contraband offered to it'),
      st('haggle-walked-away', 'a vendor walked away from on the third counter'),
      st('station-with-no-bay', 'parked by a station with no bay: what the dock’s line says'),
    ],
  },
  {
    id: 'once',
    what: 'states shot once: less motion asked for, the light theme, a wide screen',
    hands: ['keys'],
    states: [
      st('reduced-home-landing', 'a home landing with less motion asked for: what still moves'),
      st('reduced-screen-walk', 'the walk through the screen with less motion asked for'),
      st('reduced-dock', 'a generated dock with less motion asked for'),
      st('light-screen-room', 'a home station’s screen room in the site’s light theme'),
      st('light-page-card', 'the page’s card in the site’s light theme'),
      st('wide-parked-card', '3440 × 1440: parked with the place card'),
      st('wide-counter', '3440 × 1440: a counter'),
      st('wide-home-sheet', '3440 × 1440: a home station’s sheet'),
      st('wide-page-card', '3440 × 1440: the page with its card'),
    ],
  },
  {
    id: 'phones',
    what: 'two phones at every way into a station: each must stop at Classic before anything loads',
    hands: ['touch'],
    states: ['phone-small', 'phone'].flatMap((p) => [
      st(`${p}-direct-link`, 'the universe’s own address opened on a phone'),
      st(`${p}-saved-visit`, 'a saved visit inside a station reopened on a phone'),
      st(`${p}-test-address`, 'a check’s address (the quality and the flags the scripts use) opened on a phone'),
      st(`${p}-station-link`, 'a link to a home station’s page opened on a phone, upright and on its side'),
      st(`${p}-from-classic`, 'the classic page’s way into the universe pressed on a phone'),
    ]),
  },
]);

export const surfaceById = (id) => {
  const s = SURFACES.find((x) => x.id === id);
  if (!s) throw new Error(`no such surface: ${id} (there are ${SURFACES.map((x) => x.id).join(', ')})`);
  return s;
};
export const statesOf = (id) => surfaceById(id).states;

// known before a shot is taken; the rest are found absent, or not, by the run
export function absentAtStart() {
  return [
    ...['seal', 'lift'].map((p) => ({ surface: 'home-approach', state: `projects-${p}`, why: 'Projects lands its ships in its own hangar (places/hangarRun.js, dockStates.js’s `hangar`): no doors to seal and no lift, the ship stops on the deck you walk.' })),
  ];
}

export function parseArgs(argv, env = {}) {
  const a = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) a[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
  const list = (v, d) => String(v ?? d).split(',').map((s) => s.trim()).filter(Boolean);
  const ids = SURFACES.map((s) => s.id);
  const surfaces = list(a.surfaces, ids.join(','));
  const unknown = surfaces.filter((s) => !ids.includes(s));
  if (unknown.length) throw new Error(`no such surface: ${unknown.join(', ')} (there are ${ids.join(', ')})`);
  const stations = list(a.stations, HOMES.join(','));
  const away = stations.filter((s) => !HOMES.includes(s));
  if (away.length) throw new Error(`no such home station: ${away.join(', ')} (there are ${HOMES.join(', ')})`);
  const sizes = list(a.sizes, '1920x1080,1366x768,1180x820t,820x1180t');
  sizes.forEach(sizeOf);
  // (the hands at a size with no t: a size with one is a tablet, its hands a finger)
  const hands = list(a.hands, 'keys');
  const bad = hands.filter((h) => !['keys', 'pad'].includes(h));
  if (bad.length) throw new Error(`--hands are keys and pad (a tablet's finger is a size ending in t): ${bad.join(', ')}`);
  return {
    hands,
    surfaces,
    stations,
    sizes,
    quality: list(a.quality, 'low'),
    // (on the owner's desktop the proof runner says where pictures go, OUT: what is written anywhere else is not collected)
    out: String(env.OUT || a.out || 'lab/stations-ux-shots'),
    port: Number(a.port ?? env.PORT ?? 5173),
    tag: a.tag && a.tag !== true ? String(a.tag) : null,
    // (a dev server of its own, hot reload off: one restarted under a run reloads its page)
    serve: a.serve === true || a.serve === 'true',
    // (`where`: a home station's start, far, near and parked alone, with where it is on the screen; a short pass)
    part: a.part && a.part !== true ? String(a.part) : null,
    // (every wait on the wall's clock multiplied, as the dock's checks take it: a frame drawn in software is slow)
    patience: Number(a.patience ?? 1),
  };
}

export function sizeOf(s) {
  const m = /^(\d+)x(\d+)(t?)(?:@(\d+(?:\.\d+)?))?$/.exec(s);
  if (!m) throw new Error(`a size is <w>x<h>, with t on the end for a tablet by touch and @<scale> for a device scale: ${s}`);
  return { width: Number(m[1]), height: Number(m[2]), touch: m[3] === 't', ...(m[4] ? { scale: Number(m[4]) } : {}), name: s };
}

export function shotName({ surface, n, state, size, quality, tag = null, plate = false }) {
  return `${surface}/${String(n).padStart(2, '0')}-${state}-${size}-${quality}${tag ? `-${tag}` : ''}${plate ? '-plate' : ''}.png`;
}
