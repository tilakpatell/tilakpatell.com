// Aboard the Falcon: up out of the pilot's seat, walking the ship's inside over the shoulder or out of the eyes, and back to fly. The
// rooms are falcon.js's, walked by the rooms library's body (src/lib/rooms/walker.js); what is drawn is falconBuild.js's,
// lit by its own lamps and the star through the canopy under the shared picture (src/lib/three/picture.js).
//
// It wears the dock's face (places/dockScene.js) for scene.js: phase, hides(), frame(dt, input), view(dt, cam),
// info(), turn(dx, dy), first(), board(), leave(), light(key, fill, ambient), exposure(), so the walk on foot in a
// station's rooms (the look and its pointer lock, the keys, the thumbs on a tablet, the arrive card, the prompt
// and E) serves the walk aboard too: ./walkRoute.js sends those calls here while you are aboard.
//
// Where it runs: in the universe page's own scene, at its origin, in the ship's frame and in metres, the map hidden
// while you are aboard (the ship holds where it is: nothing flies it). The inside is built once, behind the seat,
// the first time the Falcon's cockpit is sat in (want()), and kept.
//
//   createAboard({ scene, map, renderer, tier }) → aboard
//     want(): start building, if not begun
//     ready(): built, its corners baked (or SETTLE gone by) and its reflection worn, black until the first frame aboard
//       draws it (rooms/reflect.js's two steps)
//     start({ star }) → whether you are up: star, the way to the system's star in the ship's frame, for the
//       light through the glass; false while the inside is still being built (the prompt says so)
//     use: the thing in reach (falcon.js's uses), with its prompt's words
//     board(): E: at the seat, back to the controls (the phase ends); at the ladder, up or down it; elsewhere a
//       word for the thing (info().note)
//     leave(): straight back to the seat (the menu's Leave, or a crash or a jump calling you back)
//     quit(): Esc: out of the thing you work (./activities.js), back to walking; false when none was open
//     first(): P: over the shoulder or out of the eyes, kept for the visit (lib/viewMode.js's keepView); mode() → which
//
// Who walks is the crew's lead (./aboardBody.js), seen over the right shoulder on an arm that keeps out of the walls
// (lib/three/camera/tightArm.js: 2.15 m in the hold, 1.35 m in the corridors, the cockpit and all of the RV, pulled in
// at once and to the eyes when squeezed under 0.45 m, 0.40 m in the RV), or out of their eyes, their head drawn into
// the key's shadow alone; from one to the other in a quarter of a second. At a thing you can work (the dejarik table,
// the engineering station, the galley bench, the radio) E opens it and the camera eases over it (./activities.js).
import * as THREE from 'three';
import { buildLayout } from '../../../lib/rooms/layout';
import { BODY, createBody, stepBody } from '../../../lib/rooms/walker';
import { nextFrame } from '../../../lib/three/gpuWork';
import { joinPicture } from '../../../lib/three/picture';
import { isFirst } from '../../../lib/viewMode';
import { seatAniso, sharpen } from '../../cockpit/liveProbe';
import { createInteriorPathTracer } from '../../../lib/three/interiorPathTrace';
import { createActivities } from './activities';
import { createAboardBody } from './aboardBody';
import { createWalkCamera } from './walkCamera';
import { walkOf } from './walks';

const TURN = 2.6; // radians a second, the keys turning you (the dock's)
const PITCH = [-1.2, 1.2];
const NOTE = 3; // seconds a thing's word stays up
const CLIMB = 1.1; // seconds the ladder takes, one stop
const LOOK = { yaw: 1, pitch: 1 }; // the look's radians as given
const UPLOAD_MS = 8; // milliseconds a frame the room's pictures are sent to the card in, before it is shown
const SETTLE = 2; // seconds the build waits on its corners' bake before it is ready without it
// the view kept for this visit to the map: across rooms, seats and boardings, never past it (every world
// opens behind the one you play on a new visit, docs/decisions/2026-12-03-every-world-opens-behind-the-one-you-play.md)
const storeOf = () => {
  const kept = new Map();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, `${v}`) };
};

export const WORDS = Object.freeze({
  standing: 'Standing up…',
});

