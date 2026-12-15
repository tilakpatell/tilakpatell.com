// The scene's generated places, put together: what's round the ship, the
// stations drawn and solid, the carry that keeps a parked ship parked at a
// moving planet, which place the ship is at, docking, and the lookups the
// trips, the nav and the HUD take. It never makes a sector on the main
// thread: it reads the Expanse's loaded sectors and the few it fetched from
// the worker pool, each by its own id.
//
// One frame. Everything here is in `group`'s frame (the map's, which is
// turned by state.yaw after an arrival, a spawn or a pose): the ship, the
// rows, the parks, the stations, the solids, and what goes to toScreen. Only
// the three.js camera comes from the scene's frame, and it is brought in
// with group.worldToLocal each update, as scene.js's camLocal is.
//
// createScenePlaces({ group, universe, expanse, workers, startAt, toScreen,
//   prepare, emit, note, device, clock, tags, onPick, frame, makeTags,
//   (aimTargets(sector, at) also holds the fields round the ship, fieldTargets, where fieldAim() says;
//   off by default: mining's pace with a jump to a field is the owner's call)
//   named, label, isGone, markers, lens }) → {   (markers() → finding.js's mode, the visitor's setting
//   (controls.js's `markers`): finding.js's markersNow where none is handed in, the mode the page last set; lens() → the tangent of half the view's
//   height, by which a place's width on the screen is known and its bracket fades and its tick shows:
//   with none, the update's own camera's (its `fov`); with neither, a bracket never fades and there is no tick; label(row) → the name a tag shows: its own, unless the
//   scene says more, cargo/oreLabel.js's “· rich”; made once, not each frame; isGone(row) →
//   a place gone for this visitor, ../charted/gone.js's: a star blown, a world broken, a place
//   the Maw has torn up, left out of what's round the ship, its names and the aim's stars, as
//   each is listed again; torn(row) → seconds till one the Maw has torn up re-forms, 0 for one it
//   hasn't (mawEats.js's until): such a star stays among the aim's, a copy marked `torn: true`, so
//   the nose on where it was is told so, not nothing: the scene's aimAt)
//   setStep(step, floor), update({ ship, camera, t, flying, nose, going,
//   arrived, held, quiet, aim, picked, also, ringed }), pick(px, py, { tanHalf, height }),
//   screen(id), around(), carry(ship, t0, t1), solids(), here(),
//   docked(), berth(id) → { station, mouth } | null, resolve(id), fetch(id), find(id), missing(id), park(id, from), rise(id, t?),
//   look, mark(id, dest), name(id), nearby(max), aimTargets(sector, at),
//   sector(key), handle, debug, dispose() }
// handle is { place: find, fetchPlace: fetch, nearby, look }: the page's
// lookups, as the scene's handle names them (look the one that never fetches).
// sector(key) is the sector of that key ('E:sx,sz' or 'E:sx,sz,sy') among
// the loaded ones and the few fetched, as resolve finds one, or null: it
// makes nothing and asks the pool for nothing (a waylaid jump reads the
// bodies round where it comes out from it: events/fights.js).
// Events ({ type: 'place', what, id, name, open?, dest? }): 'arrive' (only
// when going nowhere or there), 'leave', 'dock' (open: the trip that ended
// there, once), 'undock', 'found' (a start or a find that had to wait; dest
// is null when there's nothing there).
// The names: tags (a thunk, the scene's tag box) shows at most budget.tags
// of them, the gone-to, aimed and picked places first, then the one it's at,
// then `also`, the scene's own places named the same way (the wonders, a star
// of the sky the nose is on: [{ id, name, at, reach }], read, never kept),
// the tag of `ringed`, the light highlighted, clear of its ring and marked as
// the aim (that one, or the aimed place with no light),
// then those near the nose within 45,000 ship-lengths (pick.js's tagsFor) while
// the nose is on none,
// none while held or not flying, nor while `quiet` (a shot that isn't the pilot's: a home bay's landing filmed,
// the far places' names were laid over its walls and doors). frame() is the scene's { w, h }; onPick(id)
// is a tag's click. named(ids), if given, hears the ids newly among the names
// shown (those not shown the time before), once a change and never none: the
// scene's chart knows a place by name once you've seen it (charted/sceneChart.js).

