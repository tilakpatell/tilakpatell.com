// The Tiffin House at work, for ./herostage.js: fetched the first time you
// walk near it, and from then on the house's own life. Its people
// (./staff.js): the manager at the cash counter, the server, the two cooks
// at the tawa and the stove, a few guests already eating. Its sounds
// (./sfx.js), louder the closer you are to them. Its things (./props.js).
// And what you can do there, on foot, with F (or the HUD's button):
//
// - sit at a free chair and be a guest: the menu card, the server comes to
//   take your order, the cooks make it, he brings it on its plate or leaf,
//   you eat it (click what you want a bite of, or the HUD's Take a bite),
//   the bill, pay and tip, and an achievement ('tiffin');
// - ask the manager for a job: a day in the kitchen, Papa's way (./job.js),
//   free: at each station in a close-up (./closeups.js draws its food, the
//   station's view(); ./stations its rules), everything it cooks with out
//   on the worktop at once, the ingredients in their bins (./bins.js) and
//   every jug, ladle, spoon and the take-off beside them
//   (./worktop.js), done by hand in 3D (./worksets.js); what's taken off
//   goes on your tray, carried to the plating table; or start straight in
//   as the Owner, every dish and decor open
//   (act 'owner', ./day.js asOwner).
//
// Sat down or at a station the house has the camera (`holds`): the walk is
// stood still and the camera eases to the seat's eye or over the station.
//
// createTiffin({ house, scene, camera, detail, renderer, reduced, target, earn, pause })
//   (`target()`: the buffer the party is drawn into, what a day's things are compiled for;
//   `pause()`: awaited between the build's heavy steps, the next frame for ../herostage.js, so
//   the house is built a slice a frame, not in one long task)
//   → a Promise of { update(dt, t, walker), holds, inside (at a station: nothing outdoors in view), working (a day's on), view(camera, dt), look(dx, dy),
//   click(ray) → bool, hover(ray) → bool, grab(ray) → bool, carry(ray), drop(ray) → bool
//   (at a station: what's on the worktop, dragged onto the work, a mould, a plate or your tray; a pourer pours while it's over its target; hover names it), act(id, value, how) → bool, back() → bool, frame(area) (the screen's free part, ./framing.js), point(want) (the first day's pointer, ./pointer.js), peek() → the
//   HUD's view (./TiffinHud.jsx), thumb(dishId) → its picture, dispose }
// `walker`: the party's (./granbywalk.js), stopped while you're sat or at
// a station and started again where you get up.

import * as THREE from 'three';
import { local } from '../../../lib/hooks';
import { createStaff } from './staff';
import { createSfx } from './sfx';
import { createFood } from './food';
import { dressTiffin } from './props';
import { createJob } from './job';
import { STATION_KINDS, createStation } from './stations';
import { createCloseups } from './closeups';
import { createThumbs } from './thumbs';
import { paintMenu } from './menuboard';
import { createWorksets } from './worksets';
import { createStationSigns } from './stationsigns';
import { createStationMeters } from './stationmeter';
import { DISHES, LAST_RANK, RANKS, billOf, dishesFor, rankOf, unlockedAt } from './menu';
import { SAVE_KEY, asOwner, load } from './day';
import { readBook } from './regulars';
import { buy, readShop, walletOf, UPGRADES } from './shop';
import { EVENTS, eventOf } from './events';
import { createWalled } from './walled';
import { PHOTOS_AWAY } from './photos';
import { frameStation } from './framing';
import { createPointer, matches, pointing } from './pointer';
import { LAMP_NAME } from './lamp';
import { precompile } from '../../../lib/three/renderer';
import { approach } from '../../../lib/ease';
import { FLOOR, NODES, SEATS, STATIONS, TIFFIN, inside, nearTo, route } from './plan';
import { WALK, blocked } from '../granbyplan';

const HALL = [28.5, 78]; // the hall's middle
const LIGHTS = 40; // metres: the house's lights come on within this
const LIGHT_BAND = 2; // (on under 38 m, off past 42: no blinking on the line)
const DOORWAY = 0.4; // metres: how far in past the front wall the room's light is the room's
const HUSH = 4; // metres of the court before the lot where the party's beat stops kicking the glow
const ROOM_LIGHT = 0.75; // the environment's strength indoors (the party keeps its night's, ../herostage.js)
const FIRST = [1, 6, 14]; // seats the house's first guests are at (not the door's)
const AMBIENT = [
  { items: [{ dish: 'masala_dosa' }], drink: 'filter_coffee' },
  { items: [{ dish: 'idli' }, { dish: 'medu_vada' }], drink: null },
  { items: [{ dish: 'andhra_meals' }], drink: null },
];
const rand = (list) => list[Math.floor(Math.random() * list.length)];

