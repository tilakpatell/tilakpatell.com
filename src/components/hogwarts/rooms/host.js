// The rooms, hosted (the design’s §4.4): a room is built when its door is
// gone through and disposed on leaving; the grounds stay built but hidden
// under it, so going out is instant. Rooms are built in their own frame and
// stood at ROOM_ORIGIN, far below the grounds, so a room never stands in the
// grounds’ fog or their shadow cascades. Inside, you walk as you walk on the
// shore (play/walk.js) on the room’s floor, round its colliders, inside its
// walls; Esc is the way out (the kit’s Exit says so), and E at one of its
// doors goes on into the next room or out.
//
// A room is seen by its own light, not the hour outside: the host puts out every light
// outside it, rights its hemisphere lights (their sky is toward where they stand in the
// world), turns off the look’s bounce of the lawn, and sets the look’s full light and the
// exposure (a room’s `full`, `exposure` and `shade` say otherwise; the defaults 1.2, 1.1
// and a warm dark). The grounds’ next relight puts theirs back.
//
//   ROOM_ORIGIN: [x, y, z]   (rooms/index.js’s, Lane C’s, when it lands)
//   LOCAL: { id: { name, load } } the rooms this lane has made, until the registry lists them
//   solidsOf(colliders) → [{ at, r }]: circles for the walk (a box laid as a row of them)
//   createRoomHost({ rt, scene, camera, house, tier, reduced, outside, lights, tell, load, context, lesson, grade })
//     → { enter(id, { at, yaw, props, walk, from }) → Promise<room>, back() → bool, leave(), room, id,
//         step(dt, input, touch) → bool, place(at, yaw), walk(at, yaw), word(text), dispose() }
//     outside: the grounds’ objects hidden while in a room; lights: the grounds’ lights, dimmed
//     context() → props every room is built with (the house, the Sorting’s password, the hour)
//     out() → the world’s way out to the grounds (a room’s great doors)
//     grade(inside): the grounds’ grade told a room is up (true) or down (false): what the hour sets in the
//       picture (the night’s moonlit drain) is the grounds’, not a room’s lit by its own lamps
//     lesson(id, { p, yaw }) → a lesson started where a classroom sets it out (p in the world), Lane E’s;
//       left out, a classroom’s lesson door says the lesson isn’t on
//     tell('room', { id, name } | null) as one is entered or left; tell('near', { door } | null) at a door inside
//     back(): out of a room gone into from another, back into that one at the door you took; false if none
//
// A room may stand in the world instead (`origin`: [x, y, z], where its own
// frame’s origin goes; the Astronomy Tower’s top on the far castle’s
// gallery), and then the grounds stay up round it: everything the walk and
// the doors read is offset by where it stands, and frame([x, z]) gives the
// room’s own coordinates back (the Map’s).
//
// A room’s module (its default export) has build(rt, ctx) → room, or a
// Promise of one; ctx: { house, tier, renderer, props, from, leave(), say(text),
// tell(type, data), place(at, yaw), hold(on) }. A room: { id, name, group,
// spawn: { at: [x, y, z], yaw }, colliders, floors, doors: [{ id, at: [x, z],
// r, faces, name, verb?, to: 'out' | roomId, act?() }], places, bounds,
// level?, floorAt(x, z) → y, solidsNow?(), step(dt, ctx), set(props), word?(text),
// info(), dispose() }: every place in the room’s own frame (the host stands it
// at the origin). A door with `act` does what it says (a stair climbed, a
// password asked) rather than lead anywhere; `level` is the floor the walk
// may not step down from (a landing’s edge), read every step.
// Lane F’s, for Hogsmeade: a room may list `spots` ([{ id, at, r, verb, label }],
// things to use: E by one calls the room’s use(id)), a door may say where in
// the next room it comes out (`toAt`, `toYaw`), a door `to: 'out'` with a verb
// is a way out to the grounds (the road home, the Willow’s roots), a room may
// bring its own `fog` (an outdoor set’s), and a room marked `hub` in LOCAL (the
// village’s street) is a fresh start: Esc from it goes out, not back.

