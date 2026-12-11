// The arrival (the design’s §4.2): the first-years’ night, on rails. Hogsmeade
// station with the train steaming and Hagrid’s lantern; down to the water
// and across the Black Lake in the boats, the castle coming up lit over the
// water with the moon over the Astronomy Tower and, once, the giant squid’s
// arm; in under the cliff to the harbour, up the long stair to the great
// doors and McGonagall; the Great Hall under its candles; and the Sorting.
// Three to four minutes with nobody touching anything (rules/arrival.js’s
// clock), skippable with Enter once seen (straight to the steps), opened at
// a beat by ?at= (the hall: ?at=hall), and cut, never glided, under reduced
// motion.
//
// The world module hands over its scene, camera and the shore’s pieces; this
// drives the camera on shots.js’s shots, shows each part’s set, and tells
// the page what happens. Events (tell): 'arrival' { on, part, beat, skippable },
// 'line' { who, name, text }, 'ask' { q }, 'answered' { q, a, by },
// 'sorted' { house, second, password, wand, said }, 'end' {}.
//
//   createArrival({ rt, scene, camera, house, tier, reduced, anchors, heightAt,
//     sky, lake: [objects shown on the lake], hide: [the shore’s own boats],
//     rooms (rooms/host.js), tell, saves, night(), dim(k) })
//     night(): the world’s clock put on to the night; dim(k): the world’s moon and sky light at k of themselves
//     → { active, held, start(at, { held }?), release(), skip(), answer(i), step(dt, pressed), info(), dispose() }
//   held (the entry cutscene’s cue, docs/architecture/cutscenes.md): the ride stands on its first
//   frame, its clock at 0, drawn for real under the film with no black in front of it (what it shows
//   links its shaders there, as the cover would have had it do in the black); release() starts it
//   from there, without the first beat’s fade in from black: the film’s dissolve was its way in

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { ASK_AT, BEATS, END, answerRide, canSkip, newRide, rideAt, skipRide, stepRide } from '../rules/arrival';
import { sort } from '../rules/sorting';
import { wandFor } from '../rules/wand';
import { NAMES, say } from '../rules/lines';
import { SAVE, blank, migrate, withArrival, withLanding, withSorting } from '../rules/save';
import { ANCHORS_A, along, boatsAt, moonFor, routeOf, shotFor, squidAt } from './arrival/shots';
import { createFlotilla } from './arrival/flotilla';
import { createBank } from './arrival/bank';
import { release } from './arrival/build';
import { createCliff, createMist, createSquid } from './arrival/water';
import { createStation } from './arrival/station';
import { createSteps } from './arrival/steps';
import { createHat } from './arrival/hat';
import { createRoomKit } from '../rooms/kit';
import { LOCAL, ROOM_ORIGIN } from '../rooms/host';
import { forgetCrowds, prebake } from '../cast/crowd';
import { CROWD, forgetFigures } from '../cast/figures';

// where the sets stand: the station and the steps far off the lake, each
// with nothing round it but the sky (the grounds hidden while you’re there)
export const SETS = { station: [0, -900, 0], steps: [0, -1400, 0], hall: ROOM_ORIGIN };