// (the ship you walk: ./walks.js's row by kind; each kind's layout, build and lit picture kept once made, in `held`)
// (ship: the live ship for the engineering station, { read, mend }; beacons: the map's places for the radio; onView:
// told the view as P changes it, for the line on foot; distance: map units in words, for the radio; lead: the one
// who walks, ./aboardBody.js's)
export function createAboard({ scene, map, renderer, tier = 'high', airOf = null, ships = walkOf, ship: live = null, beacons = null, distance = undefined, onView = null, storage = storeOf(), lead = createAboardBody() }) {
  const held = new Map(); // kind → { ship, layout, building, built, picture, acts }
  let kind = 'falcon';
  let ship = ships(kind);
  let layout = buildLayout(ship.plan);
  let building = null;
  let built = null;
  let picture = null;
  let phase = null;
  let body = null;
  let yaw = 0;
  let pitch = 0;
  let room = null;
  let use = null;
  let note = null;
  let clock = 0;
  let climb = null; // { from: y, to: spot, t }
  let envWas = null;
  // (the view, over the shoulder or out of the eyes, P's and kept for the visit: ./walkCamera.js; the things you work,
  // the kind's own: ./activities.js; what the walker and the camera's arm go round, made once a kind)
  const cam = createWalkCamera({ storage, onView });
  let acts = null;
  let solids = null;
  // the decks' chain (src/runtime/imperial/picture.js), fetched the first time you stand up: the inside drawn as the
  // Star Destroyer's rooms are, GTAO in its corners, the air under its lamps, bloom and the film (deck: { picture,
  // camera, size }); the renderer's own film given back as you sit down (filmWas)
  let deck = null;
  let deckLoading = null;
  let filmWas = null;
  let interiorPT = null;
  const open = (id) => !String(id).startsWith('floor:');
  const focus = new THREE.Vector3(); // (where the picture's key fits its shadow: round you)
  const sunDir = new THREE.Vector3(0.3, 0.6, -0.75).normalize(); // (toward the star, in the ship's frame: start's, from the flight)

  // the kind's own held state, made on first asking (its layout from its plan; its build fetched by want)
  const heldOf = (k) => {
    if (!held.has(k)) {
      const s = ships(k);
      if (!s) return null;
      held.set(k, { ship: s, layout: s === ship ? layout : buildLayout(s.plan), building: null, built: null, picture: null, acts: null });
    }
    return held.get(k);
  };
  heldOf(kind);
  // (the walk's own working state is the current kind's: kept back in `held` and the next kind's taken up)
  const choose = (k) => {
    if (k === kind || !ships(k)) return Boolean(ships(k));
    acts?.close();
    Object.assign(held.get(kind), { building, built, picture, acts });
    if (built) built.root.visible = false;
    const h = heldOf(k);
    ({ ship, layout, building, built, picture, acts } = h);
    kind = k;
    solids = null;
    return true;
  };

  const want = (k = kind) => {
    const h = heldOf(k);
    if (!h) return null;
    if (!h.building)
      h.building = h.ship
        .load()
        .then(({ buildInside }) => buildInside({ tier }))
        .then(async (b) => {
          b.root.visible = false;
          scene.add(b.root);
          // (the things you work, and the one who walks, hung in the room before its programs are made)
          h.acts = createActivities({ kind: k, ship: live, beacons, distance, say: (text) => say(text) });
          try {
            h.acts.attach(b.root);
          } catch (e) {
            console.warn('aboard: the ship’s things were not hung', e);
          }
          lead.want(k, b.root);
          lead.castOn(b.sun);
          // (its reflection worn black, so the room's programs are made with an envMap, and made off the page's
          // thread while its corners' bake comes in (SETTLE at most); the reflection taken on the first frame
          // aboard: light())
          await loadDeck();
          wear(b);
          sharp(k, b);
          await Promise.all([settle(b.ao), warm(h, b)]);
          h.built = b;
          if (kind === k) [built, picture, acts] = [b, h.picture, h.acts];
          return b;
        })
        .catch((e) => {
          h.building = null;
          if (kind === k) building = null;
          console.warn(`aboard: the ${h.ship.name}’s inside did not build`, e);
        });
    if (kind === k) building = h.building;
    return h.building;
  };

  // (the build's corners' bake, waited on for at most SETTLE seconds: a bake that never lands leaves the reflection
  // without it rather than the walk without its room)
  const settle = (ao) => {
    if (!ao) return Promise.resolve();
    let timer;
    const late = new Promise((r) => (timer = setTimeout(r, SETTLE * 1000)));
    return Promise.race([Promise.resolve(ao).catch(() => null), late]).finally(() => clearTimeout(timer));
  };
  // (the room's pictures read at the card's most taps, a panel seen edge-on from a hand's breadth away: before its
  // pictures are sent to the card, and again as it is first shown, for the models that came in after it was built)
  const sharp = (k, b) => {
    if (renderer && b?.root) sharpen(b.root, seatAniso(k, renderer));
  };
  // (rooms/reflect.js, by the build's reflect and mirror: worn as it is built, taken once as it is first drawn, the
  // star aimed and the key's shadow made, by the programs the frame then draws with)
  const wear = (b) => {
    if (!b.reflect || !renderer) return;
    try {
      b.reflect(renderer);
    } catch (e) {
      console.warn('aboard: the room’s reflection was not worn', e);
    }
  };
  const mirrored = new WeakSet();
  const mirror = (b) => {
    if (!b?.mirror || mirrored.has(b)) return;
    mirrored.add(b);
    try {
      b.mirror();
    } catch (e) {
      console.warn('aboard: the room’s reflection was not taken', e);
    }
  };

  // (the decks' chain, fetched with the first build, so the first frame aboard is its and not the map's post: the
  // room's cube, taken in that frame, is drawn by the same programs as the frame, made once)
  const loadDeck = () => {
    deckLoading ??= import('../../../runtime/imperial/picture')
      .then(({ createPicture }) => {
        deck = { picture: createPicture(renderer, { level: tier, samples: Math.min(4, renderer.capabilities?.maxSamples ?? 0) }), camera: null, size: null };
      })
      .catch((e) => console.warn('aboard: the decks’ picture did not load', e));
    return deckLoading;
  };

  // (the key's shadow as the picture's key makes it, lib/three/pictureKey.js: the map's own light sets its type again
  // on every frame of the map's, so it is set back as you stand up, and the programs are made for it)
  const keyShadows = () => {
    if (!renderer?.shadowMap) return;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  };
  // (the inside's picture: its dark sky, the star's key and its shadow, every lit mesh casting but the glass)
  const joinOf = (b) => {
    const dome = new THREE.MeshBasicMaterial({ color: 0x04060b, side: THREE.BackSide });
    const p = joinPicture({ renderer, scene: b.root, tier, sun: b.sun, sunDir, dome: { material: dome, drawn: 'picture' }, space: true, toneMap: false });
    p.cast(b.root);
    for (const g of b.glass) g.castShadow = false;
    // (what is only light, the holograms, the screens and the steam of ./activities.js's things: no shadow)
    b.root.traverse((o) => {
      if (o.userData?.lightOnly) o.castShadow = false;
    });
    // (its own: the map's light (spaceLight.js) teaches no finish of the room's)
    b.root.traverse((o) => {
      for (const m of [].concat(o.material ?? [])) if (m?.userData) m.userData.ownPicture = true;
    });
    return p;
  };
  // (the room's programs made before it is first shown, as the first frame will want them: the picture joined (its
  // key's shadow and the casting are in a program's key; in space it patches no shader) and the reflection worn,
  // drawn into a target as the decks' chain draws. three's compileAsync, with the browser's parallel compiling where
  // it has it, so the page is not held while they are made; the first frame aboard had held it seconds making them)
  // (not on the node renderer, whose programs are its own: the room made as it is first drawn there, as before)
  const warm = async (h, b) => {
    if (!renderer?.compileAsync || renderer.isWebGPURenderer) return;
    const target = new THREE.WebGLRenderTarget(1, 1);
    try {
      h.picture ??= joinOf(b);
      keyShadows();
      // (its dark sky baked, the environment the glows read: in their programs' key too)
      h.picture.follow(focus, { value: 0, now: 0 });
      const was = renderer.getRenderTarget();
      let made;
      b.root.visible = true;
      try {
        renderer.setRenderTarget(target);
        made = renderer.compileAsync(b.root, new THREE.PerspectiveCamera());
      } finally {
        renderer.setRenderTarget(was);
        b.root.visible = false;
      }
      await Promise.all([made, upload(b.root)]);
    } catch (e) {
      console.warn('aboard: the room’s programs were not made ahead', e);
    } finally {
      target.dispose();
    }
  };
  // (its pictures sent to the card before it is first drawn, a few milliseconds a frame while you are in the seat; the
  // Falcon's first frame aboard had held the page seconds decoding and sending them)
  const upload = async (root) => {
    if (!renderer.initTexture) return;
    const seen = new Set();
    root.traverse((o) => {
      for (const m of [].concat(o.material ?? []))
        for (const v of Object.values(m)) if (v?.isTexture && v.image && !v.isRenderTargetTexture) seen.add(v);
    });
    // (decoded off the page's thread first, where the browser can: an image's first upload decoded it on it)
    await Promise.allSettled([...seen].map((t) => t.image?.decode?.()));
    let since = performance.now();
    for (const t of seen) {
      renderer.initTexture(t);
      if (performance.now() - since > UPLOAD_MS) {
        await nextFrame();
        since = performance.now();
      }
    }
  };

  const show = (on) => {
    map.visible = !on;
    built.root.visible = on;
    if (on) {
      sharp(kind, built);
      picture ??= joinOf(built);
      keyShadows();
      // (the inside's environment, the picture's bake of its own dark sky, worn by the whole scene while the map is
      // hidden; the scene's own given back as you sit down)
      envWas = { env: scene.environment, k: scene.environmentIntensity };
      filmWas ??= { toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure, space: renderer.outputColorSpace };
      loadDeck();
    } else {
      if (envWas) {
        scene.environment = envWas.env;
        scene.environmentIntensity = envWas.k;
        envWas = null;
      }
      if (filmWas) {
        renderer.toneMapping = filmWas.toneMapping;
        renderer.toneMappingExposure = filmWas.exposure;
        renderer.outputColorSpace = filmWas.space;
        filmWas = null;
      }
      if (deck) deck.camera = null; // (the room taken again next time: its passes fitted to the camera then)
      lead.hide();
    }
  };

  const toSpot = (name) => {
    const s = ship.plan.spots[name];
    const r = layout.rooms.get(s.room);
    body = createBody({ x: s.x, y: r.y, z: s.z, yaw: s.yaw, room: s.room });
    room = s.room;
    yaw = s.yaw;
  };

  const say = (text) => (note = { text, until: clock + NOTE });

  const self = {
    get phase() {
      return phase;
    },
    hides: () => phase === 'inside',
    owns: () => false,
    filmed: () => false,
    want,
    // (built: the kind's, or the one you walk now)
    ready: (k = kind) => Boolean(held.get(k)?.built ?? (k === kind && built)),
    kind: () => kind,
    start({ star = null, kind: k = kind, spot = 'seat' } = {}) {
      if (phase === 'inside' || !choose(k)) return false;
      want();
      if (!built) return false;
      if (star) sunDir.set(star[0], star[1], star[2]).normalize();
      picture?.set({ sunDir });
      built.aim(sunDir);
      toSpot(ship.plan.spots[spot] ? spot : 'seat');
      pitch = 0;
      phase = 'inside';
      note = null;
      // (the view as it was left this visit, at once; the arm from its full length)
      cam.reset();
      acts?.fresh();
      lead.want(kind, built.root);
      lead.castOn(built.sun);
      interiorPT?.notifyInput('start');
      show(true);
      return true;
    },
    goTo(spotName) {
      if (phase !== 'inside' || !spotName || !ship.plan.spots[spotName]) return false;
      acts?.close();
      climb = null;
      toSpot(spotName);
      pitch = 0;
      note = null;
      interiorPT?.notifyInput('spot');
      return true;
    },
    frame(dt, input = {}) {
      if (phase !== 'inside' || !body) return;
      clock += dt;
      if (note && clock > note.until) note = null;
      if (climb || input.move || input.strafe || input.turn) interiorPT?.notifyInput('move');
      // (a thing open: the keys work it and the walker stands; the things live either way)
      const working = Boolean(acts?.active());
      acts?.frame(dt, clock, working ? input : {});
      if (working) {
        lead.place(body, yaw, dt, {});
        return;
      }
      if (climb) {
        climb.t += dt / CLIMB;
        if (climb.t >= 1) {
          toSpot(climb.to);
          climb = null;
        }
        lead.hide();
        return;
      }
      yaw += -(input.turn ?? 0) * TURN * dt;
      const f = [-Math.sin(yaw), -Math.cos(yaw)];
      const r = [Math.cos(yaw), -Math.sin(yaw)];
      let dx = f[0] * (input.move ?? 0) + r[0] * (input.strafe ?? 0);
      let dz = f[1] * (input.move ?? 0) + r[1] * (input.strafe ?? 0);
      const l = Math.hypot(dx, dz);
      if (l > 1) (dx /= l), (dz /= l);
      const events = stepBody(body, { dir: { x: dx, z: dz }, run: Boolean(input.run), jump: false }, dt, { layout, open, solids: [...(ship.plan.solids ?? []), ...built.solids] });
      for (const e of events) if (e.type === 'room') room = e.to;
      room = body.room ?? room;
      use = ship.reach(body.x, body.y, body.z, room);
      lead.place(body, yaw, dt, input);
    },
    view(dt = 0) {
      if (phase !== 'inside' || !body) return null;
      const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      const eye = Math.min(lead.eye(), (body.crouch ? BODY.crouchEyes : BODY.eyes) + 0.4);
      let up = null;
      if (climb) {
        const to = layout.rooms.get(ship.plan.spots[climb.to].room).y + eye;
        up = { y: climb.from + (to - climb.from) * (climb.t * climb.t * (3 - 2 * climb.t)) };
      }
      solids ??= [...(ship.plan.solids ?? []), ...(built?.solids ?? [])];
      // (over a thing you work: eased to its shot and back, a quarter of a second)
      const v = cam.view({ layout, open, solids, kind, body, room, yaw, pitch, eye, climb: up, shot: acts?.shot() ?? null, dt: step });
      lead.look(acts?.active() ? 'none' : v.figure);
      return { pos: v.pos, look: v.look, up: [0, 1, 0], cut: false };
    },
    info() {
      if (!phase) return null;
      const name = layout.rooms.get(room)?.name ?? '';
      // (a thing open: E's words are its own, and none while it waits on the crew)
      const working = acts?.active();
      const words = working ? acts.prompt() : null;
      const shown = working ? (words ? { id: working, say: words } : null) : use;
      return { phase, station: { name: ship.name, type: kind }, near: false, spot: null, roomName: name, room, use: shown, working: working ?? null, view: cam.mode(), note: note?.text ?? null, x: body?.x, y: body?.y, z: body?.z, yaw };
    },
    turn(dx, dy) {
      if (acts?.active()) return;
      if (dx || dy) interiorPT?.notifyInput('look');
      yaw -= dx * LOOK.yaw;
      pitch = Math.max(PITCH[0], Math.min(PITCH[1], pitch - dy * LOOK.pitch));
    },
    first: () => isFirst(cam.toggle()),
    mode: () => cam.mode(),
    board() {
      if (phase !== 'inside' || climb) return false;
      if (acts?.active()) return acts.press();
      if (!use) return false;
      if (use.id === 'seat') return self.leave();
      if (acts?.can(use.id)) return acts.open(use.id, body);
      const dir = use.id === 'up' || use.id === 'upFromBottom' ? 1 : use.id === 'down' || use.id === 'downFromTop' ? -1 : 0;
      if (dir) {
        const to = ship.ladder(room, dir);
        if (to) climb = { from: body.y + Math.min(lead.eye(), BODY.eyes + 0.4), to, t: 0 };
        return Boolean(to);
      }
      say(ship.words?.[use.id] ?? use.say);
      return true;
    },
    // Esc: out of the thing you work, the walk going on
    quit() {
      if (phase !== 'inside') return false;
      return Boolean(acts?.close());
    },
    leave() {
      if (phase !== 'inside') return false;
      acts?.close();
      interiorPT?.disable();
      phase = null;
      climb = null;
      use = null;
      show(false);
      return true;
    },
    abort() {
      return self.leave();
    },
    light(key, fill, ambient) {
      if (phase !== 'inside') return;
      // (under the picture: no fill, no ambient, and the map's key is the inside's own, the star through the glass)
      key.intensity = 0;
      fill.intensity = 0;
      ambient.intensity = 0;
      if (built?.root.environment) scene.environment = built.root.environment;
      if (body) focus.set(body.x, body.y + 1, body.z);
      picture?.follow(focus, { value: 0, now: clock * 1000 });
      mirror(built);
    },
    // the inside drawn through the decks' chain, as the Star Destroyer's rooms are: false until it has loaded (the
    // map's own post draws it meanwhile, scene.js); the room's air from the rooms' own airOf where they give one
    draw(camera, w, h, ratio) {
      if (phase !== 'inside' || !deck || !built) return false;
      if (interiorPT?.active) {
        interiorPT.setCamera(camera);
        if (interiorPT.tick()) return true;
      }
      const { picture } = deck;
      if (!deck.size || deck.size[0] !== w || deck.size[1] !== h || deck.size[2] !== ratio) {
        picture.setSize(w, h, ratio);
        deck.size = [w, h, ratio];
      }
      if (deck.camera !== camera) {
        picture.room(built.root, camera, { exposure: DECK_FILM, ...(built.air ?? airOf?.(built) ?? {}) });
        deck.camera = camera;
      }
      picture.tick(clock);
      picture.render();
      return true;
    },
    // the film's exposure for the inside, against the map's (scene.js multiplies it by its own card's): metered for
    // the lamps, as a camera indoors would be
    exposure: () => (phase === 'inside' ? EXPOSE : 1),
    debug: () => (body ? { x: body.x, y: body.y, z: body.z, yaw, pitch, room, use: use?.id ?? null, built: Boolean(built), solids: built?.solids ?? null, view: cam.mode(), ...cam.state(), working: acts?.active() ?? null, lead: lead.who() } : { built: Boolean(built) }),
    put({ x, z, yaw: to = yaw, room: r = null, pitch: p = pitch } = {}) {
      if (!body) return;
      climb = null; // (put somewhere: off the ladder)
      if (r) {
        const rr = layout.rooms.get(r);
        body = createBody({ x, y: rr.y, z, yaw: to, room: r });
        room = r;
      } else Object.assign(body, { x, z });
      yaw = to;
      pitch = p;
      interiorPT?.notifyInput('put');
    },
    async enablePathTracer(opts = {}) {
      if (!built?.root) return { available: false, reason: 'No active ship interior' };
      interiorPT ??= createInteriorPathTracer(renderer, built.root, deck?.camera ?? null, opts);
      return interiorPT.enable({ ...opts, scene: built.root, ...(deck?.camera ? { camera: deck.camera } : {}) });
    },
    disablePathTracer() {
      interiorPT?.dispose();
      interiorPT = null;
    },
    pathTracerStatus() {
      return interiorPT?.status() ?? null;
    },
    dispose() {
      interiorPT?.dispose();
      interiorPT = null;
      Object.assign(held.get(kind), { building, built, picture, acts });
      lead.dispose();
      for (const h of held.values()) {
        h.acts?.dispose();
        h.picture?.dispose();
        if (h.built) {
          scene.remove(h.built.root);
          h.built.dispose();
        }
      }
      deck?.picture.dispose();
    },
  };
  return self;
}

// the film's gain aboard over the map's card (tuned by eye on High in software GL: the hold's lamp reads as a lit
// room at it, the canopy's star does not blow out the cockpit)
export const EXPOSE = 2.0;

// the decks' film over the inside (times the one picture's exposure, as each of the Destroyer's rooms says its own,
// runtime/imperial/picture.js): the walk's own EXPOSE, which lit the Falcon's lamps under the map's card, carried over
export const DECK_FILM = EXPOSE;