import { Color, Mesh, PlaneGeometry } from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { createWalker } from '../play/walk';
import { ROOM_ORIGIN } from './origin';

export { ROOM_ORIGIN };

export const LOCAL = {
  greatHall: { name: 'The Great Hall', load: () => import('./greatHall.js') },
  staircase: { name: 'The Grand Staircase', load: () => import('./staircase.js') },
  gryffindor: { name: 'The Gryffindor common room', load: () => import('./common/gryffindor.js') },
  slytherin: { name: 'The Slytherin common room', load: () => import('./common/slytherin.js') },
  ravenclaw: { name: 'The Ravenclaw common room', load: () => import('./common/ravenclaw.js') },
  hufflepuff: { name: 'The Hufflepuff common room', load: () => import('./common/hufflepuff.js') },
  kitchens: { name: 'The kitchens', load: () => import('./kitchens.js') },
  // (each house’s dormitory, up or along from its common room: common/dorm.js)
  gryffindorDorm: { name: 'The Gryffindor dormitory', load: () => import('./common/dorm.js').then((m) => m.dormOf('gryffindor')) },
  slytherinDorm: { name: 'The Slytherin dormitory', load: () => import('./common/dorm.js').then((m) => m.dormOf('slytherin')) },
  ravenclawDorm: { name: 'The Ravenclaw dormitory', load: () => import('./common/dorm.js').then((m) => m.dormOf('ravenclaw')) },
  hufflepuffDorm: { name: 'The Hufflepuff dormitory', load: () => import('./common/dorm.js').then((m) => m.dormOf('hufflepuff')) },
  library: { name: 'The library', load: () => import('./library.js') },
  potions: { name: 'The Potions dungeon', load: () => import('./potions.js') },
  charms: { name: 'The Charms classroom', load: () => import('./charms.js') },
  defence: { name: 'The Defence Against the Dark Arts classroom', load: () => import('./defence.js') },
  requirement: { name: 'The Room of Requirement', load: () => import('./requirement.js') },
  owlery: { name: 'The Owlery', load: () => import('./owlery.js') },
  astronomy: { name: 'The top of the Astronomy Tower', load: () => import('./astronomy.js') },
  // Hogsmeade (Lane F): the village as an outdoor set, three insides, the Shack and the passage to it
  hogsmeade: { name: 'Hogsmeade', hub: true, load: () => import('./hogsmeade.js') },
  honeydukes: { name: 'Honeydukes', load: () => import('./honeydukes.js') },
  broomsticks: { name: 'The Three Broomsticks', load: () => import('./broomsticks.js') },
  hogshead: { name: 'The Hog’s Head', load: () => import('./hogshead.js') },
  shack: { name: 'The Shrieking Shack', load: () => import('./shack.js') },
  tunnel: { name: 'The passage under the Willow', load: () => import('./tunnel.js') },
};

// a room’s things to use as doors that act, read each step (a sweet taken is gone
// from the room’s list): their reach a little shorter than a door’s, and a door
// in reach wins over them, being later in the list
const doorsOf = (r) => [...(r.spots ?? []).map((p) => ({ id: `spot:${p.id}`, at: p.at, r: (p.r ?? 1) - NEAR * 0.5, name: p.label, verb: p.verb ?? 'Use', act: () => r.use?.(p.id) })), ...(r.doors ?? [])];

export function solidsOf(colliders = []) {
  const out = [];
  for (const c of colliders) {
    if (!c) continue;
    if (c.kind === 'box') {
      // (a box as a row of circles down its longer side, each as wide as its shorter)
      const long = Math.max(c.w, c.d);
      const short = Math.min(c.w, c.d);
      const n = Math.max(1, Math.ceil(long / short));
      const along = c.w >= c.d ? [Math.cos(c.turn ?? 0), -Math.sin(c.turn ?? 0)] : [Math.sin(c.turn ?? 0), Math.cos(c.turn ?? 0)];
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n - 0.5;
        out.push({ at: [c.at[0] + along[0] * k * long, c.at[1] + along[1] * k * long], r: short / 2 });
      }
    } else out.push({ at: c.at, r: c.r });
  }
  return out;
}