export const BLEND = 1.6; // s a shot eases into the next, where it doesn’t cut
// beats that open on a cut (the rest ease in from the shot before). An ease is for a shot that goes on
// near where the last one left off: Hagrid’s close to the platform, the boathouse to the stair and the
// hall to the stool each eased across seventeen to twenty-two metres in that second and a half, the
// eye whipped sideways through the set (past the engine’s nose at the station), so they cut
export const CUTS = new Set(['station', 'hagrid', 'platform', 'path', 'pushoff', 'glide', 'squid', 'cliff', 'boathouse', 'stair', 'doors', 'hall', 'stool', 'hat']);
// the black between the parts: in at a beat’s start, out at its end (seconds)
const FADES = { station: { in: 2.5 }, platform: { out: 1.4 }, path: { in: 1.2 }, cliff: { out: 3 }, boathouse: { in: 1.8 }, doors: { out: 1.2 }, hall: { in: 1.2 }, stool: { out: 0.6 }, hat: { in: 0.8 } };
// the last of a part held in the black, the next part’s set already shown and the camera already at
// its first frame: what the next part has to make on the chip (its shaders, its pictures) is made
// where nobody can see a frame wait for it, not in the first seconds of the lake
const HOLD = { platform: { s: 0.5, next: 'path' }, cliff: { s: 0.5, next: 'boathouse' } };
const PART_OF = Object.fromEntries(BEATS.map((b) => [b.id, b.part]));
const AT_OF = Object.fromEntries(BEATS.map((b) => [b.id, b.at]));
const NEXT_AT = Object.fromEntries(BEATS.map((b, i) => [b.id, BEATS[i + 1]?.at ?? END]));
// (a cut that comes up out of the black held in it until what it shows has linked: s of the wall's time at most,
// the hall's longer as it builds there, and frames of nothing new first)
const COVER_CAP = { hall: 4 };
const COVER_CAP_ANY = 2.5;
// (and longer, only while the part's own figures are not in yet: s of the wall's time at most)
// (the hall's the longest: it is fetched and built at its cut, and until it is in there is nothing at all to see)
const COVER_WAIT = { station: 5, path: 4, boathouse: 4, hall: 10 };
const COVER_STILL = 6; // frames: on a slow machine a frame is a quarter of a second of the ride, on a fast one a sixtieth
// One frame of a held cut: it lifts once the count (programs drawn, and the hall's meshes) has stood still
// COVER_STILL frames with nothing left settling and its figures in, or at its cap. `settling` is what the
// renderer still has on its way (gfx.settling(): on WebGPU, pipelines compiling and draws skipped while they
// do, which the programs' count alone stood still through between its runs); without it, the count alone.
// `out` is true while the part's figures are not in: only then may it hold past `cap`, to `wait`; so where
// they are in, the black is never longer than it was.
//   coverStep({ held, count, still, cap, wait }, { dt, n, settling, out }) → the cover, or null once it lifts
export function coverStep(cover, { dt, n, settling = 0, out = false }) {
  if (!cover) return null;
  const held = cover.held + dt;
  const busy = (Number.isFinite(settling) && settling > 0) || out;
  const still = n >= 0 && n === cover.count && !busy ? cover.still + 1 : 0;
  const cap = out ? Math.max(cover.cap, cover.wait ?? 0) : cover.cap;
  if ((n >= 0 && still >= COVER_STILL) || held >= cap) return null;
  return { ...cover, held, count: n, still };
}
const SQUID_AT = 2.5; // s into its beat the arm breaks the water

