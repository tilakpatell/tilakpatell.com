// Hogwarts, the world module (docs/superpowers/specs/2026-10-21-hogwarts-world-design.md):
// on the world runtime, on the node renderer. The grounds and the castle
// outside (Lane C, world/grounds.js: the land, the Black Lake, the sky and
// the day’s clock, the weather, the castle near and far and its doors), the
// player on foot (play/walk.js) and the rooms behind the doors (rooms/,
// Lane D’s, through rooms/index.js). The rules are pure files under rules/;
// this file composes the drawing (world/) and the player (play/).
//
// Props: { at: an hour (‘dusk’, ‘noon’, ‘night’, ‘18:30’) or a place’s id
// (rules/places.js) to stand at, week (the term’s, a prop until the term
// lands), reduced, cue: () => 'held' while an entry cutscene plays over the
// page (the arrival stands on its first frame till release(), rules/cue.js),
// landing: () => 'smooth' | 'crash' | null, come in by ship from the universe
// map (world/landing.js: the ship comes down live first; held on its first
// frame while the cue holds) }.
//
// Events to the page (rt.events): 'near' { door: { label, verb, key } | null }
// as a door comes into reach or goes (its prompt, key first), 'toast'
// { text } when something has a line to say (a locked door: “Locked. Not
// today.”), 'enter' { room, name } and 'leave' {} as you go into a room and
// out again, 'menu' {} on Esc.
// The world adds: go() (the prompt’s own button: what E does), stick(x, y)
// (the touch stick), enter(roomId, from) and leave() (a room in and out; a
// door does it itself), and `scene`, `walker`, `grounds` for the checks. In
// development, window.__HOGWARTS__ = { state(), place(x, z, yaw), view(at, look),
// go(placeId), time(hour), term(week), dusk(s), world, camera, and devFilm.js’s settle(), light(), puffs(), bare() },
// and window.__FILM__, the film script’s face (devFilm.js’s filmOf).
//
// The term (play/school.js, Lane F) keeps the week, the points and the
// quests and hears everything the world tells the page; the notice board
// (world/noticeBoard.js) stands by where you start, “E Read · The notice
// board”; the world adds school(), feast() and nextYear(), and the
// grounds’ season follows the term’s week.
//
// After dark (Lane F): the dementors come over the Black Lake to whoever
// stands on its shore past the sixth week (world/grounds/dementors.js, on
// the grounds’ own shore, world/terrain.js’s shoreAt), their cold draining
// the light’s shade toward grey (grounds.setCold) and slowing the walk;
// the curfew and the watchers on their rounds (play/curfew.js,
// play/presence.js); the cloak on I; the grounds’ clock going on while a
// room is up (grounds.pass) and put forward to nightfall (grounds.setHour
// with `forward`). The world adds cloak(on), wait(hour) and goTo(id).
//
// The night half (play/night.js, Lane F) keeps the castle’s people on their
// days (rules/people.js) and the world adds map(): the Marauder’s Map’s
// view of everyone and you, on the Map’s frame, read every frame by
// hud/MaraudersMap.jsx; the development hook adds night() for the same.
//
// The wand (play/wandfx.js) is stepped beside the walker: its events
// ('spell', 'toast', 'points', 'wand', 'wheel' and the rest it lists) go to
// the page the same way, and the world adds choose(id) (the wheel's pick)
// and press(name, down) (the touch buttons: 'cast'); the development hook
// adds cast(spell, at) (`at` a thing's id, a point [x, y, z], or nothing:
// what the view points at).
//
// The broom (play/broom.js) lies on the grass where you start: E by it (or
// Accio it to you first) and you're up, the walker put away until you land;
// 'broom' { riding } as you get on and off. Quidditch (play/snitch.js): the
// Snitch alone wherever you are (practice), or a match on the pitch (the
// grounds' pitch's place, until its hoops and stands are built); its events
// 'said', 'match', 'result' and 'points' go to the page. The world adds
// fly(), practice(), match(n) and bubble(el) (the commentator's bubble,
// moved over his box); press(name, down) takes 'rise', 'sink' and 'catch'
// too. The development hook adds fly(), practice(), match(n) and
// quidditch() (the match's state).
//
// The lessons (play/lessons.js): one at a time, started by lesson(id) (the
// Menu's, until the term's lane sends you to them), held where you stand
// until the grounds and the rooms give each its place; they have the E key
// while they run, say what to do next ('objective' { id, text }) and what
// a teacher says ('said', the speaker play/said.js moves over them), and
// when one is done 'lesson' { type: 'lesson', id, quest, done } and its
// 'points'. The development hook adds lesson(id) and lessons() (its state).
//
// The arrival (Lane D, world/arrival.js): the first-years' night on rails,
// from the station across the Black Lake to the boathouse, up the stair and
// into the Great Hall for the Sorting; played on a first visit and from an
// arrival's beat in `at` (?at=hall), its sets anchored to the grounds
// (ANCHORS_C). The rooms (Lane D, rooms/host.js) are built far below as you
// go in, the grounds hidden and their lights down, with a walk of their
// own; Esc is the way out, back where you stood, turned to face out. The
// world adds arrive(at), answer(i), skip() and `arrival`, `rooms`.
//
// Where the rest hooks in (the lanes after the grounds): the arrival
// (Lane D) is a ride before the walk; the rooms register in rooms/index.js
// and load through their doors, the grounds hidden while you’re in one;
// the wand and the broom are players beside the walker (play/), stepped
// where the walker is (Lane E); the term’s week comes from rules/term.js
// (Lane F) through grounds.setWeek.