const NEAR = 2.2; // m from a door’s middle, beyond its own reach, its prompt shows

export function createRoomHost({ rt, scene, camera, house, tier = 'high', reduced = false, outside = [], lights = [], tell = () => {}, load = (id) => LOCAL[id]?.load?.(), context = () => ({}), out: out_ = null, lesson = null, grade = null }) {
  let room = null;
  let id = null;
  let walker = null;
  const behind = []; // the rooms gone through to get here: [{ id, at, yaw }]
  // (out to the grounds, the world’s way: it puts you back where you went in)
  const out = () => {
    behind.length = 0;
    if (out_) out_();
    else host.leave();
  };
  let wasFog = null;
  let near = null;
  let gone = false;
  let entering = 0;
  let arriving = null;

  // (every light outside the room is put out, not turned down to nothing: a light at no strength is still
  // in every material’s loop, and the grounds’ sun would still draw its shadow maps for a room no sun reaches)
  const dark = new Set();
  const hideOutside = (hide) => {
    for (const o of outside) if (o) o.visible = !hide;
    if (hide) {
      const inRoom = (o) => {
        for (let p = o; p; p = p.parent) if (p === room?.group) return true;
        return false;
      };
      const put = (l) => {
        if (!l?.isLight || !l.visible || inRoom(l)) return;
        l.visible = false;
        dark.add(l);
      };
      for (const l of lights) put(l);
      scene.traverse?.(put);
      wasFog = scene.fog;
      scene.fog = room?.fog ?? null;
    } else {
      for (const l of dark) l.visible = true;
      dark.clear();
      if (wasFog) scene.fog = wasFog;
      if (bounceWas != null) house.uniforms.uLookBounce.value.y = bounceWas;
      bounceWas = null;
    }
  };
  // (the look bounces the grounds’ green up onto whatever is low over the ground and faces sideways or down;
  // a room stands far under the ground, so every wall in it took the lawn’s colour: off while a room is up)
  let bounceWas = null;
  // a room’s own light to measure by (the house look’s “full light” and the exposure it is seen at: the
  // grounds set theirs by the hour, and a room gone into at noon was judged by the sun; theirs comes
  // back with the grounds’ next relight)
  const FULL = new Color(1, 1, 1);
  const lightRoom = (r, outdoor) => {
    // (an outdoor set, the village’s street, is seen by the grounds’ own hour: only its shade is its own)
    if (outdoor) return house?.set?.({ shadow: new Color(r.shade ?? 0x2e2219) });
    house?.set?.({ shadow: new Color(r.shade ?? 0x34261b) });
    house?.light?.({ ambient: { color: FULL, intensity: r.full ?? 1.2 } });
    const bounce = house?.uniforms?.uLookBounce?.value;
    if (bounce && bounceWas == null) {
      bounceWas = bounce.y;
      bounce.y = 0;
    }
    const renderer = rt?.gfx?.renderer;
    if (renderer) renderer.toneMappingExposure = r.exposure ?? 1.1;
  };

  // where a room’s own frame stands in the world: its `at`, or far below the grounds
  // (`origin`, not `at`: the staircase has an at(landing) of its own)
  const originOf = (r) => (Array.isArray(r?.origin) ? r.origin : ROOM_ORIGIN);
  // (read every step: a room whose floor moves under you, the staircase’s, changes them as you go)
  const worldOf = (r) => {
    const o = originOf(r);
    const shift = (list) => (o[0] || o[2] ? list.map((c) => ({ ...c, at: [c.at[0] + o[0], c.at[1] + o[2]] })) : list);
    const fixed = shift(solidsOf(r.colliders));
    return {
      floorAt: (x, z) => o[1] + (r.floorAt?.(x - o[0], z - o[2]) ?? 0),
      get level() {
        return r.level == null ? -Infinity : o[1] + r.level;
      },
      get bounds() {
        const b = r.bounds ?? null;
        return b && (o[0] || o[2]) ? { x0: b.x0 + o[0], x1: b.x1 + o[0], z0: b.z0 + o[2], z1: b.z1 + o[2] } : b;
      },
      get solids() {
        const now = r.solidsNow?.();
        return now ? shift(now) : fixed;
      },
    };
  };
  let hidden = false;
  // a door's room fetched ahead as you come within reach of it: its code is in hand when E is pressed, so the veil
  // goes up at once (once a room; a fetch that fails is quiet, the door says it is locked when it is gone through)
  const fetched = new Set();
  const ahead = (door) => {
    const to = door?.to;
    if (!to || to === 'out' || door.act || to === id || fetched.has(to)) return;
    fetched.add(to);
    try {
      Promise.resolve(load(to)).catch(() => {});
    } catch {
      // (a load that throws as it is asked: the same, quiet)
    }
  };

  // A room comes in over its first frames, not in one: three makes a mesh’s shader in the frame it is first
  // drawn, and a room shown whole made seventy in one frame (the door froze for seconds). On WebGPU the
  // runtime’s pipeline guard already holds a mesh out of the frame until its shader lands; on the WebGL 2
  // backend nothing does, so here the room’s meshes are shown PER_FRAME a frame, the largest first (the
  // walls and the floor are there at once, the small things follow within a second).
  const PER_FRAME = 3;
  const nextFrame = () => new Promise((done) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => done()) : setTimeout(done, 0)));
  const sizeOf = (o) => {
    const g = o.geometry;
    return g ? ((g.index ? g.index.count : (g.attributes?.position?.count ?? 0)) / 3) * (o.isInstancedMesh ? o.count : 1) : 0;
  };
  const comeIn = async (r) => {
    const held = [];
    r.group.traverse((o) => (o.isMesh || o.isPoints || o.isLine) && o.visible && held.push(o));
    if (held.length <= PER_FRAME) return;
    held.sort((p, q) => sizeOf(q) - sizeOf(p));
    for (const o of held) o.visible = false;
    for (let i = 0; i < held.length; i += PER_FRAME) {
      // (left while it was coming in: everything as it was, for whoever disposes it)
      if (room !== r) return held.forEach((o) => (o.visible = true));
      for (const o of held.slice(i, i + PER_FRAME)) o.visible = true;
      await nextFrame();
    }
  };

  // The door's cover. Three links a mesh's shader program the first time the mesh is drawn, and the runtime
  // cannot link them ahead in this version (its compile keys them apart from the frame's own), so a room's
  // sixty or seventy programs linked in the frames after the door, in view: the hitch at every door. Behind a
  // black veil the room is drawn for real while the eye turns through it a quarter at a time, so what links,
  // links unseen; the veil lifts when two frames running come in inside budget, or at a cap (frames and the
  // clock both: a software renderer's slow frames must not hold it for minutes), and fades. A room whose things
  // come in late (the Great Hall's figures) gives a `ready`: the veil waits for it, to a cap, and turns again.
  //
  // Where the runtime can link ahead (gfx.compile, linking where the frame draws), the room's programs are linked
  // behind the veil before a frame of it is turned through: the eye's four quarters, wide, from where you stand,
  // with the world's own camera and the whole scene (three keys a program by the scene's lights and the camera,
  // so a clone or the room's group alone would link others), the eye put back before each wait (the compile
  // reads it at once; frames drawn meanwhile draw from the real eye). The veil is then a short safety net for
  // what arrives late (QUICK).
  const COVER = { quarters: 4, frames: 2, goodMs: 34, capMs: 1500, readyMs: 2500, minFrames: 10, fade: 6 };
  const QUICK = { frames: 1, capMs: 600, minFrames: 4 };
  const linkAhead = async (eye, yaw, live) => {
    const compile = rt?.gfx?.compile;
    if (typeof compile !== 'function') return false;
    const was = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov };
    const put = () => {
      camera.position.copy(was.p);
      camera.quaternion.copy(was.q);
      camera.fov = was.fov;
      camera.updateProjectionMatrix?.();
      camera.updateMatrixWorld?.(true);
    };
    for (let q = 0; q < COVER.quarters && live(); q++) {
      camera.position.copy(eye);
      camera.rotation.set(0, yaw + (q * Math.PI) / 2, 0);
      camera.fov = 100;
      camera.updateProjectionMatrix?.();
      camera.updateMatrixWorld?.(true);
      let done;
      try {
        done = compile.call(rt.gfx, scene, camera, scene);
      } finally {
        put();
      }
      await Promise.resolve(done).catch(() => {});
    }
    return true;
  };
  const veil = (() => {
    const m = new MeshBasicNodeMaterial({ color: 0x000000, transparent: true, opacity: 1, depthTest: false, depthWrite: false, fog: false });
    m.userData.noHouse = true;
    const v = new Mesh(new PlaneGeometry(4, 4), m);
    // (never held out of a frame by the node renderer's pipeline guard, as the chain's own quads are not:
    // lib/three/pipelineGuard.js. Its build is keyed by the scene's lights and fog, which a room going in
    // changes, so for the frames its new build took the guard left the veil out while the room's meshes
    // whose builds were cached drew: the hall seen mid-cover, measured on the canvas. Its build, one black
    // basic material, is made in the frame instead)
    v.isQuadMesh = true;
    v.renderOrder = 1e6;
    v.frustumCulled = false;
    v.visible = false;
    v.name = 'rooms:cover';
    // (put square in front of the eye as it is drawn, not only when the cover moves it: up over the grounds
    // before a room is built, the grounds' own walk still moves the eye under it)
    v.onBeforeRender = () => veilOn();
    return v;
  })();
  // (the veil just in front of the eye, square to it)
  const veilOn = () => {
    veil.position.copy(camera.position);
    veil.quaternion.copy(camera.quaternion);
    veil.translateZ(-0.25);
    veil.updateMatrixWorld(true);
  };
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  // (one cover live at a time: a new one takes over the last. `heldBefore` is the walk's hold from before the first
  // of them, given back when the last ends or is put away; the eye, as it was, put back before the veil lifts)
  let covering = 0;
  let coverOn = false;
  let heldBefore = false;
  const uncover = () => {
    veil.visible = false;
    veil.removeFromParent();
    if (coverOn) host.hold = heldBefore;
    coverOn = false;
  };
  // The veil up before the room is built (the design's lane C, 2026-12-13): a room's build is one long frame on the
  // main thread (the Great Hall's, 56 programs and 61 MB of pictures sent to the chip in software), and built first it
  // froze on the picture of the lawn. Faded in over a few frames from whatever is showing, then one frame drawn whole
  // black, then the build: what it freezes is a black page. The walk and the room are held from its start, as the
  // cover's are; cover(r) takes it over once the room stands. False when it was put away meanwhile (a leave, another door).
  const veilUp = async () => {
    const ticket = ++covering;
    if (!coverOn) heldBefore = host.hold;
    coverOn = true;
    host.hold = true;
    const from = veil.parent && veil.visible ? veil.material.opacity : 0;
    scene.add(veil);
    veil.visible = true;
    veilOn();
    for (let k = 1; k <= COVER.fade && covering === ticket; k++) {
      veil.material.opacity = Math.max(from, k / COVER.fade);
      await nextFrame();
    }
    if (covering === ticket) await nextFrame();
    return covering === ticket;
  };
  const cover = async (r) => {
    if (!camera || !scene || typeof requestAnimationFrame !== 'function') return;
    const ticket = ++covering;
    if (!coverOn) heldBefore = host.hold;
    coverOn = true;
    host.hold = true;
    scene.add(veil);
    veil.visible = true;
    veil.material.opacity = 1;
    const eye = camera.position.clone();
    const was = { q: camera.quaternion.clone(), fov: camera.fov };
    const look = eye.clone();
    const yaw = walker?.state?.yaw ?? 0;
    const t0 = now();
    let last = t0;
    let frames = 0;
    let good = 0;
    const live = () => room === r && covering === ticket;
    // (linked ahead behind the veil where the runtime can; then the cover is the short net)
    veilOn();
    const ahead = await linkAhead(eye, yaw, live);
    const per = ahead ? QUICK : COVER;
    // (a frame: how long since the last, and whether it came in inside budget)
    const tick = async () => {
      veilOn();
      await nextFrame();
      const t = now();
      good = t - last < COVER.goodMs ? good + 1 : 0;
      last = t;
      frames++;
    };
    // the turn: each quarter held a frame or two, looking level from where you stand
    const turn = async () => {
      for (let q = 0; q < COVER.quarters && live(); q++) {
        const a = yaw + (q * Math.PI) / 2;
        look.set(eye.x - Math.sin(a), eye.y, eye.z - Math.cos(a));
        camera.lookAt(look);
        for (let k = 0; k < per.frames && live(); k++) await tick();
      }
    };
    await turn();
    // (what comes in late: waited for while frames go on being drawn, then turned through once more)
    if (r.ready?.then) {
      let settled = false;
      r.ready.then(
        () => (settled = true),
        () => (settled = true),
      );
      while (live() && !settled && now() - t0 < COVER.readyMs) await tick();
      if (settled && ahead && live()) await linkAhead(eye, yaw, live);
      if (settled) await turn();
    }
    while (live() && good < 2 && !(now() - t0 > per.capMs && frames >= per.minFrames)) await tick();
    // (taken over by another room's cover, or the room left: that one, or leave(), puts things away)
    if (covering !== ticket) return;
    // the eye exactly as it was (the walk puts it each frame from here on, pitch and all), the walk given back
    camera.position.copy(eye);
    camera.quaternion.copy(was.q);
    if (camera.fov !== was.fov) {
      camera.fov = was.fov;
      camera.updateProjectionMatrix?.();
    }
    camera.updateMatrixWorld?.(true);
    host.hold = heldBefore;
    coverOn = false;
    for (let k = 1; k <= COVER.fade && covering === ticket && room === r; k++) {
      veil.material.opacity = 1 - k / COVER.fade;
      veilOn();
      await nextFrame();
    }
    if (covering !== ticket) return;
    veil.visible = false;
    veil.removeFromParent();
    host.lifted = now();
  };

  const host = {
    // (the checks’ named views hold the camera where they put it: the walk doesn’t move it)
    hold: false,
    get room() {
      return room;
    },
    get id() {
      return id;
    },
    get walker() {
      return walker;
    },
    // (the door's cover is up)
    get covered() {
      return coverOn;
    },
    async enter(roomId, { at = null, yaw = null, props = {}, walk = true, from = null } = {}) {
      const ticket = ++entering;
      const mod = await load(roomId);
      const def = mod?.default ?? mod;
      if (!def?.build) throw new Error(`rooms: no room ${roomId}`);
      // (behind the door's cover the room is drawn whole; without one, it comes in a few meshes a frame)
      const covered = walk && typeof requestAnimationFrame === 'function' && Boolean(camera && scene);
      // (the veil up first, so the build's long frame is behind it; a leave or another door meanwhile takes over)
      if (covered && (gone || ticket !== entering || !(await veilUp()))) return null;
      if (gone || ticket !== entering) return null;
      const ctx = {
        house,
        tier,
        renderer: rt?.gfx?.renderer ?? null,
        props: { ...context(), ...props },
        from,
        leave: () => host.back() || host.leave(),
        say: (text) => tell('toast', { text }),
        tell,
        place: (to, turn) => {
          const o = originOf(room);
          walker?.place([to[0] + o[0], to[1] + o[2]], turn);
        },
        hold: (on) => (host.hold = Boolean(on)),
        // (on through a door of the room’s own making, Esc coming back; or out to the grounds)
        enter: (to) => host.enter(to, { from: roomId }).catch(() => tell('toast', { text: `${to === 'kitchens' ? 'The kitchens' : 'That way'} is locked. Not today.` })),
        out: () => out(),
        // (a classroom’s spot, in its own frame, given to the lessons in the world’s)
        lesson: lesson ? (lessonId, p, turn = 0) => {
          const o = originOf(room);
          lesson(lessonId, { p: [p[0] + o[0], p[1] + o[1], p[2] + o[2]], yaw: turn });
        } : null,
      };
      let built;
      try {
        built = await def.build(rt, ctx);
      } catch (err) {
        // (a build that fails takes its veil down with it: the door says it is locked, over the grounds as they were)
        if (covered && ticket === entering && coverOn) {
          covering++;
          uncover();
        }
        throw err;
      }
      if (gone || ticket !== entering) {
        built?.dispose?.();
        return null;
      }
      const stood = originOf(built);
      built.group.position.set(...stood);
      built.group.traverse?.((l) => l.isHemisphereLight && l.position.set(-stood[0], Math.abs(stood[1]) + 1000, -stood[2]));
      // (gone in from another room: remember where, so Esc goes back to it; a hub starts afresh)
      if (LOCAL[roomId]?.hub) behind.length = 0;
      else if (room && from) behind.push({ id, at: walker ? [walker.state.x, walker.state.z] : null, yaw: walker?.state.yaw ?? 0 });
      // (the veil this door put up stays up over the swap: the room's cover takes it over below)
      if (room) host.leave({ quiet: true, keep: true, veiled: covered });
      room = built;
      id = roomId;
      // (stood where it goes and its hemisphere lights righted above, before it was warmed: a hemisphere light’s
      // sky is toward where it stands in the world, and a room stands two kilometres under the grounds, so left
      // where the room put it its sky was the floor’s and every floor went unlit)
      const o = stood;
      scene.add(room.group);
      house?.adopt?.(room.group);
      if (!covered && rt?.gfx?.backend === 'nodes-webgl') comeIn(room);
      // (what comes into a room after it is built — a teacher’s model, an elf, a body’s far cut, a card laid in
      // it — has a material of its own that the look was never put on, and stood grey beside what had it: the
      // look is put on whatever has arrived, once a second; adopt takes each material once)
      clearInterval(arriving);
      arriving = house?.adopt ? setInterval(() => room?.group && house.adopt(room.group), 1000) : null;
      // (the look’s shade a room’s own warm dark, not the grounds’ night blue; the world’s relight puts it
      // back outside. A room standing in the world keeps the grounds, their light and their fog)
      if (!Array.isArray(room.origin)) {
        if (hidden) hideOutside(false);
        hideOutside(true);
        lightRoom(room, Boolean(LOCAL[roomId]?.hub));
        grade?.(!LOCAL[roomId]?.hub);
        hidden = true;
      } else if (hidden) {
        hideOutside(false);
        grade?.(false);
        hidden = false;
      }
      const spawn = at ? { at, yaw: yaw ?? 0 } : { at: [room.spawn.at[0] + o[0], room.spawn.at[2] + o[2]], yaw: yaw ?? room.spawn.yaw ?? 0 };
      walker = walk ? createWalker({ camera, world: worldOf(room), at: spawn.at, yaw: spawn.yaw, reduced }) : null;
      near = null;
      tell('near', { door: null });
      tell('room', { id: roomId, name: room.name ?? def.name ?? roomId });
      if (covered && walker) await cover(room);
      return room;
    },
    // out the way you came: into the room you were in before this one, at its door
    back() {
      // (not while the door's cover is up: nothing is done behind it)
      if (coverOn) return true;
      const was = behind.pop();
      if (!was || !room) return false;
      host.enter(was.id, { at: was.at, yaw: was.yaw }).catch(() => host.leave());
      return true;
    },
    leave({ quiet = false, keep = false, veiled = false } = {}) {
      if (!keep) behind.length = 0;
      // (a room on its way in, its veil up and its build to come, is not gone into: it is disposed as its build ends)
      if (!keep) entering++;
      // (a cover up for the room being left is put away, the walk's hold given back; not a door's own veil, kept
      // over the swap from one room to the next)
      if ((coverOn || veil.parent) && !veiled) {
        covering++;
        uncover();
      }
      if (!room) return;
      clearInterval(arriving);
      arriving = null;
      // (the renderer keeps what it made for a mesh, its shadow pass’s among it, until the mesh itself says it is
      // gone: its geometry and its material let go of are not enough. Told while the room is still whole)
      room.group?.traverse?.((o) => o.isMesh && o.dispatchEvent({ type: 'dispose' }));
      room.dispose?.();
      room.group?.removeFromParent();
      room = null;
      id = null;
      walker = null;
      host.hold = false;
      near = null;
      if (hidden) hideOutside(false);
      hidden = false;
      grade?.(false);
      if (!quiet) {
        tell('near', { door: null });
        tell('room', null);
      }
    },
    place(at, yaw) {
      walker?.place(at, yaw);
    },
    // E at a door, or the prompt’s own button on touch: what the door does, or through it
    act() {
      if (coverOn) return true;
      if (!near || !room) return false;
      if (near.act) near.act();
      else if (near.to === 'out') {
        if (near.verb) out();
      } else if (behind.length && behind[behind.length - 1].id === near.to) host.back();
      else host.enter(near.to, { from: id, at: near.toAt ?? null, yaw: near.toYaw ?? null }).catch(() => tell('toast', { text: near.locked ?? 'Locked. Not today.' }));
      return true;
    },
    // a word typed into the HUD’s card (a password, a riddle’s answer), for the room that asked
    word(text) {
      room?.word?.(text);
    },
    // a point in the world in the room’s own frame (the Map’s, and the doors’)
    frame([x, z]) {
      const o = originOf(room);
      return [x - o[0], z - o[2]];
    },
    // (a room gone into without walking, the arrival’s: walk in it from here)
    walk(at, yaw = 0) {
      if (!room) return;
      walker = createWalker({ camera, world: worldOf(room), at, yaw, reduced });
      host.hold = false;
    },
    // a frame in the room: the walk, the room’s own life, the way out
    step(dt, input, touch, pressed = () => false) {
      if (!room) return false;
      if (walker && !host.hold) {
        walker.step(dt, input, touch);
        const [x, z] = host.frame([walker.state.x, walker.state.z]);
        // (the nearest door in reach: on a landing a room’s door and the stairs’ feet stand close together)
        let door = null;
        // (a door in reach wins over a room’s things to use, as the list had it; among either, the nearest)
        const inReach = (list) => {
          let best = Infinity;
          let found = null;
          for (const d of list) {
            const dist = Math.hypot(x - d.at[0], z - d.at[1]);
            if (dist < (d.r ?? 1.5) + NEAR && dist - (d.r ?? 1.5) < best) {
              best = dist - (d.r ?? 1.5);
              found = d;
            }
          }
          return found;
        };
        door = inReach(room.doors ?? []) ?? inReach(doorsOf(room).filter((d) => String(d.id).startsWith('spot:')));
        if ((door?.id ?? null) !== (near?.id ?? null) || (door && door.name !== near?.name)) {
          near = door;
          ahead(door);
          tell('near', { door: door && (door.act || door.to !== 'out' || door.verb) ? { label: door.name, verb: door.verb ?? null, room: door.to ?? null } : null });
        }
        if (pressed('act')) host.act();
      }
      // (nothing in the room happens behind the door's cover: no line said, no lesson begun)
      if (coverOn) return true;
      room?.step?.(dt, { camera, input, at: walker ? host.frame([walker.state.x, walker.state.z]) : null, hold: (on) => (host.hold = Boolean(on)) });
      return true;
    },
    dispose() {
      gone = true;
      host.leave({ quiet: true });
      covering++;
      uncover();
      veil.removeFromParent();
      veil.geometry.dispose();
      veil.material.dispose();
    },
  };
  return host;
}
