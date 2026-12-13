// C-137's lookup tables, and where the next thing to do is (goalOf): pure,
// read by ./RmWorld.jsx and its HUD. Moved out of RmWorld.jsx unchanged.
import { local } from '../../../lib/hooks';
import { HOTSPOTS, LINKS, PLAN } from './rules';
import { DESTINATIONS, DIAL, destinationById, isPlanet } from './dimensions/destinations';
import { dialFirst } from './portalGun';
import { gameGoal } from './dimensions/gameGoal';
import { POSTERS } from './town/plan';
import { saved } from './saved';

const { postersRead } = saved(local);
// what opens over the page, and the task playing it ticks off (each toy's onUsed)
export const PLACES = {
  cable: { title: 'Interdimensional cable', where: 'The Smiths’ living room', task: 'cable' },
  butter: { title: 'The butter robot', where: 'The breakfast table', task: 'butter' },
  meeseeks: { title: 'Mr. Meeseeks box', where: 'Rick’s worktable', task: 'meeseeks' },
  plumbus: { title: 'The plumbus factory', where: 'Rick’s garage', task: 'plumbus' },
  portalpanic: { title: 'Portal panic', where: 'The cabinet in Rick’s garage', task: 'portalpanic' },
  quiz: { title: 'Mr. Goldenfold’s pop quiz', where: 'Harry Herpson High' },
  bench: { title: 'Rick’s bench', where: 'Rick’s garage', wait: 'Clearing a space on the bench…' },
  roy: { title: 'Roy: A Life Well Lived', where: 'Blips and Chitz', full: true },
  sewer: { title: 'Pickle Rick’s sewer run', where: 'The agency', full: true, wait: 'Down the drain…' },
  cabinet1: { title: 'Space Mortyball', where: 'Blips and Chitz', full: true, wait: 'Switching the cabinet on…' },
  cabinet2: { title: 'Plumbus Smash', where: 'Blips and Chitz', full: true, wait: 'Switching the cabinet on…' },
  cabinet3: { title: 'Cronenberg Crush', where: 'Blips and Chitz', full: true, wait: 'Switching the cabinet on…' },
  mic: { title: 'Get Schwifty', where: 'The Get Schwifty show', task: 'schwifty', full: true, wait: 'The heads are tuning in…' },
};
export const AREA_NAME = {
  street: 'The Smiths’ street',
  house: 'The Smith house',
  upstairs: 'Upstairs',
  garage: 'Rick’s garage',
  school: 'Mr. Goldenfold’s classroom',
  annex: 'The alien street',
  arcade: 'Blips and Chitz',
  basement: 'Rick’s clone lab',
  mindblowers: 'Morty’s Mind Blowers',
  oval: 'The Oval Office',
  diner: 'Shoney’s',
  wong: 'Dr. Wong’s office',
  szechuan: 'Szechuan Palace',
  herpson: 'The Herpson',
  ...Object.fromEntries(DESTINATIONS.map((d) => [d.id, d.name])),
};
// what talking to someone does, beyond what they say: a thing to do, done
export const TALK_DONE = { president: 'president', dineragent: 'diner', therapy: 'wong', ...Object.assign({}, ...DESTINATIONS.map((d) => d.done)) };
// whom a talk is to, where its hotspot isn't named for them (rules.js's PEOPLE)
export const TALK_TO = { therapy: 'drwong' };
// and the achievements a talk earns
export const TALK_UNLOCK = { therapy: 'wong', ...Object.assign({}, ...DESTINATIONS.map((d) => d.unlock)) };
// the places left in a hurry (./dimensions/destinations.js's `escape`), by
// the hotspot that starts the clock: the Purge Planet's siren, Customs'
// scanner, the wedding's toast
export const FREEZE_SPOTS = new Set(DESTINATIONS.filter((d) => d.freeze).map((d) => d.freeze.spot));
export const ESCAPES = Object.fromEntries(DESTINATIONS.filter((d) => d.escape).map((d) => [d.escape.spot, { ...d.escape, area: d.id }]));
// and what using a hotspot tells its place's builder
// (and the town's own: the Meeseeks at the park's gate starts the Mega Seed rush, ./town/seeds.js;
// Szechuan Palace's guard, the sauce rush, ./town/sauce.js; The Herpson's seat, its reel, ./town/herpson.js)
export const ACTS = Object.assign({ seedrush: ['street', 'seeds'], 'sz-guard': ['szechuan', 'sauce'], 'hp-seat': ['herpson', 'reel'], courier1: ['street', 'courier1'], courier2: ['street', 'courier2'], courier3: ['street', 'courier3'] }, ...DESTINATIONS.map((d) => Object.fromEntries(Object.entries(d.acts).map(([spot, name]) => [spot, [d.id, name]]))));
// and the things done by using every one of a set of hotspots (the simulation's slips), by each hotspot
export const COLLECT = Object.assign({}, ...DESTINATIONS.filter((d) => d.collect).map((d) => Object.fromEntries(d.collect.spots.map((spot) => [spot, { ...d.collect, area: d.id }]))));