import * as THREE from 'three';
import { parseSpaceId } from '../../../lib/space/address.js';
import { UNIVERSE, withMoons } from '../../expanse/shared/gen';
import { universeBudget } from '../budget';
import { NAME_CONE, aimTargets as handMadeTargets } from '../aim';
import { destinationById } from '../nav';
import { PLACE } from '../words';
import { AROUND, aimStars, hereZone, orbitingPlace, placesAround } from './around';
import { carry, carryFrames, frameOf } from './carry';
import { dockState } from './dock';
import { atTime, canonicalPlace } from './ids';
import { FIELD_KINDS, followPark, parkPlace } from './park';
import { risePose } from '../arrival/rise';
import { PICK, pickPlace, tagsFor } from './pick';
import { LENGTH } from '../scale';
import { createPlaceTags } from './placeTags';
import { RING_CLEAR } from '../sky/twinkle';
import { resolvePlace } from './resolve';
import { createStationLook } from './stationLook';
import { mouthOf, stationKindOf } from './stationKit';
import { areaOf } from '../regionOf';
import { markOf, markersNow } from '../finding';
import { tradesOf } from '../market/stations';
import { prefersReducedMotion } from '../../../lib/hooks';

// (a station's interior seed from its id: FNV-1a, a whole number, the same on every visit)
const seedOf = (id) => {
  let h = 2166136261;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
};

const REFRESH = 0.25; // (seconds of the wall clock between lists of what's near)
const MOVED = 500; // (or the camera this far since the last)
const STARS_EVERY = 1; // (seconds between the generated stars the aim takes)
const FETCHED = 4; // (sectors fetched from the pool kept beside the loaded ones)
const NONE = Object.freeze([]);
const smoothstep = (e0, e1, x) => {
  const u = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return u * u * (3 - 2 * u);
};
// (a square root, not Math.hypot: asked of every station and row near the ship each frame, where hypot's guard
// against overflow costs several times as much and no distance on the map comes near it)
const len = (a, b) => {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
};

// the asteroid and ice fields among the rows round the ship, as J's targets: generated ones weighed exactly as
// aim.js weighs a system round the ship (no `seen`: as bright as it is near), no more, so beside a system as
// near it takes the aim only where the nose is truer on it (a jump to one comes out at park.js's field edge)
export const fieldTargets = (rows) => rows.filter((r) => FIELD_KINDS.has(r.src?.row?.kind) && r.at).map((r) => ({ id: r.id, at: r.at, reach: r.reach ?? null, gen: true }));