import * as THREE from 'three';
import { createGroundsHouse } from './world/hooks';
import { createGrounds } from './world/grounds';
import { pinBuildsToContext } from './world/mrtBuild';
import { widenLoader } from './world/vertexFormat';
import { KEYS, createWalker } from './play/walk';
import { createHogwartsPad } from './play/pad';
import { createSchoolSocial, consumeSocialPad } from './play/social';
import { WAND_KEYS, createWand } from './play/wandfx';
import { BROOM_KEYS, createBroom } from './play/broom';
import { airspaceOf, createFlight } from './play/air';
import { keptNear, solidsOf } from './play/solids';
import { createYou } from './play/you';
import { VIEW_CODE } from '../../lib/viewMode';
import { createQuidditch } from './play/snitch';
import { createCards } from './play/glow';
import { createSaid } from './play/said';
import { createLessons } from './play/lessons';
import { createWorldCast } from '../../lib/npc/world';
import { DEMENTORS_ID, WORLD as CAST_WORLD, dementorNote, dementorToast } from './rules/remember';
import { createClassLessons } from './play/classLessons';
import { makeProp, practiceSet } from './play/props';
import { createFeel } from '../../lib/three/feel';
import { ARRIVE, parseAt } from './rules/clock';
import { HALF, placeById } from './rules/places';
import { ANCHORS_C, SPAWN } from './rules/anchors';
import { paced } from './rules/cue';
import { ROOMS } from './rooms/index';
import { ROOM_ORIGIN as ROOM_AT, LOCAL, createRoomHost } from './rooms/host';
import { createArrival } from './world/arrival';
import { arrivalLater } from './arrivalLater';
import { createLanding } from './world/landing';
import { createArrivalGrade } from './world/arrival/grade';
import { SAVE, landsInArrival, migrate } from './rules/save';
import { BEATS, PARTS, excused, rideStep } from './rules/arrival';
import { createNight } from './play/night';
import { createSchool } from './play/school';
import { createNoticeBoard, noticesFor } from './world/noticeBoard';
import { createRoad } from './world/hogsmeade/road';
import { createLandmarkPlay } from './world/landmarkPlay';
import { createCurfew } from './play/curfew';
import { createPresence } from './play/presence';
import { createOthers } from './play/others';
import { createCardSpots } from './play/cards';
import { createGrimoire } from './play/grimoire';
import { createDementors, playNotes } from './world/grounds/dementors';
import { drain, pull } from './rules/dementors';
import { afterHours } from './rules/curfew';
import { shoreAt } from './world/terrain';
import { SPELLS } from './rules/spells';
import { LOCAL as ROOMS_BUILT } from './rooms/host';
import { snowAt } from './rules/hogsmeade';
import { frameYaw, fromRoom } from './rules/paths';
import { warmUntilQuiet } from '../../lib/three/warmNodes';
import { nextFrame } from '../../lib/three/gpuWork';

export { ANCHORS_C, KEYS, SPAWN, solidsOf };

const BOUNDS = { x0: -HALF + 12, x1: HALF - 12, z0: -HALF + 12, z1: HALF - 12 };

// (the night the arrival puts the world's clock on to: the first night, the windows all lit)
const ARRIVAL_NIGHT = 21.5;

// an address’s `at`: an hour, or a place to stand at
export function startOf(at) {
  const hour = parseAt(at);
  const place = hour == null && at ? placeById(String(at)) : null;
  return { hour: hour ?? ARRIVE, at: place ? [place.at[0], place.at[1]] : SPAWN.at, yaw: place ? (place.faces ?? 0) : SPAWN.yaw };
}

// the invisibility cloak, on and off, once you have it (the guide’s keys say so)
export const CLOAK_KEYS = { cloak: ['KeyI'] };
// (V: from behind you, where the castle opens, or out of your own eyes: play/you.js)
export const VIEW_KEYS = { view: [VIEW_CODE] };
const RUN = 3.6; // m/s on foot past which a run is heard down a corridor