export function createArrival({ rt = null, scene, camera, house = null, tier = 'high', reduced = false, anchors = ANCHORS_A, heightAt = () => 0, sky = null, lake = [], lampCrest = null, hide = [], rooms = null, tell = () => {}, saves = null, night = () => {}, dim = () => {}, clock = () => globalThis.performance?.now?.() ?? Date.now() }) {
  const route = routeOf(anchors.route);
  const kit = createRoomKit({ house, tier });
  const group = new THREE.Group();
  group.name = 'arrival';
  scene.add(group);
  // the boats, the mist and the squid on the lake
  const flotilla = createFlotilla({ rt, kit, tier, route, water: anchors.water, lampCrest });
  const mist = createMist({ route, water: anchors.water, tier });
  const [qx, qz] = squidAt(route);
  const across = route.at(along(262, route));
  const squid = createSquid({ at: [qx, anchors.water, qz], toward: [-across.tz, across.tx] });
  const cliff = anchors.cave ? createCliff({ at: anchors.cave, water: anchors.water, kit, tier }) : null;
  // the lanterns down the bank to the jetty (their posts in the lake’s statics, below)
  const bank = createBank({ kit, anchors, heightAt, tier });
  bank.group.visible = false;
  // the station and the steps, each at its own place
  const station = createStation({ rt, kit, tier, at: SETS.station });
  const steps = createSteps({ rt, kit, tier, at: SETS.steps });
  const hat = createHat({ kit, tier, load: rt?.assets?.gltf ? (url) => rt.assets.gltf(url) : null });
  group.add(flotilla.group, mist.group, squid.group, station.group, steps.group, hat.group, bank.group);
  if (cliff) group.add(cliff.group);
  // (the cliff’s rock is the arrival’s own kit’s: merged on the lake with the rest of it)
  const statics = new THREE.Group();
  statics.name = 'arrival:statics';
  kit.build(statics);
  group.add(statics);
  house?.adopt?.(group);
  // (the figures come in late: the house’s look put on them as they do)
  Promise.all([flotilla.ready, station.ready, steps.ready])
    .then(() => !gone && house?.adopt?.(group))
    .catch(() => {});
  // (which of the parts' figures are in: a cut up out of the black onto a part is held for its own, as for
  // its programs, so they do not come in one by one in the picture; a figure that fails counts as in)
  const inYet = { station: false, boats: false, steps: false };
  for (const [k, p] of [['station', station.ready], ['boats', flotilla.ready], ['steps', steps.ready]]) Promise.resolve(p).catch(() => {}).then(() => (inYet[k] = true));
  // (the part a cut up out of the black waits on: the path's shot is the jetty and its boats)
  const WAITS = { station: 'station', path: 'boats', boathouse: 'steps', hall: 'hall' };
  // (the hall is in once the room host has built it: `hall` below)
  const outYet = (w) => (w === 'hall' ? !hall : !inYet[w]);

  // the black between the parts: a sheet just in front of the eye
  const veilMat = new MeshBasicNodeMaterial({ color: 0x000000, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
  veilMat.userData.noHouse = true;
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), veilMat);
  veil.renderOrder = 10000;
  veil.frustumCulled = false;
  veil.visible = false;
  scene.add(veil);

  // (nothing of the ride is in the picture until one is playing: a visitor who has arrived before
  // walks the grounds without the boats, the cliff’s rock or the Hat being drawn round them)
  const away = () => {
    flotilla.set({ visible: false });
    for (const o of [mist.group, squid.group, station.group, steps.group, hat.group, bank.group, statics]) o.visible = false;
    if (cliff) cliff.group.visible = false;
  };
  away();

  saves?.register?.({ ...SAVE, migrate });
  let save = migrate(saves?.get?.(SAVE.key, null));
  // (the arrival’s own keys only, over what is stored now: the term writes
  // its keys beside them during the visit, and a copy read at the start
  // would put the term back where it was)
  const persist = (next) => {
    save = next;
    const now = migrate(saves?.get?.(SAVE.key, null));
    saves?.set?.(SAVE.key, { ...now, ...Object.fromEntries(Object.keys(blank()).map((k) => [k, next[k]])) });
  };

  let ride = null;
  let beat = null;
  let since = 0; // s into the beat
  let shot = null; // { key, from, t }
  let lastPose = null;
  let part = null;
  let hall = null; // the Great Hall, while the arrival is in it
  let entering = null;
  let sorted = null;
  let queue = []; // the Hat’s words, said one after another
  let sayIn = 0;
  let t = 0;
  let squidPlayed = false;
  let moonSet = null;
  let gone = false;
  let skippable = false;
  let shownAhead = null; // the beat whose next part is already up, behind the black

  // (the grounds’ own pieces put away under the station and given back on the lake as the grounds had them:
  // a piece the grounds hide for the tier or the distance, the near castle once among them, stays hidden)
  const kept = new Map();
  const lakeShown = (on) => {
    for (const o of lake) {
      if (!o) continue;
      if (!on) {
        if (!kept.has(o)) kept.set(o, o.visible);
        o.visible = false;
      } else if (kept.has(o)) o.visible = kept.get(o);
    }
    if (on) kept.clear();
  };
  const show = (p) => {
    const onLake = p === 'boats' || p === 'path';
    // The hall takes over outdoor visibility on entry. Restore the pre-ride selection
    // before the room host records which objects to bring back when the player leaves.
    lakeShown(onLake || p === 'hall');
    for (const o of hide) if (o) o.visible = false;
    flotilla.set({ visible: onLake });
    statics.visible = onLake;
    bank.group.visible = onLake;
    if (cliff) cliff.group.visible = onLake;
    // (no moon in the harbour, the stair or the Entrance Hall, and no sky: the torches light them)
    dim(p === 'steps' ? 0.12 : 1);
    if (sky?.mesh) sky.mesh.visible = p !== 'steps';
    mist.group.visible = onLake && p === 'boats';
    station.group.visible = p === 'station';
    steps.group.visible = p === 'steps';
    hat.group.visible = p === 'hall' || p === 'sorting';
  };
  const lineOf = (who, key) => {
    const l = say(who, key);
    tell('line', l);
  };
  const enterHall = () => {
    if (hall || entering || !rooms) return;
    entering = rooms
      .enter('greatHall', { walk: false, props: { hour: 21, people: true } })
      .then((r) => {
        entering = null;
        if (gone || !ride) return rooms.leave({ quiet: true });
        hall = r;
        // (the Hat on its stool before the high table, in the hall’s frame)
        hat.place(hall, ROOM_ORIGIN);
      })
      .catch(() => (entering = null));
  };

  const partOf = (id) => (id === 'path' ? 'path' : PART_OF[id] === 'station' ? 'station' : PART_OF[id] === 'boats' ? 'boats' : PART_OF[id] === 'steps' ? 'steps' : 'hall');

  const onEvents = (events) => {
    for (const e of events) {
      if (e.type === 'beat') {
        beat = e.id;
        since = 0;
        const p = partOf(e.id);
        shownAhead = null;
        // (only where the renderer counts its programs: without that there is nothing to wait for)
        if (FADES[e.id]?.in && !reduced && Number.isFinite(rt?.gfx?.renderer?.info?.memory?.programs)) cover = { held: 0, count: -1, still: 0, hall: e.id === 'hall', waits: WAITS[e.id] ?? null, cap: COVER_CAP[e.id] ?? COVER_CAP_ANY, wait: COVER_WAIT[e.id] ?? 0 };
        if (p !== part) {
          part = p;
          show(p);
          // (the hall’s school baked while the boats cross, so its benches are full as the doors open)
          if (p === 'boats' || p === 'steps') prebake(rt, CROWD, { idle: 'sit.idle', cheer: 'sit.cheer' }, { tier }).catch(() => {});
          // (the Hat’s model asked for as the steps begin, or on going straight into the hall)
          if (p === 'steps' || p === 'hall') hat.fetch();
          // (and the Great Hall's code, so at its cut the room host builds it from what is here already)
          if (p === 'steps') Promise.resolve(LOCAL.greatHall?.load?.()).catch(() => {});
          if (p === 'hall') {
            enterHall();
          }
          else if (hall) {
            rooms?.leave({ quiet: true });
            hall = null;
          }
        }
        tell('arrival', { on: true, part, beat, skippable: (skippable = canSkip(ride, save.arrived)) });
      } else if (e.type === 'line') lineOf(e.who, e.key);
      else if (e.type === 'ask') tell('ask', { q: e.q });
      else if (e.type === 'answer') tell('answered', { q: e.q, a: e.a, by: e.by });
      else if (e.type === 'sort') {
        const result = sort(e.answers);
        const wand = wandFor(e.answers, result.house);
        sorted = { ...result, wand };
        persist(withSorting(save, { answers: e.answers, result, wand, now: Date.now() }));
        // the Hat thinks aloud, then calls it; the table cheers on the call
        queue = result.said.map((text, i) => ({ text, call: i === result.said.length - 1 }));
        sayIn = 0;
        tell('sorted', { house: result.house, second: result.second, password: result.password, wand, said: result.said });
      } else if (e.type === 'end') finish();
    }
  };

  const finish = () => {
    if (!ride) return;
    persist(withArrival(save));
    ride = null;
    moonSet = null;
    sky?.holdMoon?.(null);
    veil.visible = false;
    hat.group.visible = false;
    flotilla.set({ visible: false });
    mist.group.visible = false;
    station.group.visible = false;
    steps.group.visible = false;
    statics.visible = false;
    bank.group.visible = false;
    if (cliff) cliff.group.visible = false;
    dim(1);
    // (the shore as it was: its own boats back at the jetty; while you’re in the hall the room keeps it hidden)
    for (const o of hide) if (o) o.visible = true;
    if (!rooms?.room) {
      lakeShown(true);
      if (sky?.mesh) sky.mesh.visible = true;
    }
    // (you stay in the hall, stood at your house’s table, the term begun: in
    // the middle of the aisle beside it, clear of the benches and their heads)
    if (hall && rooms) {
      const table = hall.plan?.tables?.find((x) => x.house === sorted?.house) ?? hall.plan?.tables?.[0];
      const at = table ? [table.x + (table.x < 0 ? 2.2 : -2.2), -10] : [0, 20];
      rooms.walk?.(at, 0);
    }
    hall = null;
    tell('arrival', { on: false });
    tell('end', { house: sorted?.house ?? save.house });
  };

  // A cut that comes up out of the black (the station, the path, the boathouse, the hall, the Hat) linked
  // its shaders in its first seconds, after the black had lifted: the Great Hall worst, gone into at its cut
  // with its meshes coming a few a frame (88 links in frames you saw, in this container). So the black is
  // held, and the ride with it, drawn for real from where the shot starts so that what is in view links
  // under it, until the programs drawn (and the hall's meshes) have stood still a moment, or a cap.
  let cover = null; // { held, count, still, hall, cap } while a cut is held in the black
  let held = false; // (stood on the first frame for the entry cutscene’s cue)
  let unfaded = null; // (the beat whose fade in the cutscene’s dissolve stood in for)
  const meshesIn = (root) => {
    let n = 0;
    root?.traverse?.((o) => {
      if (o.isMesh) n += 1;
    });
    return n;
  };
  const covering = (dt) => {
    if (!cover) return false;
    // (its meshes and the renderer's programs both: a mesh in place can still link a program as its scan comes)
    const programs = rt?.gfx?.renderer?.info?.memory?.programs ?? 0;
    const n = cover.hall ? (hall ? meshesIn(hall.group) * 100000 + programs : -1) : programs;
    const settling = rt?.gfx?.settling?.();
    // (its cap on the wall's time, not the ride's: a ride frame is at most RIDE_STEP, so on slow frames, a
    // shader made in each, a cap counted in the ride's seconds was many more of the wall's, all of them black)
    const now = clock();
    const wall = Number.isFinite(cover.at) && Number.isFinite(now) ? Math.max(dt, (now - cover.at) / 1000) : dt;
    const at = now;
    cover = coverStep(cover, { dt: wall, n, settling, out: Boolean(cover.waits && outYet(cover.waits)) });
    if (cover) cover.at = at;
    return Boolean(cover);
  };
  const veilFor = () => {
    if (held) return 0;
    if (cover) return 1;
    const f = FADES[beat];
    if (!f || !beat) return 0;
    const span = NEXT_AT[beat] - AT_OF[beat];
    let k = 0;
    if (f.in && beat !== unfaded) k = Math.max(k, 1 - since / f.in);
    if (f.out) k = Math.max(k, 1 - (span - since - (HOLD[beat]?.s ?? 0)) / f.out);
    return Math.max(0, Math.min(1, k));
  };

  const place = (dt) => {
    const span = Math.max(0.1, NEXT_AT[beat] - AT_OF[beat]);
    // (the Hat’s beat holds while the questions are put: its shot holds still with it)
    const k = beat === 'hat' ? Math.min(1, since / Math.max(0.1, ASK_AT - AT_OF.hat)) : since / span;
    const hold = HOLD[beat];
    const held = hold && span - since < hold.s;
    if (held && shownAhead !== beat) {
      shownAhead = beat;
      show(partOf(hold.next));
      if (partOf(hold.next) === 'path') flotilla.place(boatsAt('path', 0, route), t, camera, 0);
    }
    const want = held ? shotFor(hold.next, 0, { anchors, route, heightAt, sets: SETS, reduced }) : shotFor(beat, k, { anchors, route, heightAt, sets: SETS, reduced });
    if (shot?.key !== beat) shot = { key: beat, from: lastPose, t: CUTS.has(beat) || !lastPose || reduced ? BLEND : 0 };
    shot.t += dt;
    const b = Math.min(1, shot.t / BLEND);
    const e = b * b * (3 - 2 * b);
    const mix = (a, c) => a.map((v, i) => v + (c[i] - v) * e);
    const p = shot.from && e < 1 ? { at: mix(shot.from.at, want.at), look: mix(shot.from.look, want.look), fov: shot.from.fov + (want.fov - shot.from.fov) * e } : want;
    lastPose = p;
    camera.position.set(...p.at);
    camera.lookAt(...p.look);
    if (Math.abs(camera.fov - p.fov) > 1e-3) {
      camera.fov = p.fov;
      camera.updateProjectionMatrix();
    }
    // the black, just in front of the eye
    const v = veilFor();
    veil.visible = v > 0.001;
    veilMat.opacity = v;
    if (veil.visible) {
      veil.position.copy(camera.position).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 0.5);
      veil.quaternion.copy(camera.quaternion);
    }
  };

  const api = {
    get active() {
      return Boolean(ride);
    },
    get held() {
      return held;
    },
    // what the ride's first shot waits on, while it is the station's (its figures): the module's `ready`
    // holds the loading veil for it, so a first visit sees the veil and not a black station
    get opening() {
      return ride && part === 'station' ? Promise.resolve(station.ready).catch(() => {}) : null;
    },
    get save() {
      return save;
    },
    start(at = null, { held: hold = false } = {}) {
      night();
      // (begun: a later visit opens on the grounds, rules/save.js)
      persist(withLanding(save, Date.now()));
      ride = newRide({ at, seed: (Date.now() >>> 0) ^ 0x5eed });
      beat = null;
      cover = null;
      part = null;
      shot = null;
      lastPose = null;
      sorted = null;
      queue = [];
      squidPlayed = false;
      moonSet = null;
      sky?.holdMoon?.(null);
      const first = stepRide(ride, 0);
      ride = first.ride;
      onEvents(first.events);
      held = Boolean(hold);
      unfaded = null;
      return true;
    },
    // the cutscene’s dissolve begins: the ride goes on from its first frame, its black put by
    release() {
      if (!held) return false;
      held = false;
      cover = null;
      unfaded = beat;
      return true;
    },
    // Enter, once the arrival has been seen whole: straight to the steps
    skip() {
      if (!ride || !canSkip(ride, save.arrived)) return false;
      const s = skipRide(ride);
      ride = s.ride;
      onEvents(s.events);
      return true;
    },
    answer(i) {
      if (!ride) return;
      const s = answerRide(ride, i);
      ride = s.ride;
      onEvents(s.events);
    },
    step(dt, pressed = () => false) {
      if (!ride) return false;
      t += dt;
      if (held) {
        // (stood on the first frame: its shaders still linked under the film, the cover counted with no black)
        covering(dt);
        place(0);
        return true;
      }
      if (pressed('skip')) api.skip();
      if (covering(dt)) {
        place(0);
        if (hall) rooms.step(dt, null, null);
        return true;
      }
      since += dt;
      const s = stepRide(ride, dt);
      ride = s.ride;
      onEvents(s.events);
      if (!ride) return false;
      place(dt);
      // the boats, the mist and the arm on the water
      if (part === 'boats' || part === 'path') {
        const span = Math.max(0.1, NEXT_AT[beat] - AT_OF[beat]);
        const lead = boatsAt(beat, reduced ? 0.5 : Math.min(1, since / span), route);
        flotilla.place(Math.min(route.length, lead), t, camera, dt);
        mist.update(camera, t);
        bank.step(t);
        // (thin at the push off, as the path left the water, so the castle’s windows lying in it on the way down the
        // bank are still there from the jetty; it gathers over the glide’s first seconds and thins again for the castle)
        const gather = beat === 'pushoff' ? 0.35 : beat === 'glide' ? Math.min(1, 0.35 + since / 8) : 1;
        mist.set({ thick: beat === 'castle' ? Math.max(0.35, 1 - since / 20) : gather });
        // (the moon set over the Astronomy Tower from where the castle comes up, once)
        // (held there by the sky itself: the day’s light would put the clock’s moon back ten times a second)
        if (!moonSet && (beat === 'glide' || beat === 'castle')) {
          moonSet = moonFor(shotFor('castle', 0.6, { anchors, route }).at, anchors.crown, 0.05);
          sky?.holdMoon?.(moonSet);
        }
        if (beat === 'squid' && !squidPlayed && since > SQUID_AT) {
          squidPlayed = true;
          squid.play(reduced ? 6 : 9);
        }
        squid.update(dt);
      }
      if (part === 'station') station.step(dt, { camera, beat, since });
      if (part === 'steps') steps.step(dt, { camera, beat, since });
      if (hall) {
        rooms.step(dt, null, null);
        hat.step(dt, { camera, beat, since, under: beat === 'hat' || beat === 'house' });
        // the Hat’s words, one after another, and the cheer on the call
        if (queue.length && (sayIn -= dt) <= 0) {
          const next = queue.shift();
          tell('line', { who: 'hat', name: NAMES.hat, text: next.text });
          sayIn = 3.2;
          if (next.call && sorted) hall.cheer?.(sorted.house, 8);
        }
      }
      return true;
    },
    info: () => ({ beat, part, t: ride?.t ?? null, since, asking: ride?.asking ?? null, sorted: sorted?.house ?? null, flotilla: flotilla.crowd.info(), skippable }),
    // (for the checks: the ride put at a beat)
    jump(at) {
      if (!ride) api.start(at);
      else {
        ride = { ...newRide({ at }), seed: ride.seed };
        const s = stepRide(ride, 0);
        ride = s.ride;
        onEvents(s.events);
      }
    },
    dispose() {
      gone = true;
      if (moonSet) sky?.holdMoon?.(null);
      flotilla.dispose();
      bank.dispose();
      mist.dispose();
      squid.dispose();
      cliff?.dispose();
      station.dispose();
      steps.dispose();
      hat.dispose();
      kit.dispose();
      forgetCrowds();
      forgetFigures();
      veil.geometry.dispose();
      veilMat.dispose();
      veil.removeFromParent();
      release(group);
      release(veil);
      group.removeFromParent();
    },
  };
  // (a visitor sorted on an earlier visit: the HUD takes their house from the start)
  if (save.house) tell('house', { house: save.house, wand: save.wand });
  return api;
}

// (rideAt is the page’s, for ?at= read before the world starts)
export { rideAt };