// a close-up on each station with a dish at it, open or not, so what's
// cooking is seen from across the kitchen (./closeups.js makes each:
// tawa(), steamer(), fryer(dish), stove(dish), plating(), coffee())
function showing(made, anchors) {
  const on = {}; // kind → { st, c (the close-up) }
  const drop = (kind) => {
    on[kind]?.c.group.removeFromParent();
    on[kind]?.c.dispose();
    delete on[kind];
  };
  return {
    // each station's work (kind → its work, or null): a close-up for each
    // (a station's close-up is drawn as what's on it looks: an uttapam or a dosa, the fryer's kind, the chai)
    sync(works) {
      for (const kind of Object.keys(on)) if (works[kind]?.st !== on[kind].st || works[kind].st.look !== on[kind].look) drop(kind);
      for (const [kind, w] of Object.entries(works)) {
        if (!w?.st || on[kind]) continue;
        const c = made[kind]?.(w.st.look ?? undefined) ?? null;
        if (!c) continue;
        on[kind] = { st: w.st, look: w.st.look, c };
        anchors[kind].add(c.group);
      }
    },
    update(dt, t) {
      for (const { st, c } of Object.values(on)) c.update(st.view(), dt, t);
    },
    pick: (kind, ray) => on[kind]?.c.pick?.(ray) ?? null,
    dispose() {
      for (const kind of Object.keys(on)) drop(kind);
    },
  };
}