export default {
  id: 'hogwarts',
  shading: 'nodes',
  mb: 49, // (WORLD_MB['/hogwarts']: the pack and the entry cutscene's films a visit plays)
  label: 'Hogwarts: the castle on its crag over the Black Lake, its grounds, the lake and the forest’s edge',
  async create(rt, props = {}) {
    const reduced = Boolean(props.reduced);
    // (every model the world loads comes back with its packed vertex attributes widened, WebGPU having no format for them:
    // world/vertexFormat.js; put back when the world is dropped)
    const gltfWas = rt.assets?.gltf;
    if (gltfWas) rt.assets.gltf = widenLoader(gltfWas.bind(rt.assets));
    const tier = rt.quality?.tier ?? 'high';
    const scene = new THREE.Scene();
    // (out past the far hills: the lake’s far shore and the range beyond, 2 km and more)
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 5000);
    const { house } = createGroundsHouse({ edge: [0.1, 0.55] });
    const start = startOf(props.at);
    camera.position.set(start.at[0], 60, start.at[1]);

    const before = new Set(scene.children);
    // (how far the grounds are built, for the page's loading veil: the runtime's 'prepare' events, useWorld's progress)
    const built = (value, step) => rt.events?.emit?.('prepare', { module: 'hogwarts', value, step });
    // (a visit that opens on the arrival: the grounds' scans and growing things wait until its station is
    // showing, released by the step a couple of seconds in; the station needs none of them)
    let release = null;
    let releaseIn = 2; // s of the world's frames
    // (the save read as the arrival reads it, registered first: unregistered, the store hands back its envelope,
    // which read as no save at all, and a returning visitor on the lawn was held as a first one)
    rt.saves?.register?.({ ...SAVE, migrate });
    // (an `at` that is an arrival's beat or part opens on the arrival; any other, a pose on the grounds, does not)
    const known = (at) => Boolean(at) && (PARTS.includes(at) || BEATS.some((x) => x.id === at));
    const after = known(props.at) || landsInArrival(migrate(rt.saves?.get?.(SAVE.key, null))) ? new Promise((r) => (release = r)) : null;
    const grounds = await createGrounds(rt, { scene, camera, tier, house, hour: start.hour, week: Number(props.week) || 1, skip: String(props.skip ?? '').split(',').filter(Boolean), onBuild: (k) => built(k * 0.9, 'load'), after });
    // (what the grounds stand in the scene: hidden under a room, shown on the arrival's lake)
    const outside = scene.children.filter((o) => !before.has(o) && !o.isLight);
    const lights = scene.children.filter((o) => !before.has(o) && o.isLight);
    const post = rt.gfx?.post?.(grounds.passes) ?? null;
    const renderer = rt.gfx?.renderer ?? null;
    // (programs built after a yield read the MRT from the context they are for: world/mrtBuild.js)
    const unpinBuilds = pinBuildsToContext(renderer);
    // (come in by ship from the universe map: it comes down live before you have the walk, world/landing.js)
    const landing = createLanding({ scene, renderer, outcome: props.landing?.() ?? null, tier });

    rt.input?.bind?.({ ...KEYS, ...WAND_KEYS, ...BROOM_KEYS, ...CLOAK_KEYS, ...VIEW_KEYS });
    const readController = createHogwartsPad();
    const touch = { x: 0, y: 0, rise: false, sink: false, catch: false };
    // what the walk stands on and goes round: the grounds (a bridge’s deck or
    // a stair’s step near the height you were at); a room has its own (rooms/host.js)
    let lastY = null;
    // (the castle’s standing parts once; the gates, which open and shut, as they stand; and of them all the
    // ones near you, looked at again once you have gone a few metres or a gate has moved: play/solids.js)
    const castleWalls = solidsOf([...(grounds.castle?.colliders ?? []), ...(grounds.landmarks?.colliders ?? [])]);
    const wallsNear = keptNear();
    // (the air a broom flies, play/air.js; a flat top you came down on is stood on after)
    const space = airspaceOf(grounds, { level: 0 });
    // (what the camera behind a rider is kept out of: the air's towers, not the walk's walls where you took off)
    const aloft = { floorAt: (x, z) => grounds.groundAt(x, z), solids: space.solids };
    const ground = {
      floorAt: (x, z) => space.standOn(x, z) ?? grounds.groundAt(x, z, lastY),
      level: 0,
      bounds: BOUNDS,
      solids: [],
    };
    const walker = createWalker({ camera, world: ground, at: start.at, yaw: start.yaw, reduced });

    // The living cast: who here remembers you from an earlier visit (rules/remember.js),
    // written when the world is left or the page goes.
    const cast = createWorldCast({ world: CAST_WORLD });
    const visitOver = () => cast.flush();
    if (typeof window !== 'undefined') window.addEventListener?.('pagehide', visitOver);

    // what's said before the page listens is held for it (fromScene's way);
    // the term and the night hear everything on its way out (Lane F's `ears`)
    let held = [];
    let ears = null;
    const tell = (type, data = {}) => {
      ears?.(type, data);
      if (held) held.push([type, data]);
      else rt.events?.emit?.(type, data);
    };

    // the term (Lane F, play/school.js): the week, the house points and the
    // quests, kept in tp-hogwarts beside the Sorting's keys; it knows which
    // spells you've learnt, so it's here before the wand. Its hours are the
    // grounds' clock's (world hours since the first day's midnight)
    const hours = () => grounds.clock.t;
    const school = createSchool({ saves: rt.saves, tell, week: props.week ?? null });
    // (the grounds’ season is the term’s week: the snow from the eighth, the spring at the end)
    if (school.week && school.week !== grounds.stats().week) grounds.setWeek(school.week);

    // the wand, and the things beside where you start for it to take hold of;
    // the feel's knocks and punches on the camera after the walk has placed it
    const floorAt = (x, z) => ground.floorAt(x, z);
    const feel = createFeel({ baseFov: camera.fov, calm: reduced });
    // (what the player carries and casts with is theirs in a room too: the wand in hand, its light, its sparks)
    const mine = new Set(scene.children);
    const wand = createWand({ rt, scene, camera, house, houseName: school.house, floorAt, tell, feel, learnt: school.learnt });
    const carried = new Set(scene.children.filter((o) => !mine.has(o)));
    const grimoire = createGrimoire({ rt, saves: rt.saves, tell, wand, room: () => rooms.room, where: () => ({ room: rooms.id ?? null, x: walker.state.x, z: walker.state.z, lit: Boolean(wand.state().lit) }), hours, scene, camera, feel, cards: () => air, others: () => others, house: () => school.house }); // (the spells you find, and duels: play/grimoire.js)
    wand.place(practiceSet({ at: start.at, yaw: start.yaw, floorAt, house, rt }));
    const marks = createLandmarkPlay({ grounds, wand, walker, feel, tell, houseOf: () => school.house ?? arrival.save.house ?? 'gryffindor', makeStone: () => makeProp('stone', { house, rt }), floorAt });

    // the notice board (Lane F, world/noticeBoard.js): to the right of where
    // you come up from the boats, past the practice set, turned to face you
    const boardAt = (() => {
      const [x, z] = [6.8, 2.4];
      const c = Math.cos(SPAWN.yaw);
      const s = Math.sin(SPAWN.yaw);
      const at = [SPAWN.at[0] + x * c - z * s, SPAWN.at[1] - x * s - z * c];
      return { at: [at[0], floorAt(...at), at[1]], yaw: Math.atan2(SPAWN.at[0] - at[0], SPAWN.at[1] - at[1]) };
    })();
    const board = createNoticeBoard({ house, tier, renderer: rt.gfx?.renderer ?? null, ...boardAt });
    scene.add(board.group);
    const boardWalls = board.solids ?? [];
    board.set(school.view());

    // the broom, and Quidditch on it; their motes and the Snitch's glint in a
    // pool of their own (the wand's is busy with its own sparks)
    const air = createCards({ count: 400, parent: scene });
    for (const o of scene.children) if (o === air.mesh || o === air.group) carried.add(o);
    const broom = createBroom({ rt, scene, camera, house, space, feel, reduced, cards: air });
    // (a match on the grounds’ pitch, its stands’ tiers the crowd’s seats: world/grounds/pitch.js; the stage only if there’s none)
    const said = createSaid({ rt, camera, tell });
    const pitchAt = placeById('pitch').at;
    const quidditch = createQuidditch({ rt, scene, camera, house, broom, cards: air, feel, tier, tell, said, pitch: grounds.pitch ?? null, stage: { at: [pitchAt[0], grounds.groundAt(pitchAt[0], pitchAt[1]) + 0.15, pitchAt[1]], yaw: 0 } });

    // the night half (Lane F, play/night.js): the castle’s people on their days
    // for the Marauder’s Map, on the grounds’ clock and the term’s week; the
    // grounds’ frame is the Map’s (rules/places.js), so the walk is read as it is
    const night = createNight({
      timeOf: hours,
      weekOf: () => school.week,
      // (in a room, its walk in its own frame turned onto the Map's: rules/paths.js's ROOM_FRAMES)
      me: () => {
        const rider = quidditch.rider ?? broom.rider;
        if (rider && !rooms.room) {
          // The broom faces +z at zero yaw, the walker faces −z.
          return { x: rider.p[0], z: rider.p[2], yaw: rider.yaw - Math.PI, moving: rider.spd > 0.3 };
        }
        const inRoom = Boolean(rooms.room && rooms.walker);
        const w = inRoom ? rooms.walker.state : walker.state;
        const [x, z] = inRoom ? fromRoom(rooms.id, rooms.frame([w.x, w.z])) : [w.x, w.z];
        return { x, z, yaw: w.yaw + (inRoom ? frameYaw(rooms.id) : 0), moving: w.speed > 0.3, inside: inRoom ? rooms.id : null };
      },
    });

    // (flying wherever you like, play/air.js: the broom on the lawn and where it lies when you land, your own on B
    // once the lesson’s flown, the rings and the hats)
    const flight = createFlight({ rt, scene, house, broom, wand, walker, school, tell, space, floorAt, cards: air, inside: () => Boolean(rooms.room), reduced });
    const { fly, landed, nearBroom } = flight;
    // (Buckbeak's ride goes out over the lake and round the castle, high over its towers)
    const lakeAt = placeById('lake').at;
    const places = { lake: [lakeAt[0], 0, lakeAt[1]], castle: [0, 120, -50] };
    const lessons = createLessons({ rt, scene, camera, house, houseName: school.house, wand, broom, walker, floorAt, tell, said, cards: air, feel, figure: null, fly, places, grimoire, cast });
    // where a lesson is held: until the grounds and the rooms give each its
    // place, a stretch of the lawn by where you start; you're put there
    const STATION = { at: [start.at[0] + 2, start.at[1] + 5], yaw: -Math.PI / 2 };
    const lesson = (id) => {
      walker.place(STATION.at, STATION.yaw);
      return lessons.start(id, { p: [STATION.at[0], floorAt(...STATION.at), STATION.at[1]], yaw: STATION.yaw });
    };
    const heldAct = new Set(); // (E's codes held last step: a lesson hears it let go)

    let shown = null; // the prompt the page has
    let fixed = null; // { at, look }: the development hook’s view, for the checks’ poses
    let unfilm = () => {}; // (the film’s face taken away: devFilm.js, in development)
    let act = false;
    let busy = false; // (a room loading: the doors wait)
    // (the page's menu up with nobody else here, still(): the frame that is on screen stands, and no more are
    // asked for until it closes; the arrival's ride waits under it too, the boats where they were)
    let stilled = false;
    // (the prompt's own button: the broom at your feet before the grounds' doors)
    const nearBoard = () => !broom.riding && !rooms.room && board.near(walker.state.x, walker.state.z);
    // (the road to Hogsmeade, world/hogsmeade/road.js: a fingerpost where it leaves the grounds, the village’s door)
    const road = createRoad({ rt, ground: (x, z) => grounds.groundAt(x, z), tier });
    scene.add(road.group);
    const nearRoad = () => !broom.riding && !rooms.room && road.near(walker.state.x, walker.state.z);
    const go = () => {
      if (nearBroom()) fly();
      else if (nearBoard()) tell('board', {});
      else if (nearRoad()) enter(road.door.room);
      else act = true;
    };

    // the rooms behind the doors (Lane D, rooms/host.js): built far below as
    // you go in, the grounds hidden and their lights down while you're inside;
    // a door's room is the registry's (rooms/index.js) or the host's own
    // (what's hidden under a room: whatever is showing as you first go in, the
    // grounds and the things on the lawn, the broom and the pitch alike, but
    // not what you carry nor the arrival's own (it hides its sets itself) nor a
    // light (the host dims the grounds'; hiding one would build every shader
    // again); and only that, so what was hidden already stays hidden coming
    // out; a room gone into from another keeps the list it had)
    const under = [];
    let arrivalOwn = new Set();
    // (every room is told the house and the Sorting’s password, the common rooms’ doors ask for it; and
    // the hour, the week, the snow and what you’ve found, Hogsmeade’s rooms read them; and the world’s clock,
    // the staff’s rooms read whose day has them there now: rooms/staff/shell.js)
    const social = createSchoolSocial({ rt, camera, scene, tell, objective: () => school.view().objective });
    const detachSocial = typeof window !== 'undefined' ? social.attach(window) : null;
    // (a room’s code: the registry’s loader or the host’s own. Asked for as its door’s prompt shows, once a
    // room, so it is in hand at the key press; a fetch that fails is quiet, the door says “Locked” when tried)
    const loadRoom = (id) => (ROOMS[id] ?? LOCAL[id])?.load?.();
    const fetched = new Set();
    const fetchAhead = (id) => {
      if (!id || fetched.has(id)) return;
      fetched.add(id);
      try {
        Promise.resolve(loadRoom(id)).catch(() => {});
      } catch {
        // (a loader that throws as it is asked: the same, quiet)
      }
    };
    const rooms = createRoomHost({ rt, scene, camera, house, tier, reduced, outside: under, lights, tell, load: loadRoom, context: () => ({ attitude: social.attitude, house: arrival.save.house, password: arrival.save.password, hour: grounds.hour, clock: hours, week: school.week, snow: snowAt(school.week), houseName: school.house, found: school.found() }), out: () => world.out(), lesson: (id, at) => classes.start(id, at), grade: (inside) => grounds.indoors?.(inside) });
    const hostEnter = rooms.enter;
    rooms.enter = (...args) => {
      if (!rooms.room) under.splice(0, under.length, ...scene.children.filter((o) => o.visible && !o.isLight && !carried.has(o) && !arrivalOwn.has(o)));
      return hostEnter(...args);
    };
    const classes = createClassLessons({ lessons, rooms, origin: ROOM_AT, keys: KEYS.act });
    let back = null; // where you stood outside, turned to face out
    // (`from`: the door gone in by, its id, or the host's own options: where to stand, whether to walk)
    const enter = async (id, from = {}) => {
      const opts = typeof from === 'string' ? { from } : (from ?? {});
      if (busy || rooms.room) return false;
      busy = true;
      back = { at: [walker.state.x, walker.state.z], yaw: walker.state.yaw + Math.PI };
      try {
        return Boolean(await rooms.enter(id, opts));
      } catch {
        tell('toast', { text: 'Locked. Not today.' });
        return false;
      } finally {
        busy = false;
      }
    };
    const leave = () => {
      if (!rooms.room) return false;
      rooms.leave();
      if (back) walker.place(back.at, back.yaw);
      back = null;
      return true;
    };
    // the Great Hall as the term has it: the hourglasses at every house’s
    // points, the twelve trees at Christmas, and at the leaving feast the
    // tables laid and the banners in the colours of the house that won
    // (and any other room with a notice board, a common room’s, gets the week’s notices pinned to it)
    const dress = (settle = false) => {
      if (!rooms.room?.set) return;
      const v = school.view();
      if (rooms.id !== 'greatHall') rooms.room.set({ notices: noticesFor(v).notes });
      else rooms.room.set({ points: v.totals, settle, christmas: v.christmas, ...(v.leaving && v.feasted ? { feast: true, cup: v.standings[0]?.house ?? null } : {}) });
    };
    // the leaving feast: in the Great Hall, wherever you were; the Cup’s card comes with it
    const feast = async () => {
      if (arrival.active) return null;
      const cup = school.feast();
      if (!cup) return null;
      if (rooms.id !== 'greatHall') await enter('greatHall', { props: { feast: true, points: cup.totals, cup: cup.winner } });
      dress();
      return cup;
    };
    // the night (Lane F): the dementors at the shore past the sixth week, the
    // curfew in the castle after 21:00 with Filch, his cat, the prefects and
    // Snape walking their rounds where you can see them, and the cloak
    const dementors = createDementors({ rt, scene, house, floorAt, shoreAt, reduced });
    const presence = createPresence({ rt, scene, house });
    // the Chocolate Frog cards hidden in the room you go into (play/cards.js)
    const cardSpots = createCardSpots({ tell });
    let cloaked = false;
    const wear = (on) => {
      if ((on && !school.cloak) || on === cloaked) return;
      cloaked = on;
      tell('cloak', { on });
    };
    // back to bed (caught, or fainted): your common room once it’s built, until then the boats
    const toBed = () => {
      tell('cut', {});
      wear(false);
      if (ROOMS_BUILT[school.house]) {
        // (led there: the term doesn’t count it as your common room found)
        tell('led', {});
        rooms.enter(school.house).catch(() => {});
        return;
      }
      if (rooms.room) rooms.leave();
      walker.place(SPAWN.at, SPAWN.yaw);
    };
    const curfew = createCurfew({ attitude: social.attitude, tell, onCaught: toBed });
    // the three remember earlier nights on the shore (rules/remember.js), each callback once a visit
    const nightMemory = {};
    const toast = (e) => dementorToast(e.type, cast.recall(DEMENTORS_ID), nightMemory) ?? e.toast;
    let coldWas = 0;
    const dementorsStep = (dt) => {
      const h = hours();
      const out = !rooms.room && !broom.riding;
      const events = dementors.step(dt, { week: school.week, day: Math.floor(h / 24), hour: h % 24, player: { x: walker.state.x, z: walker.state.z }, inside: out ? null : (rooms.id ?? 'broom') });
      for (const e of events) {
        const note = dementorNote(e);
        if (note) cast.note(DEMENTORS_ID, { authored: true }, note);
        if (e.type === 'come') tell('toast', { text: toast(e) });
        else if (e.type === 'faint') {
          tell('toast', { text: toast(e) });
          toBed();
        } else if (e.type === 'driven') {
          tell('toast', { text: toast(e) });
          tell('driven', {});
          playNotes(rt);
        }
      }
      const cold = dementors.cold;
      ground.pace = pull(cold);
      // (the house look’s shade drained toward grey as they close: the grounds’ light takes it)
      grounds.setCold(drain(cold));
      if (Math.abs(cold - coldWas) > 0.04 || (cold === 0 && coldWas !== 0)) {
        coldWas = cold;
        tell('cold', { k: Math.round(cold * 100) / 100 });
      }
    };
    // the curfew where you are, and the watchers walking their rounds in the room you’re in
    let feasted = false; // (excused the curfew: the arrival's end, while you stay in the hall: rules/arrival.js)
    let riding = false;
    let lastNow = null; // (the frame's time the runtime last handed the step)
    const nightWatch = (dt) => {
      const v = night.view();
      const s = rooms.room ? rooms.walker?.state : walker.state;
      const people = night.people();
      feasted = excused(feasted, { ended: riding && !arrival.active, room: rooms.id ?? null });
      riding = arrival.active;
      if (!feasted) curfew.step(dt, { hour: hours() % 24, player: { x: v.me.x, z: v.me.z, inside: v.me.inside ?? null, cloak: cloaked, lit: Boolean(wand.state().lit), running: (s?.speed ?? 0) > RUN }, figures: people, house: school.house });
      grimoire.step(dt);
      presence.step(dt, { room: rooms.id, origin: ROOM_AT, floorAt: rooms.room?.floorAt ?? (() => 0), people, night: v.night, filch: curfew.filch });
    };
    // (time on to an hour: the Menu’s “Wait for nightfall”; the clock only ever goes forward)
    const waitFor = (hour) => {
      const now = hours();
      if (afterHours(now % 24)) {
        tell('toast', { text: 'It’s dark already.' });
        return false;
      }
      // (the grounds’ clock put forward to the hour: today’s, or tomorrow’s if it’s gone)
      grounds.setHour(hour, { forward: true });
      return true;
    };
    // Things to do’s “Go there”: a classroom’s lesson in its room; the Patronus, once learnt, the water’s edge after dark
    // (a lesson held in a classroom: into the room, and to the lesson's place there, its door acted as E at it
    // would; lesson() held each on the lawn's stretch instead. The duelling club has no place in its room.)
    const CLASSROOM = { charms: 'charms', potions: 'potions', boggart: 'defence', patronus: 'defence' };
    const goTo = (id) => {
      if (CLASSROOM[id] && (id !== 'patronus' || !school.knows('patronus'))) {
        enter(CLASSROOM[id]).then((inside) => inside && rooms.room?.doors?.find((d) => d.id === `lesson:${id}`)?.act());
        return;
      }
      if (id !== 'patronus') return;
      waitFor(21.5);
      // (the strand below the greenhouses: walked down from the lawn until the water is at your feet)
      let edge = [150, 40];
      while (shoreAt(edge[0], edge[1]) > 3 && edge[1] < 400) edge = [edge[0], edge[1] + 2];
      walker.place(edge, 0);
      tell('toast', { text: 'Down to the water’s edge, then, and wait.' });
    };

    // (the term hears everything from here on; what it says back dresses the
    // board and the Great Hall, and its week is the grounds’ season)
    ears = (type, data) => {
      school.hear(type, data);
      if (type === 'school') {
        board.set(data);
        if (school.week !== grounds.stats().week) grounds.setWeek(school.week);
      }
      if (type === 'school' || type === 'room') dress(type === 'room');
      if (type === 'room') cardSpots.dress(rooms.room, data?.id ?? null, { house: school.house, found: school.cards });
      if (type === 'patronus') dementors.patronus();
      grimoire.hear(type, data);
    };

    // the arrival (Lane D, world/arrival.js) on the grounds' lake: its sets built when it is first played, not at
    // every boot (arrivalLater.js: a visitor already sorted never sees them)
    // (the ride's own night over the grounds', world/arrival/grade.js: on as it begins, off once it is over)
    const arrivalGrade = createArrivalGrade({ grounds, house });
    const arrival = arrivalLater(() => {
      const beforeArrival = new Set(scene.children);
      const made = createArrival({ rt, scene, camera, house, tier, reduced, anchors: ANCHORS_C, heightAt: (x, z) => grounds.groundAt(x, z), sky: grounds.sky, lake: outside, lampCrest: grounds.lake?.lampCrest, hide: [], rooms, tell, saves: rt.saves, night: () => {
          grounds.setHour(ARRIVAL_NIGHT);
          arrivalGrade.on();
        }, dim: (k) => grounds.dim?.(k) });
      arrivalOwn = new Set(scene.children.filter((o) => !beforeArrival.has(o)));
      return made;
    }, rt.saves);
    // (an entry cutscene playing over the page: props.cue() says 'held' till its dissolve, and the ride stands on its first frame till then, rules/cue.js)
    let cued = props.cue?.() === 'held';
    const cueHeld = () => cued && props.cue?.() === 'held';
    // (a first visit come in by ship: the arrival once the ship is down and you have stood by it)
    let arriveAfter = Boolean(landing) && !known(props.at) && landsInArrival(arrival.save);
    if (!landing && (known(props.at) || landsInArrival(arrival.save))) arrival.start(known(props.at) ? props.at : null, { held: cued });
    // you, from behind (play/you.js): kept up in a room, as the others are
    const you = createYou({ rt, scene, camera, house: () => school.house ?? null, wand: wand.carried });
    carried.add(you.group);
    let eyeNow = null; // what the step left the camera as, for the draw: you.frame's `on`
    let drawDt = 0;
    const turnView = () => tell('view', { seen: you.turn() });
    const others = createOthers({ rt, scene, house: () => school.house ?? null, look: house, floorAt, rooms, origin: ROOM_AT, walker: () => walker.state, rider: () => broom.rider, away: () => arrival.active || quidditch.playing, keep: carried }); // (the other students online: play/others.js)

    built(0.9, 'load');
    const world = {
      // (and, on a ride's first shot, the station's figures: the runtime holds its loading veil for both, 4 s at most)
      ready: Promise.all([rt.gfx?.compile?.(scene, camera), arrival.opening, landing?.ready]),
      // The grounds made whole behind the page's veil, before they're shown:
      // what stands round where you start brought in first (grounds.settle:
      // the near cells, the trees and rocks in their pools, the landmarks'
      // models), then everything in the scene drawn out of sight, the hidden
      // and the far side of the lake too, again each frame until the pipeline
      // guard has nothing left to build (lib/three/warmNodes). The first frame
      // seen is whole and builds no shader, and the broom, the wand's light and
      // the lessons' props don't stop the walk the first time they're shown.
      // “Go in anyway” (its 'prepare-skip') goes in with what is made.
      async prepare(onProgress, { alive: live = () => true } = {}) {
        let skipped = false;
        const off = rt.events?.on?.('prepare-skip', (e) => e?.module === 'hogwarts' && (skipped = true));
        const alive = () => live() && !skipped;
        try {
          // (what stands round where you start first: the trees, the rocks, the landmarks' models)
          // (held for a cutscene, at half the slice a frame: rules/cue.js)
          await grounds.settle({ alive, frame: paced(nextFrame, cueHeld), onShare: (k) => onProgress(0.9 + 0.03 * k, 'load') });
          if (!alive()) return;
          await warmUntilQuiet({ renderer, draw: () => world.draw(), roots: [scene], alive, frame: paced(nextFrame, cueHeld), onLeft: (left, most) => onProgress(0.93 + 0.04 * (most > 0 ? 1 - left / most : 1), 'shaders') });
        } finally {
          off?.();
        }
      },
      resize(w, h) {
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
      },
      step(dt, input, now) {
        // A dialog owns the pad while it is up, including the press that
        // closes it; the world's own keyboard and pointer still work as before.
        const blocked = typeof document !== 'undefined' && (document.hidden || (document.hasFocus && !document.hasFocus()) || Boolean(document.activeElement?.closest?.('input, textarea, select, [contenteditable="true"]')) || [...document.querySelectorAll('[aria-modal="true"], #guide-panel, [data-pad-menu], .hud-menu-list, .hogwarts-list[role="dialog"]')].some((el) => el.getClientRects().length));
        const canSpeak = !blocked && rooms.room && !rooms.hold && !arrival.active && !lessons.active && !grimoire.duelists?.active && !cloaked && !(typeof document !== 'undefined' && document.querySelector('.hw-wheel[role="menu"], .hogwarts-choices'));
        if (social.step(dt, input, Boolean(canSpeak), rooms.room?.group)) input = consumeSocialPad(input);
        const controller = readController(input, dt, blocked);
        input = controller.input;
        const padTouch = blocked ? { x: 0, y: 0, rise: false, sink: false, catch: false } : controller.stick ? { ...touch, x: controller.stick.x || touch.x, y: controller.stick.y || touch.y } : touch;
        if (release && (releaseIn -= dt) <= 0) {
          release();
          release = null;
        }
        // (the ride's frame on the wall's time, rules/arrival.js's rideStep)
        const wall = rideStep(dt, now, lastNow);
        lastNow = now;
        const pressed = (name) => (KEYS[name] ?? CLOAK_KEYS[name] ?? VIEW_KEYS[name] ?? []).some((c) => input?.pressed?.has?.(c));
        eyeNow = null;
        drawDt += dt;
        if (pressed('view')) turnView();
        const awake = Boolean(input?.pressed?.size || input?.pointer?.drag);
        others.step(dt);
        // (a ride over: its sets are let go a few seconds on, arrivalLater.js)
        if (!arrival.active) {
          arrivalGrade.off();
          arrival.idle(dt);
        }
        // (the ship you came in on, down live: the landing holds the camera, the walk waits; held on its
        // first frame while the entry’s cover is over the page, and at its end you stand beside the ship)
        if (landing?.active) {
          eyeNow = landing.drive(dt, { camera, walker, ground, held: cueHeld(), tell });
          grounds.step(dt, { at: null, act: false, awake });
          if (landing.done && arriveAfter) arrival.start(null);
          arriveAfter &&= !landing.done;
          return;
        }
        landing?.after(dt);
        // (the arrival on its rails: the grounds go on round it, the walk waits)
        if (arrival.active) {
          riding = true;
          eyeNow = false;
          // (Esc on the ride is the page's menu too: the boats wait under it, still(), unless you are online)
          if (pressed('menu')) tell('menu');
          arrival.step(wall, (name) => (name === 'skip' ? input?.pressed?.has?.('Enter') || (!blocked && input?.tapped?.a) : pressed(name)));
          if (!rooms.room) grounds.step(wall, { at: null, act: false, awake });
          return;
        }
        // (inside a room: its walk and its life; Esc is the way out, back where you came in.
        // The world’s time goes on in there: the people walk, the term counts, the curfew bites)
        if (rooms.room) {
          if (pressed('menu')) world.leave();
          else classes.room(dt, input, padTouch, pressed, camera);
          // Escape and an exit door can both return to the grounds during this frame.
          if (!rooms.room) return;
          const rw = rooms.hold ? null : rooms.walker;
          if (rw) eyeNow = { feet: [rw.state.x, rw.world.floorAt(rw.state.x, rw.state.z), rw.state.z], yaw: rw.state.yaw, vx: rw.state.vx, vz: rw.state.vz, world: rw.world };
          if (pressed('cloak')) wear(!cloaked);
          // (a room standing in the world, the Astronomy Tower’s top: the grounds go on round it)
          if (Array.isArray(rooms.room.origin)) grounds.step(dt, { at: null, act: false, awake });
          else grounds.pass(dt);
          night.step(dt);
          school.step(dt, hours());
          nightWatch(dt);
          dementorsStep(dt);
          cardSpots.step(dt);
          return;
        }
        classes.outside();
        if (controller.previous || controller.next) {
          const current = SPELLS.findIndex((spell) => spell.id === wand.state().active);
          const offset = controller.next ? 1 : -1;
          wand.choose(SPELLS[(current + offset + SPELLS.length) % SPELLS.length].id);
        }
        if (pressed('cloak')) wear(!cloaked);
        if (pressed('menu')) tell('menu');
        // (the walls near you, and the gates as they stand: kept until you are 4 m on, a gate has opened or
        // shut, or a ship has come to rest; the 3,000 circles are gone through then, not every frame)
        const s0 = walker.state;
        const gates = grounds.doors?.colliders() ?? [];
        const wreck = landing?.solids() ?? [];
        let stands = `${wreck.length}`;
        for (const g of gates) stands += `|${g.id}`;
        ground.solids = wallsNear(s0.x, s0.z, stands, () => [...castleWalls, ...boardWalls, ...solidsOf(gates), ...wreck]);
        const stick = input?.stick ?? touch;
        const pad = { x: controller.stick?.x || (blocked ? 0 : stick.x || touch.x), y: controller.stick?.y || (blocked ? 0 : stick.y || touch.y), rise: padTouch.rise, sink: padTouch.sink, catch: padTouch.catch };
        // (a lesson has E while it runs; let go of it is its too)
        const lessonAct = pressed('act') && lessons.act(true);
        if (lessons.active && KEYS.act.some((c) => input?.pressed && !input.keys?.has?.(c) && heldAct.has(c))) lessons.act(false);
        heldAct.clear();
        for (const c of KEYS.act) if (input?.keys?.has?.(c)) heldAct.add(c);
        let landedAt = null;
        // (a check’s fixed view holds the camera where it was put; the walk waits)
        if (fixed) {
          eyeNow = false;
          camera.position.set(...fixed.at);
          camera.lookAt(...fixed.look);
        } else if (quidditch.playing) {
          quidditch.step(dt, input, pad);
          eyeNow = { seat: broom.seat, world: aloft };
        } else if (broom.riding) {
          const r = broom.step(dt, input, pad);
          if (r?.landed) {
            landed(r.landed, r.yaw);
            landedAt = r.landed;
          } else eyeNow = { seat: broom.seat, world: aloft };
        } else if (!lessons.holds) {
          if (pressed('act') && !lessonAct) go();
          walker.step(dt, input, pad);
          const w = walker.state;
          eyeNow = { feet: [w.x, ground.floorAt(w.x, w.z), w.z], yaw: w.yaw, vx: w.vx, vz: w.vz, world: ground };
        }
        lessons.step(dt, input, pad, { rider: broom.rider, landed: landedAt });
        said.update();
        feel.update(dt, camera);
        wand.step(dt, input);
        night.step(dt);
        school.step(dt, hours());
        nightWatch(dt);
        dementorsStep(dt);
        air.update(dt, camera);
        const s = walker.state;
        lastY = ground.floorAt(s.x, s.z);
        const out = grounds.step(dt, { at: broom.riding ? null : [s.x, lastY, s.z], act: act && !busy, awake });
        act = false;
        flight.step(dt, input, { busy: Boolean(fixed) || lessons.holds || quidditch.playing });
        // (the one prompt: the broom at your feet before the grounds' doors, none while you fly)
        const atDoor = out.prompt ? { label: out.prompt.name, verb: out.prompt.verb, key: out.prompt.key } : null;
        const prompt = broom.riding ? null : nearBroom() ? { label: 'The broom', verb: 'Fly', key: 'E' } : nearBoard() ? { label: 'The notice board', verb: 'Read', key: 'E' } : nearRoad() ? road.door : atDoor;
        if ((prompt?.label ?? null) !== (shown?.label ?? null) || (prompt?.verb ?? null) !== (shown?.verb ?? null)) {
          shown = prompt;
          tell('near', { door: prompt });
          // (a door to a room: its code fetched now, ahead of the key)
          if (prompt) fetchAhead(prompt === road.door ? road.door.room : prompt === atDoor ? out.to : null);
        }
        if (out.toast) tell('toast', { text: out.toast });
        if (out.enter) enter(out.enter.room, { from: out.enter.from });
        marks.after(out, s);
      },
      draw(f) {
        const r = f?.renderer ?? renderer;
        // (the picture from behind you, the play left at your eye: play/you.js)
        const back = you.frame(drawDt, eyeNow);
        drawDt = 0;
        if (!rooms.room || Array.isArray(rooms.room.origin)) grounds.beforeDraw(r);
        // (the bloom by the hour’s eye, rules/clock.js’s glowAt: at night its line comes down to where a candlelit pane is over it)
        const bloom = post?.parts?.bloom;
        if (bloom?.threshold) {
          const g = grounds.glow;
          bloom.threshold.value = g.threshold;
          bloom.strength.value = g.strength;
          if (bloom.knee) bloom.knee.value = g.threshold / 3;
        }
        if (post) post.render();
        else r?.render(scene, camera);
        back();
      },
      // (every frame, but under the page's menu when it has said to hold still: the frame just drawn is the
      // last until the menu closes, a resize or the runtime's own kick aside)
      wants: () => !stilled,
      // the page's menu up with nobody else in the world (HogwartsWorld.jsx): hold the picture; let go, and
      // the page asks the runtime for a frame (rt.invalidate), which steps on from here with no time lost
      still(on) {
        stilled = Boolean(on);
        // (the ride's wall time starts again from the next frame: the wait under the menu is not a stall to make up)
        if (!stilled) lastNow = null;
      },
      scene,
      walker,
      grounds,
      get room() {
        return rooms.room ? rooms.id : null;
      },
      anchor: () => camera.position.toArray(),
      // (the pace’s step: the runtime draws the picture softer, the grounds let go of the mirror and the blades)
      lowerQuality: (level) => grounds.lower(level),
      update() {},
      attached() {
        const was = held ?? [];
        held = null;
        for (const [type, data] of was) rt.events?.emit?.(type, data);
        // (the page shows its HUD from here, the ride's or the grounds', never the one and then the other)
        rt.events?.emit?.('heard', {});
      },
      // V's turn, for the Menu's item: behind you, or your own eyes ('view' says which)
      turnView,
      // the prompt's own button (a room's door while you're in one), and the touch stick
      go: () => (rooms.room ? rooms.act() : go()),
      // a word typed into the HUD's card: a password, a riddle's answer
      word: (text) => rooms.word(text),
      stick(x, y) {
        touch.x = x;
        touch.y = y;
      },
      // into a room (rooms/host.js), by its door's id or the host's options
      enter,
      // the arrival: the Menu's “The arrival”, the Sorting card's answers, Enter's skip
      arrive: (at = null) => arrival.start(at),
      // the entry cutscene’s dissolve (or the scene gone): the arrival rides on from its first frame, and the world prepares at its own pace
      release() {
        cued = false;
        return arrival.release();
      },
      answer: (i) => arrival.answer(i),
      skip: () => arrival.skip(),
      arrival,
      // out of a room: back into the one it was gone into from, else out to the grounds
      leave() {
        if (rooms.back()) return true;
        return world.out();
      },
      // out of the castle to the grounds, whatever room you're in, back where you stood, turned to face out
      out: () => leave(),
      rooms,
      wand,
      grimoire,
      online: (get) => others.online(get), // (the page's room of the other students: HogwartsWorld.jsx)
      // the Marauder’s Map’s view of everyone (hud/MaraudersMap.jsx reads it every frame)
      map: () => night.view(),
      // the night’s: the cloak on and off (the page’s chip), and time on to an hour
      cloak: (on = !cloaked) => wear(on),
      wait: (hour = 21.5) => waitFor(hour),
      goTo,
      // the term's view for the HUD, and the leaving feast held (the Menu's, until the Great Hall holds it)
      school: () => school.view(),
      feast,
      nextYear: () => school.nextYear(Math.floor(hours() / 24)),
      // the wheel's pick, and the touch buttons held and let go
      choose: (id) => wand.choose(id),
      press(name, down) {
        if (name === 'cast') wand.press(down);
        else if (name in touch) touch[name] = down;
      },
      fly,
      // (B, the Menu's Fly and the touch button: your broom called, or on it, down gently)
      summon: () => flight.summon(),
      flight,
      practice: () => {
        if (!broom.riding) fly();
        quidditch.start({ practice: true });
      },
      match: (n = 1) => {
        if (!broom.riding) fly();
        quidditch.start({ n });
      },
      bubble: (el) => said.bubble(el),
      lesson,
      lessons,
      // (a choice on the HUD's card: a room's that asked, the Room of Requirement's, else the lesson's)
      pick: (n) => (rooms.room?.pick ? rooms.room.pick(n) : lessons.pick(n)),
      broom,
      quidditch,
      dispose() {
        detachSocial?.();
        rt.input?.unbind?.();
        arrivalGrade.off();
        arrival.dispose();
        landing?.dispose();
        rooms.dispose();
        board.dispose();
        road.dispose();
        dementors.dispose();
        visitOver();
        if (typeof window !== 'undefined') window.removeEventListener?.('pagehide', visitOver);
        presence.dispose();
        others.dispose();
        you.dispose();
        cardSpots.dispose();
        grimoire.dispose();
        wand.dispose();
        quidditch.dispose();
        lessons.dispose();
        broom.dispose();
        flight.dispose();
        air.dispose();
        grounds.dispose();
        post?.dispose?.();
        unpinBuilds();
        if (gltfWas) rt.assets.gltf = gltfWas;
        if (typeof window !== 'undefined' && window.__HOGWARTS__?.world === world) delete window.__HOGWARTS__;
        unfilm();
      },
    };

    if (import.meta.env?.DEV && typeof window !== 'undefined') {
      // the checks' view of it: where you are, what's in reach, how many times the walls near you have been
      // looked at (play/solids.js's keptNear), the hour, and the last frame's draws and triangles
      const state = () => {
        const r = renderer?.info?.render ?? {};
        const s = walker.state;
        return { at: [s.x, lastY ?? 0, s.z].map((v) => Math.round(v * 100) / 100), yaw: s.yaw, pitch: s.pitch, speed: s.speed, near: shown?.label ?? null, walls: wallsNear.runs, room: rooms.id ?? null, hour: grounds.hour, week: grounds.stats().week, tier, calls: r.drawCalls ?? r.calls ?? 0, triangles: r.triangles ?? 0, memory: renderer?.info?.memory ?? null };
      };
      const roomView = (name) => {
        const p = rooms.room?.poses?.[name];
        if (!p) return null;
        // (a room standing in the world has its own origin: the Astronomy Tower's top)
        const o = Array.isArray(rooms.room.origin) ? rooms.room.origin : ROOM_AT;
        rooms.walker && (rooms.walker.place([p.at[0] + o[0], p.at[2] + o[2]], 0));
        camera.position.set(p.at[0] + o[0], p.at[1] + o[1], p.at[2] + o[2]);
        camera.lookAt(p.look[0] + o[0], p.look[1] + o[1], p.look[2] + o[2]);
        rooms.hold = true;
        return p;
      };
      const goTo = (id) => {
        const p = placeById(id);
        if (p) walker.place([p.at[0], p.at[1] + (p.kind === 'door' ? 4 : 0)], p.kind === 'door' ? (p.faces ?? 0) + Math.PI : walker.state.yaw);
        return Boolean(p);
      };
      // (the film script’s face, window.__FILM__, and its parts in this hook: devFilm.js)
      const film = await import('./devFilm');
      const face = film.filmOf({ world, grounds, scene, renderer, camera, wand, view: (at, look) => (fixed = at ? { at, look } : null) });
      window.__HOGWARTS__ = {
        world,
        renderer,
        // (the eye itself, for a check that looks at one figure from where no walk or ride stands)
        camera,
        state,
        place: (x, z, yaw) => {
          fixed = null;
          walker.place([x, z], yaw);
        },
        // (a camera put anywhere, a boat on the lake among them, looking at a point; view(null) gives the walk
        // back; or, in a room, view(name): stand at one of the room's named views, its eye and where it looks)
        view: (at, look) => {
          if (typeof at === 'string') return roomView(at);
          fixed = at ? { at, look } : null;
          return null;
        },
        // (room(id): go in; info(): the room's own count; arrive(at): the arrival from a beat; arrival(): where it is)
        room: (id, opts) => rooms.enter(id, opts).then((r) => r?.info?.() ?? null),
        info: () => rooms.room?.info?.() ?? null,
        arrive: (at) => arrival.start(at),
        arrival: () => arrival.info(),
        // (the landing, at t seconds in: world/landing.js)
        landing: (t) => landing?.seek(t),
        answer: (i) => arrival.answer(i),
        go: goTo,
        time: (h) => grounds.setHour(parseAt(h) ?? Number(h)),
        // (Lane A’s: s seconds into the first night’s dusk)
        dusk: (sec) => grounds.setHour(ARRIVE + sec / 60),
        knot: marks.knock,
        cast: (spell, at) => wand.cast(spell, at),
        wand: () => wand.state(),
        curfew: () => curfew.state(),
        dementors: () => dementors.state(),
        // (the living cast's memory of this visit and the last: lib/npc/world.js)
        memory: () => cast,
        presence: () => presence.info(),
        // (eye(at, look): the camera held at a point looking at another, in a room, for the checks)
        eye: (at, look) => {
          rooms.hold = true;
          if (rooms.walker) rooms.walker.place([at[0] - ROOM_AT[0], at[2] - ROOM_AT[2]], Math.atan2(-(look[0] - at[0]), -(look[2] - at[2])));
          camera.position.set(...at);
          camera.lookAt(...look);
        },
        cloak: (on) => wear(on),
        wait: (hour) => waitFor(hour),
        night: () => night.view(),
        school: () => school.view(),
        // (the term’s week, and the grounds’ season with it)
        term: (w) => {
          school.setWeek(w);
          grounds.setWeek(w);
        },
        hear: (type, data) => tell(type, data),
        fly: () => world.fly(),
        air: () => flight.state(),
        practice: () => world.practice(),
        match: (n) => world.match(n),
        lesson: (id) => world.lesson(id),
        lessons: () => lessons.state(),
        quidditch: () => ({ ...quidditch.state(), rider: broom.rider && { p: broom.rider.p.map((v) => Math.round(v * 10) / 10), spd: Math.round(broom.rider.spd * 3.6), mode: broom.rider.mode } }),
        ...film.hookOf(face, wand), // (the film script’s: devFilm.js)
      };
      unfilm = film.expose(face);
    }
    return world;
  },
};