// the prompt for each thing Morty can be next to
export const linkVerb = (l) =>
  l.kind === 'portal' ? 'Step through' : l.kind === 'exit' ? 'Go out' : l.kind === 'stairs' ? (l.to === 'upstairs' ? 'Go up' : 'Go down') : l.kind === 'hatch' ? (l.to === 'basement' ? 'Go down' : 'Climb up') : 'Go in';
export const PROMPT = {
  ...Object.fromEntries(LINKS.map((l) => [`link:${l.id}`, { kind: 'link', id: l.id, name: l.label, verb: linkVerb(l), link: l }])),
  ...Object.fromEntries(HOTSPOTS.map((h) => [`spot:${h.id}`, { kind: 'spot', id: h.id, name: h.label, verb: h.verb, spot: h }])),
  cruiser: { kind: 'cruiser', id: 'cruiser', name: 'Rick’s space cruiser', verb: 'Board' },
  land: { kind: 'land', id: 'land', name: 'Open ground', verb: 'Land' },
};

// Where the next thing to do is, for the map's marker: the area and the spot
// in it, and from anywhere else, the way towards it.
export const GOAL = { cable: ['house', 'spot:cable'], butter: ['house', 'spot:butter'], meeseeks: ['garage', 'spot:meeseeks'], plumbus: ['garage', 'spot:plumbus'], portalpanic: ['garage', 'spot:portalpanic'], quiz: ['school', 'spot:quiz'], fly: ['street', 'cruiser'], portal: ['garage', 'link:garage-portal'], dial: ['garage', 'spot:dial'], basement: ['garage', 'link:garage-hatch'], roy: ['arcade', 'spot:roy'], roy55: ['arcade', 'spot:roy'], president: ['street', 'spot:president'], oval: ['garage', 'link:garage-oval'], diner: ['diner', 'spot:dineragent'], mindblowers: ['mindblowers', 'spot:chair'], rickall: ['house', 'spot:egg'], wong: ['wong', 'spot:therapy'], ...Object.fromEntries(DESTINATIONS.flatMap((d) => d.tasks.map((t) => [t.id, [d.id, `spot:${Object.keys(d.done).find((k) => d.done[k] === t.id) ?? d.escape?.after ?? d.escape?.spot ?? d.goal}`]]))), sewer: ['agency', 'spot:sewer'], cabinet: ['arcade', 'spot:cabinet2'], chase: ['street', 'cruiser'], pond: ['street', 'spot:pond'], posters: ['street', 'spot:poster1'], mortyball: ['arcade', 'spot:cabinet1'], crush: ['arcade', 'spot:cabinet3'], seedrush: ['street', 'spot:seedrush'], sauce: ['szechuan', 'spot:sz-guard'], errands: ['street', 'spot:courier1'] };
// (every destination on the dial is through the garage's portal; the other planets are landed on from the universe map)
export const DIALLED = new Set(DIAL.map((d) => d.id));
export const toDest = (via) => Object.fromEntries(DESTINATIONS.filter((d) => !isPlanet(d.id) || DIALLED.has(d.id)).map((d) => [d.id, via]));
export const WAY = {
  street: { house: 'house-door', upstairs: 'house-door', garage: 'garage-door', basement: 'garage-door', mindblowers: 'garage-door', oval: 'garage-door', school: 'school-door', diner: 'diner-door', wong: 'wong-door', szechuan: 'szechuan-door', herpson: 'herpson-door', annex: 'garage-door', arcade: 'garage-door', ...toDest('garage-door') },
  house: { street: 'front', upstairs: 'stairs-up', garage: 'kitchen-garage', basement: 'kitchen-garage', mindblowers: 'kitchen-garage', oval: 'kitchen-garage', school: 'front', diner: 'front', wong: 'front', szechuan: 'front', herpson: 'front', annex: 'kitchen-garage', arcade: 'kitchen-garage', ...toDest('kitchen-garage') },
  garage: { street: 'garage-exit', house: 'garage-kitchen', upstairs: 'garage-kitchen', basement: 'garage-hatch', mindblowers: 'garage-hatch', oval: 'garage-oval', school: 'garage-exit', diner: 'garage-exit', wong: 'garage-exit', szechuan: 'garage-exit', herpson: 'garage-exit', annex: 'garage-portal', arcade: 'garage-portal', ...toDest('garage-portal') },
  basement: { mindblowers: 'basement-mind' },
  annex: { arcade: 'arcade-door' },
};
export const OUT = { upstairs: 'stairs-down', school: 'school-exit', annex: 'annex-portal', arcade: 'arcade-exit', basement: 'basement-ladder', mindblowers: 'mind-door', oval: 'oval-portal', diner: 'diner-exit', wong: 'wong-exit', szechuan: 'szechuan-exit', herpson: 'herpson-exit', ...Object.fromEntries(DESTINATIONS.map((d) => [d.id, `${d.id}-portal`])) };
// (`act`: the world's api.act, for where a place's game has got to, `done`
// the tasks done: ./dimensions/gameGoal.js; `dialled` where the gun's set)
export function goalOf(next, s, planet = null, act = null, done = [], dialled = null) {
  if (s.flying) return null;
  // (a rush under way where he is, the Mega Seeds in the street or the sauce in Szechuan Palace: its next mark, whatever's next, or if nothing is)
  const rush = !planet && act?.(s.area, 'rushGoal');
  if (rush) return rush;
  // (on a planet with everything there done, or a clock running to get back out: its portal home; from C-137, a planet's not pointed at)
  if (!next || (planet && s.escape?.area === planet.id)) return planet ? PROMPT[`link:${planet.id}-portal`].link : null;
  // (a place's clock running: its portal home, whatever's next)
  if (s.escape?.area === s.area && PROMPT[`link:${s.area}-portal`]) return PROMPT[`link:${s.area}-portal`].link;
  if (s.duel) return null; // (in a fight: it comes to him)
  if (!GOAL[next.id]) return null; // (a game the map has no spot for)
  const [to, key] = GOAL[next.id];
  if (isPlanet(to) && to !== s.area && !DIALLED.has(to)) return null;
  if (to === s.area) {
    if (key === 'cruiser') return { x: s.c.x, z: s.c.z };
    // (the posters: the nearest one not yet read)
    if (next.id === 'posters') {
      const read = postersRead();
      const left = POSTERS.filter((p) => !read.includes(p.id));
      const near = left.reduce((a, p) => (!a || Math.hypot(p.x - s.m.x, p.z - s.m.z) < Math.hypot(a.x - s.m.x, a.z - s.m.z) ? p : a), null);
      if (near) return PROMPT[`spot:${near.id}`].spot;
    }
    // (a game under way: where it's got to, not where it began)
    const d = destinationById(to);
    const play = d && act && gameGoal(d, { used: s.used, done, task: next.id, power: d.power && act(to, 'power'), find: d.find && act(to, 'find'), deal: d.deal && act(to, 'deal'), sequence: d.sequence && act(to, 'sequence'), climb: d.climb && act(to, 'climb') });
    const p = (play && PROMPT[`spot:${play}`]) || PROMPT[key];
    return p.link ?? p.spot;
  }
  const id = WAY[s.area]?.[to] ?? OUT[s.area];
  // (the garage portal goes where the gun's set: set elsewhere, the gun on the bench first)
  if (id === 'garage-portal' && dialled && dialFirst(to, dialled)) return PROMPT['spot:dial'].spot;
  return PROMPT[`link:${id}`]?.link ?? null;
}

// the room of the plan he's in, by name, or null
export const roomAt = (area, x, z) => PLAN.find((r) => r.area === area && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)?.name ?? null;

// what's said when a place's clock runs out before he's back through its portal
export const LATE = 'Out of time. Back to where you came in, and try it again.';

// and where the cruiser can't come down
export const CANT_LAND = 'Can’t land here. Slow right down over open ground, clear of the doors: the road or a front lawn.';
// what's said of the street's fight
export const FIGHT_SAYS = {
  provoked: 'You shot a Federation patrol, Morty. Now it’s shooting back.',
  down: 'Patrol down. Another one’ll be round in a minute.',
  grounded: 'The deflectors are gone: the engines are out for ten seconds.',
};