export async function createTiffin({ house, scene, camera, detail = 'high', renderer = null, reduced = false, target = () => null, earn = () => {}, pause = () => Promise.resolve() }) {
  const staff = createStaff(scene, { detail });
  staff.group.visible = false; // (out of sight till the build is done: no one stood unposed between its frames)
  await pause();
  const sfx = createSfx();
  const food = createFood();
  // (the dishes' pictures for the HUD's tickets and menu, each drawn the first time it's asked for)
  const thumbs = createThumbs(renderer, food);
  await pause();
  const closeups = showing(createCloseups(food), house.anchors.stations);
  // (every station's things out on its worktop, your tray, and your hands at the one you're at: ./worksets.js)
  const worksets = createWorksets(food, { shadows: detail !== 'low', renderer, lamp: scene.getObjectByName(LAMP_NAME) ?? null });
  // the first day's pointer over what the step wants (./pointer.js): the HUD says the want on a
  // first visit (`point`), the house finds it and lets it go once the hand has been on it
  const pointer = createPointer({ reduced });
  house.group.add(pointer.object);
  let pointWant = null;
  let shelfOpen = false; // (the manager's shelf, taken by a controller: act 'shelf')
  const touched = new Set();
  // (the hand on what the pointer wants, noted as it lands, not only on a frame: a tap that is
  // down and up between two frames, on a slow tablet, still counts)
  const felt = () => {
    if (pointWant && matches(pointWant, worksets.touching)) touched.add(pointWant);
  };
  const pointAt = new THREE.Vector3();
  await pause();
  // indoors, the room's own reflections (the scene's environment, ../scene.js's RoomEnvironment,
  // a lit room) brought up from the party's night: the steel shows the room instead of black and
  // one clipped highlight, and nothing in the hall has to glow to look lit. It's the environment's
  // strength alone, a uniform, so no material is built again as you cross the door.
  const night = scene.environmentIntensity;
  let roomLight = night;
  // the house's lamps, 0 to 1, eased up as you come within LIGHTS and down past it (with LIGHT_BAND's
  // give either way, so standing on the line doesn't blink them); and whether you're indoors, with
  // the same give at the walls (the camera bobbing on the threshold doesn't flip the room's light)
  let lamps = 0;
  let lampsOn = false;
  let indoors = false;
  // how far you're at the house, 0 to 1 (its lot and a few metres of the court before it, eased): the
  // party's beat kicks its glow a frame at a time, and every bright edge in and round the house (the
  // doors' stiles against the lit hall, the board, the tubes) jumped up and back with it, a flicker;
  // the party scales its kick down by this (../herostage.js)
  let hush = 0;
  // everyone who could come to a door: you, then the house's people (their places read each frame)
  const comers = [];
  const people = [staff.who.manager, staff.who.server, staff.who.cookA, staff.who.cookB, ...staff.who.guests];
  let hovered = null; // (the name of what's under the pointer, at a station)
  // (a sign over each station, lit with the dish wanted or at it, and a meter on each with a dish to watch: ./stationsigns.js, ./stationmeter.js)
  const signs = typeof document === 'undefined' ? null : createStationSigns(house.anchors.stations, { thumb: (id) => thumbs.url(id) });
  const meters = createStationMeters(house.anchors.stations);
  await pause();
  let signsAt = 0;
  let lit = {}; // (each station's state, as its sign shows it)
  let like = {}; // (what each station's work is most like)
  let props = null;
  dressTiffin(house, { detail, renderer }).then((p) => (gone ? p.dispose() : (props = p)));
  let gone = false;
  let rev = 0;
  let toast = null;
  let t = 0;
  let mode = 'walk'; // 'walk' | 'seat' | 'station'
  let atKind = null; // (the station you're at)
  let near = null;
  let me = null; // you, a guest: { seat, phase, order, plate, wait }
  let errands = Promise.resolve();
  const say = (text) => {
    toast = { text, at: t };
    rev++;
  };

  // ── the house's guests' places ──
  const free = new Set(staff.who.guests);
  const slots = {
    take() {
      const id = free.values().next().value ?? null;
      if (id) free.delete(id);
      return id;
    },
    free(id) {
      if (id) free.add(id);
    },
  };
  const taken = new Set();
  const seats = {
    take(n = null) {
      if (n != null) {
        if (taken.has(n)) return null;
        taken.add(n);
        return n;
      }
      // (a table with the fewest at it, then any of its free chairs)
      const at = (table) => SEATS.filter((s) => s.table === table && taken.has(SEATS.indexOf(s))).length;
      const open = SEATS.map((s, i) => i).filter((i) => !taken.has(i));
      if (!open.length) return null;
      const least = Math.min(...open.map((i) => at(SEATS[i].table)));
      const pick = rand(open.filter((i) => at(SEATS[i].table) === least));
      taken.add(pick);
      return pick;
    },
    free(n) {
      if (n != null) taken.delete(n);
    },
  };

  // ── the server's errands, one at a time, from the pass and back to it ──
  const errand = (fn) => {
    const run = errands.then(fn, fn);
    errands = run.catch(() => {});
    return run;
  };
  // the way from the pass to beside a seat's table (not into its chair)
  const toTable = (seat) => {
    const way = route('pass', `seat:${seat}`);
    if (!way) return [];
    const [tx, tz] = TIFFIN.tables[SEATS[seat].table];
    const prev = way[way.length - 2] ?? way[0];
    const d = Math.hypot(prev[0] - tx, prev[1] - tz) || 1;
    way[way.length - 1] = [tx + ((prev[0] - tx) / d) * 0.85, tz + ((prev[1] - tz) / d) * 0.85];
    return way;
  };
  const back = (way) => [...way].reverse();
  const putDown = (seat, plate) => {
    const s = SEATS[seat];
    const [tx, tz] = TIFFIN.tables[s.table];
    const d = Math.hypot(s.x - tx, s.z - tz) || 1;
    plate.position.set(tx + ((s.x - tx) / d) * 0.17, FLOOR + TIFFIN.tableTop + 0.002, tz + ((s.z - tz) / d) * 0.17);
    plate.rotation.set(0, s.face, 0);
    house.group.add(plate);
  };
  // the server takes an order out (a seat's), and comes back for the next
  const bring = (seat, order) =>
    errand(async () => {
      const plate = food.served(order);
      if (seat == null) {
        // (no table: on the cash counter)
        plate.position.set(TIFFIN.counter[0] + 0.6, FLOOR + 1.06, (TIFFIN.counter[2] + TIFFIN.counter[3]) / 2);
        house.group.add(plate);
        return plate;
      }
      const way = toTable(seat);
      staff.hold('server', plate);
      await staff.go('server', way, { kind: 'carry', then: 'stand' });
      staff.hold('server', null);
      putDown(seat, plate);
      sfx.play('clatter', { gain: 0.35 });
      staff.go('server', back(way), { then: 'stand', face: Math.PI / 2 });
      return plate;
    });
  const clear = (seat, plate) => {
    if (!plate) return Promise.resolve();
    return errand(async () => {
      if (seat == null) return void drop(plate);
      const way = toTable(seat);
      await staff.go('server', way, { then: 'stand' });
      staff.hold('server', plate);
      sfx.play('clatter', { gain: 0.3 });
      await staff.go('server', back(way), { kind: 'carry', then: 'stand', face: Math.PI / 2 });
      staff.hold('server', null);
      drop(plate);
    });
  };
  const drop = (plate) => {
    plate.removeFromParent();
    food.release(plate);
  };
  // the server's walk to a table and back (an order taken, the bill brought)
  const visit = (seat, stay = 1.6) =>
    errand(async () => {
      const way = toTable(seat);
      await staff.go('server', way, { then: 'stand' });
      await new Promise((r) => setTimeout(r, stay * 1000));
      staff.go('server', back(way), { then: 'stand', face: Math.PI / 2 });
    });

  // ── the house's own guests, eating as you come in ──
  const ambient = [];
  const seatGuest = (seat, order) => {
    const id = slots.take();
    if (!id) return;
    seats.take(seat);
    staff.place(id, { sit: SEATS[seat], kind: 'eat' });
    const plate = food.served(order);
    putDown(seat, plate);
    ambient.push({ id, seat, plate });
  };
  // (a guest a frame: each one's plate is painted as it's served)
  for (let i = 0; i < FIRST.length; i++) {
    seatGuest(FIRST[i], AMBIENT[i]);
    await pause();
  }
  const sendHome = () => {
    for (const a of ambient.splice(0)) {
      clear(a.seat, a.plate);
      staff.go(a.id, route(`seat:${a.seat}`, 'street') ?? []).then(() => {
        staff.hide(a.id);
        slots.free(a.id);
        seats.free(a.seat);
      });
    }
  };

  // ── the save, the rank's decor and the menu board ──
  // (the house's book of regulars, ./regulars.js, and what the tips bought, ./shop.js, are kept
  // in the same save: each write keeps the others)
  const raw = () => local.get(SAVE_KEY, null);
  const all = () => ({ ...load(raw()), book: readBook(raw()), shop: readShop(raw()) });
  const save = {
    get: () => load(raw()),
    set: (s) => local.set(SAVE_KEY, { ...all(), ...s }),
  };
  const book = {
    get: () => readBook(raw()),
    set: (b) => local.set(SAVE_KEY, { ...all(), book: b }),
  };
  const shop = {
    get: () => readShop(raw()),
    set: (sh) => local.set(SAVE_KEY, { ...all(), shop: sh }),
  };
  const decor = (rank) => house.setDecor(unlockedAt(rank).decor);
  decor(rankOf(save.get().points));
  // the stations as they stand before a day: what the rank has open, out on each, nothing on
  // it and nothing to be done with it (none is open to work at without the job)
  let idle = null;
  const idleAt = (kind) => {
    const rank = rankOf(save.get().points);
    if (idle?.rank !== rank) {
      const open = dishesFor(rank);
      idle = { rank, works: Object.fromEntries(STATION_KINDS.map((k) => [k, { kind: k, st: createStation(k, { open, seed: 1 }) }])) };
    }
    return idle.works[kind];
  };
  paintMenu(house.anchors.menuMat).catch(() => {});
  await pause();

  // ── the camera, sat or at a station ──
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const looking = new THREE.Vector3();
  const off = { yaw: 0, pitch: 0 };
  const spin = new THREE.Vector3();
  let fresh = true; // (the first frame of a view: start from where the camera is)
  // (the part of the screen the HUD leaves free, as shares of it, ./TiffinHud.jsx: a station's
  // work is fitted into it by the view's offset and field of view, ./framing.js; eased, so nothing jumps)
  let freeArea = null;
  const shift = { x: 0, y: 0, on: false };
  const setView = (e, l) => {
    eye.set(...e);
    aim.set(...l);
    off.yaw = off.pitch = 0;
    fresh = true;
  };
  let walker = null;
  // a day begun lays out every station's things at once (the worktops, the bins, the food): their
  // shaders compiled in the background straight after, against the buffer they're drawn into, so
  // the first station's close-up has them ready rather than waiting a few frames for each
  let warm = false;
  // (on foot or sat in here with no door or window in view, the party outside isn't drawn: ./walled.js)
  const walls = createWalled({ scene, keep: (o) => o.name.startsWith('tiffin') });
  const photosAway = house.group.getObjectByName(PHOTOS_AWAY);
  const getUp = (at) => {
    mode = 'walk';
    hovered = null;
    walker?.start(at);
    rev++;
  };

  // ── the job ──
  const cooksAt = { cookA: 'tawa', cookB: 'stove' };
  // (the cooks' way to their break and back: out of every station's close-up where a way keeps out,
  // and always out of the one you're at, ./plan.js route)
  const unseen = () => ({ avoid: STATION_KINDS, must: mode === 'station' && atKind ? [atKind] : [] });
  const breakSeats = [];
  const job = createJob({
    staff,
    sfx,
    save,
    book,
    shop,
    slots,
    seats,
    seatAt: (n) => SEATS[n],
    bring,
    clear,
    decor,
    toast: say,
    earn,
    // (the house's cooks off to a table for their tiffin while you work, and back)
    cooks(off) {
      if (off) {
        sendHome();
        for (const id of ['cookA', 'cookB']) {
          const seat = seats.take();
          breakSeats.push(seat);
          staff.go(id, route(cooksAt[id], `seat:${seat}`, unseen()) ?? []).then((there) => there && job.on && staff.place(id, { sit: SEATS[seat], kind: 'sit' }));
        }
        return;
      }
      for (const id of ['cookA', 'cookB']) {
        const seat = breakSeats.shift();
        const s = STATIONS[cooksAt[id]];
        staff.go(id, seat != null ? (route(`seat:${seat}`, cooksAt[id], unseen()) ?? []) : [s.stand], { then: id === 'cookA' ? 'cook' : 'stir', face: s.face });
        seats.free(seat);
      }
      if (!ambient.length) [4, 9].forEach((seat, i) => seatGuest(seat, AMBIENT[i]));
    },
    // (at a station: the camera over it; its close-up is drawn while it has a dish, open or not)
    open(kind) {
      const again = mode === 'station' && atKind === kind;
      if (!again) touched.clear();
      atKind = kind;
      rev++;
      if (again) return;
      mode = 'station';
      hovered = null;
      walker?.stop();
      const s = STATIONS[kind];
      setView(s.eye, s.look);
      sfx.play('ladle', { gain: 0.3 });
    },
    close() {
      if (mode !== 'station') return;
      const s = STATIONS[atKind] ?? STATIONS.plating;
      atKind = null;
      getUp({ x: s.stand[0], z: s.stand[1], yaw: s.face, y: FLOOR });
    },
  });

  // ── you, a guest ──
  const sit = (n) => {
    if (seats.take(n) == null) return false;
    me = { seat: n, phase: 'menu', order: null, plate: null, wait: 0 };
    mode = 'seat';
    walker?.stop();
    const s = SEATS[n];
    const [tx, tz] = TIFFIN.tables[s.table];
    // (sat back a little, looking down at your place and across the table)
    const back0 = 0.3;
    setView([s.x + Math.sin(s.face) * back0, FLOOR + 1.24, s.z + Math.cos(s.face) * back0], [tx - Math.sin(s.face) * 0.1, FLOOR + TIFFIN.tableTop, tz - Math.cos(s.face) * 0.1]);
    sfx.play('door', { gain: 0.15, rate: 1.4 });
    rev++;
    return true;
  };
  const stand = () => {
    if (!me) return;
    const s = SEATS[me.seat];
    if (me.plate) clear(me.seat, me.plate);
    seats.free(me.seat);
    me.gone = true;
    me = null;
    // (behind the chair, or beside it, or else the aisle: wherever's clear)
    const tries = [0, Math.PI / 2, -Math.PI / 2, Math.PI * 0.25, -Math.PI * 0.25].map((a) => [s.x + Math.sin(s.face + a) * 0.7, s.z + Math.cos(s.face + a) * 0.7]);
    const [x, z] = tries.find(([x0, z0]) => !blocked(x0, z0, FLOOR, 0.25, WALK)) ?? NODES[TIFFIN.tables[s.table][1] < NODES.aisle[1] ? 'south' : 'north'];
    getUp({ x, z, yaw: s.face + Math.PI, y: FLOOR });
  };
  const order = ({ items = [], drink = null } = {}) => {
    if (!me || me.phase !== 'menu' || (!items.length && !drink)) return false;
    const mine = me;
    mine.order = { items: items.map((dish) => ({ dish, sides: DISHES[dish]?.sides ?? [] })), drink };
    mine.phase = 'ordered';
    const cook = Math.min(16, 6 + mine.order.items.reduce((a, i) => a + (DISHES[i.dish]?.secs ?? 30), 0) * 0.08);
    visit(mine.seat).then(() => {
      if (mine.gone) return;
      mine.phase = 'cooking';
      mine.wait = cook;
      sfx.play('bell', { gain: 0.4 });
      rev++;
    });
    rev++;
    return true;
  };
  const left = () => {
    let sum = 0;
    me?.plate?.traverse((o) => o.userData.eat && (sum += o.userData.eat.left));
    return sum;
  };
  const bite = (obj) => {
    if (!me || me.phase !== 'eating') return false;
    let o = obj;
    if (!o) me.plate.traverse((x) => !o && x.userData.eat?.left > 0 && (o = x));
    if (!o) return false;
    if (food.bite(o, 0.25) === undefined) return false;
    sfx.play(DISHES[o.userData.eat?.dish]?.kind === 'drink' ? 'slurp' : 'bite', { gain: 0.5 });
    if (left() <= 0.001) {
      me.phase = 'full';
      const mine = me;
      visit(mine.seat, 0.8).then(() => {
        if (mine.gone) return;
        mine.phase = 'bill';
        rev++;
      });
    }
    rev++;
    return true;
  };
  const pay = (tip = 0) => {
    if (!me || (me.phase !== 'bill' && me.phase !== 'eating')) return false;
    const bill = billOf(me.order);
    sfx.play('till', { gain: 0.6 });
    say(`Paid ₹${bill + tip}. Thank you`);
    earn('tiffin');
    clear(me.seat, me.plate);
    me.plate = null;
    me.phase = 'paid';
    rev++;
    return true;
  };

  const tiffin = {
    get holds() {
      return mode !== 'walk';
    },
    // (at a station: the close-up looks down at its worktop, and nothing outdoors is in it)
    get inside() {
      return mode === 'station';
    },
    // (at the house: the party's beat doesn't kick the glow, ../herostage.js; `hush` above)
    get hush() {
      return hush;
    },
    // (a day on: the party dresses you in the kitchen's whites, ../herostage.js)
    get working() {
      return job.on;
    },
    update(dt, time, w) {
      t += dt;
      walker = w ?? walker;
      job.update(dt);
      if (me?.phase === 'cooking' && (me.wait -= dt) <= 0) {
        const mine = me;
        mine.phase = 'coming';
        bring(mine.seat, mine.order).then((plate) => {
          if (mine.gone) return clear(mine.seat, plate);
          mine.plate = plate;
          mine.full = left() || 1;
          mine.phase = 'eating';
          rev++;
        });
        rev++;
      }
      staff.update(dt, time);
      props?.update(dt);
      // (a station's view offset let go as the walk takes the camera back, ./framing.js)
      if (mode === 'walk' && shift.on) {
        const k = reduced ? 1 : 1 - Math.exp(-dt * 4);
        shift.x -= shift.x * k;
        shift.y -= shift.y * k;
        if (Math.abs(shift.x) + Math.abs(shift.y) < 0.5) {
          shift.on = false;
          camera.clearViewOffset();
        } else camera.setViewOffset(camera.aspect * 1000, 1000, shift.x, shift.y, camera.aspect * 1000, 1000);
      }
      // (before a day, every station laid out as it will be, bare and untouched: only the signs wait for the job)
      const works = Object.fromEntries(STATION_KINDS.map((k) => [k, job.on ? job.work(k) : idleAt(k)]));
      closeups.sync(works);
      closeups.update(dt, time);
      // (the signs read the day a few times a second; the meters every frame)
      if ((signsAt -= dt) <= 0) {
        signsAt = 0.15;
        lit = job.on ? job.signs() : {};
        like = Object.fromEntries(Object.entries(lit).map(([k, x]) => [k, x.phase !== 'wanted' ? x.id : null]));
      }
      signs?.update(lit, mode === 'station' ? atKind : null, t, { hide: !job.on });
      meters.update(Object.fromEntries(STATION_KINDS.map((k) => [k, job.on ? (job.work(k)?.st.gauge() ?? null) : null])), t);
      worksets.update(dt, t, {
        stations: Object.fromEntries(STATION_KINDS.map((k) => [k, works[k].st])),
        open: mode === 'station' && job.on ? atKind : null,
        anchors: house.anchors.stations,
        hands: job.on ? job.hands : [],
        asOf: (k) => like[k] ?? null,
        camera,
        holder: house.group,
        act: (id, value, how) => tiffin.act(id, value, how),
        pick: (ray) => (mode === 'station' ? closeups.pick(atKind, ray) : null),
      });
      {
        const want = mode === 'station' && job.on ? pointing({ first: true, guide: { wants: [pointWant], at: 0 }, touched }) : null;
        if (want && matches(want, worksets.touching)) touched.add(want);
        pointer.show(want && !touched.has(want) ? worksets.where(atKind, want, pointAt) : null);
        pointer.update(dt, t);
      }
      // what's within reach, on foot
      const at = mode === 'walk' && walker?.on ? walker.state() : null;
      const was = near?.id ?? null;
      near = at ? nearTo(at.x, at.z, at.y ?? 0, { job: job.on, seatsTaken: taken }) : null;
      if ((near?.id ?? null) !== was) rev++;
      if (shelfOpen && (near?.id !== 'manager' || job.on)) {
        shelfOpen = false;
        rev++;
      }
      // the house's sounds by where the camera is
      const p = camera.position;
      const dHall = Math.hypot(p.x - HALL[0], p.z - HALL[1]);
      indoors = indoors ? inside(p.x, p.z) : inside(p.x - DOORWAY, p.z);
      const inn = indoors;
      const [lx0, lx1, lz0, lz1] = TIFFIN.lot;
      const atHouse = p.x > lx0 - HUSH && p.x < lx1 && p.z > lz0 - 1 && p.z < lz1 + 1;
      hush = reduced ? (atHouse ? 1 : 0) : approach(hush, atHouse ? 1 : 0, 3, dt);
      roomLight = approach(roomLight, inn ? ROOM_LIGHT : night, 5, dt);
      scene.environmentIntensity = roomLight;
      const walledIn = walls.update(camera, mode !== 'station');
      // (the front's things out on the court, out of sight from in here: not drawn)
      house.front.group.visible = !walledIn && mode !== 'station';
      // (and his photos in the hall and outside: no station sees them, ../photos.js PHOTOS_AWAY)
      if (photosAway) photosAway.visible = mode !== 'station';
      // the doors, to whoever's near them
      comers.length = 0;
      const you = walker?.on ? walker.state() : null;
      if (you) comers.push([you.x, you.z]);
      // (and the camera: a door doesn't shut in the view's face while it follows you through)
      comers.push([p.x, p.z]);
      for (const id of people) {
        if (!staff.shown(id)) continue;
        const a = staff.at(id);
        if (a) comers.push([a.x, a.z]);
      }
      house.doors.update(dt, comers, { reduced });
      if (warm && renderer) {
        warm = false;
        precompile(renderer, house.group, camera, scene, target() ?? undefined);
      }
      lampsOn = lampsOn ? dHall < LIGHTS + LIGHT_BAND : dHall < LIGHTS - LIGHT_BAND;
      lamps = reduced ? (lampsOn ? 1 : 0) : approach(lamps, lampsOn ? 1 : 0, 2.5, dt);
      house.lit(lamps);
      sfx.level('murmur', inn ? 0.32 : Math.max(0, 1 - dHall / 22) * 0.18);
      sfx.level('fan', inn ? 0.1 : 0);
      const by = (kind, base) => {
        const s = STATIONS[kind].stand;
        const k = Math.max(0, 1 - Math.hypot(p.x - s[0], p.z - s[1]) / 12);
        return job.station?.kind === kind ? 0.7 : base * k;
      };
      sfx.level('sizzle', by('tawa', job.on ? 0.1 : 0.4));
      sfx.level('fry', by('fryer', 0.12));
      sfx.level('steam', by('steamer', 0.15));
      sfx.level('boil', by('stove', job.on ? 0.1 : 0.3));
    },
    view(cam, dt) {
      const ease = reduced ? 1 : 1 - Math.exp(-dt * 4);
      if (mode === 'walk') return;
      // (under reduced motion it cuts there rather than gliding)
      const k = reduced ? 1 : fresh ? 0 : 1 - Math.exp(-dt * 5);
      if (fresh) {
        cam.getWorldDirection(looking).multiplyScalar(2).add(cam.position);
        fresh = false;
      }
      // (a turn of the head: the aim swung round the eye)
      spin.copy(aim).sub(eye).applyAxisAngle(THREE.Object3D.DEFAULT_UP, off.yaw);
      spin.y += off.pitch * spin.length();
      spin.add(eye);
      cam.position.lerp(eye, k || 0.0001);
      looking.lerp(spin, k || 0.0001);
      cam.lookAt(looking);
      // (in a share of a 1000-high screen, so the offset reads the same at any size)
      const W = cam.aspect * 1000;
      const free = mode === 'station' && freeArea ? { l: freeArea.l * W, t: freeArea.t * 1000, r: freeArea.r * W, b: freeArea.b * 1000 } : null;
      const want = mode === 'station' ? frameStation(STATIONS[atKind]?.frame, { w: W, h: 1000, free }) : { fov: 58, x: 0, y: 0 };
      let moved = false;
      if (Math.abs(cam.fov - want.fov) > 0.01) {
        cam.fov += (want.fov - cam.fov) * ease;
        moved = true;
      }
      if (Math.abs(shift.x - want.x) + Math.abs(shift.y - want.y) > 0.05 || (shift.on && cam.view?.fullWidth !== W)) {
        shift.x += (want.x - shift.x) * ease;
        shift.y += (want.y - shift.y) * ease;
        shift.on = true;
        cam.setViewOffset(W, 1000, shift.x, shift.y, W, 1000);
      } else if (moved) cam.updateProjectionMatrix();
    },
    // the free part of the screen, as shares of it ({ l, t, r, b }, 0 to 1), or null (./TiffinHud.jsx)
    frame(area) {
      freeArea = area ?? null;
    },
    // what the step to do now wants the hand on, the first time at a station (./pointer.js), or null
    point(want) {
      pointWant = want ?? null;
    },
    look(dx, dy) {
      if (mode === 'walk') return;
      const reach = mode === 'seat' ? 1.4 : 0.35;
      off.yaw = Math.max(-reach, Math.min(reach, off.yaw - dx * 0.004));
      off.pitch = Math.max(-0.5, Math.min(0.6, off.pitch - dy * 0.003));
    },
    // a click on the 3D: at a station, what's on its worktop (./bins.js); at the table, a bite of what was clicked on
    click(ray) {
      // (at a station everything's taken by the press itself: grab)
      if (mode !== 'seat' || me?.phase !== 'eating' || !me.plate) return false;
      const hit = ray.intersectObject(me.plate, true).find((h) => {
        let o = h.object;
        while (o && !o.userData.eat) o = o.parent;
        return o && o.userData.eat.left > 0;
      });
      return hit ? bite(hit.object) : false;
    },
    // the pointer over the 3D at a station: what's under it, lifted a little, its name for the HUD
    hover(ray) {
      const name = mode === 'station' ? worksets.hover(ray) : null;
      felt();
      if (name !== hovered) {
        hovered = name;
        rev++;
      }
      return Boolean(name);
    },
    // at a station: a thing on the worktop picked up (or a bell, a piece in the oil, pressed)
    grab(ray) {
      if (mode !== 'station') return false;
      const took = worksets.grab(ray);
      felt();
      return took;
    },
    carry: (ray) => worksets.carry(ray),
    drop: (ray) => worksets.drop(ray),
    act(id, value, how) {
      if (!id) return false;
      if (id === 'near') return near ? tiffin.act(near.id) : false;
      if (id.startsWith('seat:')) return !job.on && sit(Number(id.slice(5)));
      if (id === 'manager') {
        if (job.on) {
          say(`Day’s on: ${job.peek()?.line.length ?? 0} at the window`);
          return true;
        }
        job.start();
        warm = true;
        rev++;
        return true;
      }
      // the day worked as the Owner, everything open (the save keeps it)
      if (id === 'owner') {
        if (job.on || mode !== 'walk') return false;
        save.set(asOwner(save.get()));
        decor(LAST_RANK);
        job.start();
        warm = true;
        rev++;
        return true;
      }
      // the manager's shelf as a controller menu (Up on a pad by him: ../pad.js), or put back (false)
      if (id === 'shelf') {
        shelfOpen = value ?? (!shelfOpen && !job.on && near?.id === 'manager');
        rev++;
        return true;
      }
      if (id === 'quit') return job.quit(), rev++, true;
      if (id === 'summary') return job.dismiss(), rev++, true;
      // the tips spent on the shop's shelf, with no day on (./shop.js)
      if (id === 'buy') {
        const next = job.on ? null : buy(save.get(), shop.get(), value);
        if (!next) return false;
        shop.set(next);
        sfx.play('till', { gain: 0.6 });
        say(`${UPGRADES[value].name}: bought`);
        rev++;
        return true;
      }
      if (id === 'again') {
        if (me?.phase !== 'paid') return false;
        me.phase = 'menu';
        me.order = null;
        rev++;
        return true;
      }
      if (id === 'stand') return stand(), true;
      if (id === 'order') return order(value);
      if (id === 'bite') return bite(null);
      if (id === 'pay') return pay(value ?? 0);
      const done = job.act(id, value, how);
      rev++;
      return done;
    },
    // Esc: out of the station, up from the table; false with nothing to leave
    back() {
      if (mode === 'station') return job.act('leave');
      if (mode === 'seat') {
        stand();
        return true;
      }
      return false;
    },
    // a dish's picture (./thumbs.js), or '' without a renderer
    thumb: (id) => thumbs.url(id),
    peek() {
      const j = job.peek();
      const save0 = save.get();
      const rank = rankOf(save0.points);
      return {
        rev,
        mode,
        near: mode === 'walk' ? near : null,
        shelf: shelfOpen,
        hover: mode === 'station' ? hovered : null,
        toast: toast && t - toast.at < 4 ? toast.text : null,
        guest: me && { phase: me.phase, order: me.order, bill: me.order ? billOf(me.order) : 0, left: me.phase === 'eating' ? Math.round((left() / (me.full || 1)) * 100) / 100 : null },
        job: j,
        save: { day: save0.day, points: save0.points, rank, rankName: RANKS[rank].name, next: RANKS[rank + 1]?.points ?? null },
        // (the shelf, and what the next day holds: ./shop.js, ./events.js)
        shop: { wallet: walletOf(save0, shop.get()), owned: shop.get().owned },
        next: eventOf(save0.day) ? EVENTS[eventOf(save0.day)] : null,
      };
    },
    dispose() {
      gone = true;
      if (shift.on) camera.clearViewOffset();
      scene.environmentIntensity = night;
      house.front.group.visible = true;
      if (photosAway) photosAway.visible = true;
      house.lit(0);
      walls.dispose();
      job.dispose();
      closeups.dispose();
      signs?.dispose();
      meters.dispose();
      worksets.dispose();
      pointer.dispose();
      thumbs.dispose();
      props?.dispose();
      sfx.dispose();
      staff.dispose();
      for (const a of ambient) drop(a.plate);
      food.dispose();
    },
  };
  staff.group.visible = true;
  return tiffin;
}