export function createScenePlaces({ group, universe = UNIVERSE, expanse, workers = null, startAt = null, toScreen = null, prepare = () => {}, emit = () => {}, note = () => {}, device = {}, clock = () => performance.now() / 1000, tags = () => null, markers = markersNow, lens = null, onPick = () => {}, frame = () => ({ w: 0, h: 0 }), makeTags = createPlaceTags, named = null, label = (r) => r.name, fieldAim = () => false, isGone = null, torn = null, hangarCap = () => 'H' }) {
  const still = (list) => (typeof isGone === 'function' ? list.filter((r) => !isGone(r)) : list);
  // (the aim's stars: what's gone left out, but a star the Maw has torn up kept, a copy marked torn)
  const aimable = (list) => {
    if (typeof isGone !== 'function') return list;
    const out = [];
    for (const r of list) {
      if (!isGone(r)) out.push(r);
      else if (typeof torn === 'function' && torn(r) > 0) out.push({ ...r, torn: true });
    }
    return out;
  };
  // (the list's cap is the far layer's own room, made at step 0, so it holds
  // whatever the disc layer draws at any step; the names come down with it)
  const room = universeBudget(device, 0).discs;
  let budget = universeBudget(device, 0);
  const look3 = createStationLook(group, { prepare, tier: device.tier, level: device.detail ?? device.tier, workers, still: prefersReducedMotion() });
  // (a station's look by its id, as its market reads its area and type: made once a station, the few hundred of a flight)
  const kinds = new Map();
  let dressed = undefined; // (debug.lookAs's: every station as one model, or null as the built one)
  const kindOf = (id) => {
    let k = kinds.get(id);
    if (!k) {
      const at = parseSpaceId(id);
      k = stationKindOf({ id }, areaOf(at ? [at.sx, at.sy, at.sz] : [0, 0, 0]));
      if (kinds.size > 512) kinds.clear();
      kinds.set(id, k);
    }
    return dressed === undefined ? k : dressed && { ...k, ...dressed };
  };
  const v = new THREE.Vector3();
  const cam = [0, 0, 0];
  const listedAt = [NaN, NaN, NaN];
  let listedWhen = -Infinity;
  let listedOrbit = null;
  let rows = [];
  let t = 0;
  let lastT = null;
  let here = null;
  let docked = null;
  let berthed = null; // ({ id, value }: the last station's berth asked for)
  let frames = [];
  let drawn = []; // ({ id, at, size, grow }: the stations in view)
  let solidList = [];
  let seenArrival = null; // (the latest trip's end, as the scene keeps it)
  let prefer = null; // (where that trip ended, till the ship's there or gone)
  let opens = null; // (the trip's end a dock may open the hangar for, once)
  const fetched = new Map();
  const asking = new Map();
  let starList = [];
  let fieldAims = []; // (the asteroid and ice fields round the ship, J's to aim at: fieldTargets)
  let starsWhen = -Infinity;
  let aimList = null;
  let aimKey = null;
  let flyingNow = false;
  let tagBox = null;
  let tagView = null;
  let tagged = []; // (the ids the names showed last)
  let viewTan = null; // (of half the camera's view, from the camera each update is handed: how wide a body is on the screen)
  const pt = { x: 0, y: 0, z: 0 };
  // (a place by the nose is named only within 45,000 as the tags count it, in ship-lengths:
  // about 11,700 map units, so the home sky has no field of far names)
  const TAG_FAR = 45000 * LENGTH;
  // (on All, every place ahead of the ship within that, wherever the nose is)
  const ALL_CONE = Math.PI / 2;
  // the tag view, made on the box the scene has now (a page can swap it)
  const tagsNow = () => {
    const box = tags() ?? null;
    if (box !== tagBox) {
      tagView?.dispose();
      tagBox = box;
      tagView = box ? makeTags(box, { onPick: (id) => onPick(id) }) : null;
    }
    return tagView;
  };
  // the ids newly shown, told to `named` once a change (and the list kept only when it changed)
  const tell = (list) => {
    let same = list.length === tagged.length;
    for (let i = 0; same && i < list.length; i++) same = list[i].id === tagged[i];
    if (same) return;
    const fresh = list.filter((r) => !tagged.includes(r.id)).map((r) => r.id);
    tagged = list.map((r) => r.id);
    if (fresh.length) named?.(fresh);
  };
  const showTags = (ship, nose, focus, also = NONE, ringed = null) => {
    const view = tagsNow();
    if (!view) return;
    // (the marks that find a place, finding.js: none at all on Off; on All every place ahead is named, not only by the nose)
    const mode = markers?.() ?? 'route';
    if (!ship || mode === 'off') {
      tell([]);
      return view.show([], frame());
    }
    const list = [];
    // (the nose on one, only it is named by the nose, as the scene names its worlds then: aim.js's nameShows)
    const aimed = ringed ?? focus[1] ?? null;
    const tan = lens?.() ?? viewTan; // (the tangent of half the view's height: how wide a body is on the screen)
    const view0 = frame();
    for (const r of tagsFor(rows, { ship, nose: nose ?? [0, 0, -1], focus, here, also, max: budget.tags, cone: mode === 'all' ? ALL_CONE : aimed === null ? NAME_CONE : undefined, far: TAG_FAR })) {
      const p = toScreen(r.at[0], r.at[1], r.at[2], pt);
      if (!(p.z > PICK.near)) continue; // (behind the camera, or at it)
      const across = tan > 0 && view0?.h > 0 ? ((r.reach ?? 0) / (p.z * tan)) * view0.h : null;
      const mark = markOf({ mode, route: r.id === aimed || focus.includes(r.id), across });
      list.push({ id: r.id, name: label(r), dist: Math.max(0, Math.hypot(ship.x - r.at[0], ship.y - r.at[1], ship.z - r.at[2]) - (r.reach ?? 0)), x: p.x, y: p.y, r: r.id === ringed ? RING_CLEAR : undefined, aim: r.id === aimed, mark });
    }
    tell(view.show(list, frame()));
  };

  // the loaded sectors and the fetched ones, each by its own id (lane 2's
  // chunk grid names its cells otherwise), made again once an update
  let sectorsMemo = null;
  const sectors = () => {
    if (sectorsMemo) return sectorsMemo;
    const m = new Map();
    for (const s of expanse?.sectors?.()?.values?.() ?? []) if (s?.id) m.set(s.id, s);
    for (const [k, s] of fetched) if (!m.has(k)) m.set(k, s);
    return (sectorsMemo = m);
  };
  const keyOf = (id) => (canonicalPlace(id) ? parseSpaceId(id).key : null);
  const atHand = (key) => key !== null && sectors().has(key);
  const resolve = (id) => resolvePlace(id, { universe, t, sectors: sectors(), build: false });
  const missing = (id) => {
    const key = keyOf(id);
    return key !== null && !atHand(key);
  };
  const keep = (sector) => {
    fetched.delete(sector.id);
    fetched.set(sector.id, sector);
    while (fetched.size > FETCHED) fetched.delete(fetched.keys().next().value);
    sectorsMemo = null;
  };
  const fetch = (id) => {
    const key = keyOf(id);
    if (key === null) return Promise.resolve(null);
    if (atHand(key)) return Promise.resolve(resolve(id));
    if (!workers?.request) return Promise.resolve(null);
    let ask = asking.get(key);
    if (!ask) {
      const { sx, sy, sz } = parseSpaceId(id);
      // (its own key, so it never settles the Expanse's ask for the same sector)
      let req;
      try {
        req = Promise.resolve(workers.request('expanse', { type: 'sector', key: `place|${key}`, universe, sx, sy, sz }));
      } catch {
        req = Promise.resolve(null);
      }
      ask = req
        .then(
          (answer) => {
            if (answer?.sector) keep(withMoons(answer.sector));
          },
          () => {},
        )
        .finally(() => asking.delete(key));
      asking.set(key, ask);
    }
    return ask.then(() => (atHand(key) ? resolve(id) : null));
  };
  const find = (id) => {
    const d = resolve(id);
    if (d || !missing(id)) return d;
    const canon = canonicalPlace(id);
    fetch(id).then((dest) => emit({ type: 'place', what: 'found', id: canon, name: dest?.name ?? null, dest }));
    return null;
  };
  const park = (id, from) => {
    const d = resolve(id);
    return d ? parkPlace(d, from, t) : null;
  };
  // (back up out of its flight: over its air, climbing on, arrival/rise.js)
  // (`at`: the space clock now, where the scene has it: a map made behind another world has not stepped its places yet)
  const rise = (id, at = t) => {
    const d = resolve(id);
    return d ? risePose(d, at) : null;
  };
  const look = { place: (id) => resolve(id), park };
  const nearby = (max = 60) =>
    rows
      .slice(0, max)
      .map((r) => resolve(r.id))
      .filter(Boolean);
  const rowOf = (id) => (id == null ? null : (rows.find((r) => r.id === id) ?? null));

  // the stations of the systems the camera is inside, grown in from the edge
  const placeStations = () => {
    drawn = [];
    for (const s of sectors().values()) {
      for (const st of s.stations ?? []) {
        const sys = s.systems?.[st.i];
        if (!sys) continue;
        // (most stations are of systems far off: told by the squares, before any root)
        const dx = cam[0] - sys.at[0];
        const dy = cam[1] - sys.at[1];
        const dz = cam[2] - sys.at[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (!(d2 < sys.reach * sys.reach)) continue;
        const d = Math.sqrt(d2);
        const ex = cam[0] - st.at[0];
        const ey = cam[1] - st.at[1];
        const ez = cam[2] - st.at[2];
        const dist = Math.sqrt(ex * ex + ey * ey + ez * ez); // (the camera's from the station: which cut it's drawn with)
        drawn.push({ id: st.id, at: st.at, size: st.size, grow: smoothstep(sys.reach, 0.85 * sys.reach, d), d, kind: kindOf(st.id), dist });
      }
    }
    drawn.sort((a, b) => a.d - b.d);
    look3.update(drawn);
    solidList = drawn.filter((r) => r.grow > 0).map((r) => ({ id: r.id, at: r.at, r: r.size, reach: r.size * 1.5 }));
  };

  const placeEvent = (what, id, more = {}) => emit({ type: 'place', what, id, name: rowOf(id)?.name ?? resolve(id)?.name ?? null, ...more });

  let started = false; // (the link's sector, asked for on the first update: scene.js makes the places before its emit, and awaits between)

  return {
    setStep(step, floor) {
      budget = universeBudget(device, step, floor);
    },
    get budget() {
      return budget;
    },
    update({ ship, camera, t: now, flying, nose = null, going = null, arrived = null, held = false, quiet = false, aim = null, picked = null, also = NONE, ringed = null }) {
      if (camera?.fov > 0) viewTan = Math.tan((camera.fov * Math.PI) / 360);
      sectorsMemo = null;
      if (!started) {
        started = true;
        if (startAt && missing(startAt)) find(startAt); // (seconds before a ship spawns, usually)
      }
      const dt = held || lastT === null ? 0 : Math.max(0, now - lastT);
      lastT = now;
      t = now;
      group.updateWorldMatrix(true, false);
      group.worldToLocal(v.copy(camera.position));
      cam[0] = v.x;
      cam[1] = v.y;
      cam[2] = v.z;
      const wall = clock();
      const orbit = arrived?.orbit ? arrived : null;
      if (orbit !== listedOrbit || wall - listedWhen >= REFRESH || !(len(cam, listedAt) <= MOVED)) {
        rows = still(placesAround(sectors(), cam, t, { ...AROUND, max: room }));
        // A jump to a planet still counts as being there, with the ship
        // carried by its orbit until the pilot leaves the wider stop.
        if (orbit) {
          const target = rowOf(arrived.id);
          if (target) target.park = Math.max(target.park ?? 0, arrived.orbit);
        }
        if (orbit !== listedOrbit) frames = [];
        listedOrbit = orbit;
        listedWhen = wall;
        listedAt[0] = cam[0];
        listedAt[1] = cam[1];
        listedAt[2] = cam[2];
        fieldAims = fieldTargets(rows);
        aimList = null;
      }
      if (wall - starsWhen >= STARS_EVERY) {
        starList = aimable(aimStars(sectors(), cam, { max: 2000 }));
        starsWhen = wall;
        aimList = null;
      }
      placeStations();
      flyingNow = Boolean(flying && ship);
      if (!flyingNow || held || quiet) showTags(null);
      if (!flyingNow) return;

      // a trip's end: preferred where it ended, and a dock there may open the hangar
      if (arrived !== seenArrival) {
        seenArrival = arrived;
        prefer = arrived?.id ?? null;
        opens = arrived ?? null;
      }
      const at = [ship.x, ship.y, ship.z];
      const outOf = (id) => {
        const r = rowOf(id);
        return !r || r.park == null || len(at, r.zoneAt ?? r.at) > hereZone(r).out;
      };
      if (opens && outOf(opens.id)) opens = null;

      // off the dock first, then where it's at, then onto a dock
      if (docked) {
        const r = rowOf(docked);
        if (!r || !dockState(ship, r, true)) {
          const was = docked;
          docked = null;
          placeEvent('undock', was);
        }
      }
      const next = orbitingPlace(ship, here, rows, prefer);
      if (prefer && (next === prefer || outOf(prefer))) prefer = null;
      if (next !== here) {
        const was = here;
        here = next;
        if (was) placeEvent('leave', was);
        if (here && (going == null || going === here)) placeEvent('arrive', here);
      }
      if (!docked) {
        for (const r of rows) {
          if (r.place !== 'station' || !dockState(ship, r, false)) continue;
          docked = r.id;
          const open = Boolean(opens && opens.id === r.id);
          if (open) opens = null;
          placeEvent('dock', r.id, { open });
          note(PLACE.docked(r.name, hangarCap())); // (H on the keys; with a pad or a finger, the card's button)
          break;
        }
      }
      frames = carryFrames(frames, frameOf(rows, { here, going }), dt);
      if (!held && !quiet) showTags(ship, nose, [going, aim, picked], also, ringed);
    },
    // a click on the flight: the place under it, where it shows (a far thing as much as a near one)
    pick: (px, py, opts) => (flyingNow && toScreen ? pickPlace(rows, toScreen, px, py, opts) : null),
    screen(id) {
      const r = rowOf(id);
      if (!r || !toScreen) return null;
      const p = toScreen(r.at[0], r.at[1], r.at[2], { x: 0, y: 0, z: 0 });
      return { x: p.x, y: p.y };
    },
    around: () => rows,
    carry: (ship, t0, t1) => carry(ship, frames, t0, t1),
    solids: () => solidList,
    here: () => (here ? { id: here, place: rowOf(here)?.place ?? null } : null),
    docked: () => docked,
    // a station's berth (lane 3's dock, dockScene.js): its name, size, seed, family and type, and
    // the mouth its bay opens at, in the map's space; null for anything without a mouth (kept a
    // station: it's asked every frame you're parked by one)
    berth(id) {
      if (berthed?.id === id) return berthed.value;
      let st = null;
      for (const s of sectors().values()) for (const x of s.stations ?? []) if (x.id === id) st = x;
      const kind = st ? kindOf(id) : null;
      const mouth = kind?.model ? mouthOf(kind, st.at, st.size) : null;
      // (and what it sells, its stalls' goods: market/stations.js's tradesOf, as its market has it)
      const at = mouth ? parseSpaceId(id) : null;
      const sells = mouth ? tradesOf(kind.type, areaOf(at ? [at.sx, at.sy, at.sz] : [0, 0, 0])).sells : [];
      const value = mouth ? { station: { id, name: st.name, size: st.size, seed: seedOf(id), type: kind.type, family: kind.family, sells }, mouth } : null;
      berthed = { id, value };
      return value;
    },
    resolve,
    fetch,
    find,
    missing,
    park,
    rise,
    look,
    sector: (key) => sectors().get(key) ?? null,
    mark(id, dest = null) {
      const canon = canonicalPlace(id);
      if (!canon) return null;
      const d = dest && dest.id === canon ? dest : resolve(canon);
      if (!d) return null;
      return { at: atTime(d, t), reach: d.reach, name: d.name };
    },
    name: (id) => destinationById(id, look)?.name ?? null,
    nearby,
    handle: { place: find, fetchPlace: fetch, nearby, look },
    // the hand-made places, then (in the main map, not the Curve) the
    // generated stars, as one array kept until the stars refresh
    aimTargets(sector, at) {
      const fields = fieldAim(); // (off unless the scene says: scene.js's JUMP_TO_FIELDS, pacing's call)
      const key = `${sector}|${at}|${fields}`;
      if (aimList && aimKey === key) return aimList;
      const base = handMadeTargets(sector, at);
      aimList = sector === 'main' ? [...base, ...starList, ...(fields ? fieldAims : [])] : base;
      aimKey = key;
      return aimList;
    },
    // the nearest planned station drawn, its sphere where it is drawn now (stationLook.js's nearest): the key's shadow's
    nearStation: (out) => look3.nearest(out),
    debug: {
      resolve,
      parkAt(id, from, t0, t1) {
        const d = resolvePlace(id, { universe, t: t0, sectors: sectors(), build: false });
        return d && followPark(d, parkPlace(d, from, t0), t1);
      },
      screen: (id) => {
        const r = rowOf(id);
        return r && toScreen ? toScreen(r.at[0], r.at[1], r.at[2], { x: 0, y: 0, z: 0 }) : null;
      },
      stations() {
        const all = [];
        for (const s of sectors().values()) for (const st of s.stations ?? []) all.push({ id: st.id, name: st.name, at: st.at, size: st.size, d: len(cam, st.at), model: kindOf(st.id)?.model ?? 'built', mouth: mouthOf(kindOf(st.id), st.at, st.size) });
        return all.sort((a, b) => a.d - b.d).slice(0, 20);
      },
      drawn: () => look3.drawn, // (the stations each model's cut drew last frame, by its name: 'st-own-mining', 'st-own-mining:far')
      held: () => look3.held, // (the models' cuts held, and their maps' MB on the chip)
      // (every station drawn as one model, 'st-<family>-<archetype>'; 'built' as the built station; null as its own)
      lookAs(model) {
        dressed = model === 'built' ? null : model ? { model, family: model.split('-')[1], archetype: model.split('-').slice(2).join('-') } : undefined;
      },
    },
    toScreen,
    dispose() {
      for (const key of asking.keys()) workers?.cancel?.('expanse', `place|${key}`);
      asking.clear();
      look3.dispose();
      tagView?.dispose();
    },
  };
}
