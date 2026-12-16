import * as T from 'three';
import { budget, device, holdsSharp, sharpness } from '../../lib/device';
import { handheld } from '../../lib/handheld';
import { createPace, RUNTIME_STEPS, RUNTIME_WAIT } from '../../lib/three/pace';
import { createRenderer, disposeTree, maxRatio } from '../../lib/three/renderer';
import { modelTexCap } from '../../lib/detail';
import { DECK_HATCH, destination, smallScans, tourRatio, TRAINING, walk } from './rules';
import { createPicture } from './picture';
import { createForce, facingOf } from './force';
import { IN_PLACE, spotOf, stationNear, TOUR_WORLD } from './capital/deck';
import { attackRows, readyAttack } from './capital/attackRules';
import { outWords } from './capital/damageRules';
import { helmInput, helmNote, steer } from './capital/helmRules';
import { whyWords } from './capital/words';
import { STATION_ROOMS } from './capital/rooms';
import { createWatch } from './capital/watch';
import { createFight } from './capital/fight';
import { createBridgeGlass } from './capital/bridgeGlass';
import { outsideFor } from './capital/space';
import { setShip } from './shipState';
import { setOutside, STANDING } from './outsideState';

// The Force's keys (lib/force/powers.js): one press a power; G again throws what the grip holds.
// At the helm, the ship's heavy attacks (lib/capital/attacks.js's), one key each.
export const ATTACK_KEYS = Object.freeze({ Digit1: 'broadside', Digit2: 'ionBarrage', Digit3: 'tractor', Digit4: 'squadrons', Digit5: 'orbitalStrike' });

export const POWER_KEYS = Object.freeze({ KeyQ: 'push', KeyF: 'pull', KeyG: 'grip', KeyR: 'throw', KeyX: 'slam', KeyC: 'sense' });

const rooms = {
  exterior: [() => import('./exterior')],
  bridge: [() => import('./bridge'), 'bridge-metal'],
  corridor: [() => import('./corridor'), 'corridor-wear'],
  hangar: [() => import('./hangar'), 'bridge-metal', 'corridor-wear'],
  cockpit: [() => import('./cockpit'), 'bridge-metal', 'cockpit-bay'],
  training: [() => import('./training'), 'corridor-wear'],
  gunnery: [() => import('./gunnery'), 'bridge-metal'],
  control: [() => import('./control'), 'bridge-metal', 'corridor-wear'],
  // the capital ship's stations taken: views that draw themselves (./capital/)
  ...STATION_ROOMS,
};

function release(room) {
  if (!room) return;
  room.dispose?.();
  room.scene.traverse((o) => {
    if (o.isReflector || o.isInstancedMesh) o.dispose();
  });
  room.scene.environment?.dispose();
  disposeTree(room.scene, { keepShared: true });
  // The projection shaders hold some maps in onBeforeCompile closures.
  room.maps.forEach((map) => map.dispose());
}

export function create(canvas, ctx) {
  const frame = createRenderer(canvas, { alpha: false, toneMapping: T.ACESFilmicToneMapping, onLost: ctx.onLost });
  const pace = createPace({ steps: RUNTIME_STEPS, wait: RUNTIME_WAIT, steady: holdsSharp });
  const level = device().detail;
  const ratio = () => tourRatio({ w: width, h: height, level, base: maxRatio(), sharp: sharpness(), phone: handheld() });
  const { invalidate, report, onLeave } = ctx;
  const { samples } = budget();
  const aniso = Math.min(budget().aniso, frame.renderer.capabilities.getMaxAnisotropy() || 1);
  // the walked rooms through the one chain (./picture.js); the hull outside
  // and the fighter's cockpit draw straight, under three's ACES as before
  const picture = createPicture(frame.renderer, { level: device().detail, samples: Math.min(samples ?? 0, frame.renderer.capabilities.maxSamples ?? 0) });
  // (dev hook, scripts/imperial-tour-check.mjs: the chain, its passes to
  // switch off one at a time, and the renderer for a frame's counts)
  if (import.meta.env.DEV) window.__imperialTour = { picture, renderer: frame.renderer };
  const small = smallScans({ saveData: device().saveData, maxTexture: frame.renderer.capabilities.maxTextureSize, cap: modelTexCap() });
  const signal = new AbortController();
  const keys = new Set();
  const stick = new T.Vector2(), look = new T.Vector3();
  const vertical = new T.Vector3(0, 1, 0);
  const clamp = T.MathUtils.clamp;
  // the one ship of this hull, and where the player stands on it (./capital/watch.js)
  const watch = ctx.watch ?? createWatch();
  // the fight round it (./capital/fight.js): the enemy's line is one of the galaxy's own battles,
  // lent by the page (ctx.loadFoes: the galaxy's shared face), laid out once it has come
  // (ctx.onFighterHit: the page's, told when an enemy bolt meets the flown fighter)
  const fight = createFight(watch, { onFighterHit: (hit) => ctx.onFighterHit?.(hit) });
  // the decks read the one ship and what lies outside her as she heads now (./shipState.js, ./outsideState.js)
  const unstep = watch.onStep(({ ship, pose }) => {
    setShip(ship);
    setOutside(outsideFor(pose, STANDING));
  });
  let glass = null;
  fight.standing = TOUR_WORLD;
  let loadFoe = null;
  ctx.loadFoes?.().then((galaxy) => {
    if (!active) return;
    loadFoe = galaxy.loadFoe;
    // (which battle and which of its sides: the address may name them, &system=, &war= and &against=)
    fight.arm(galaxy.foeSide(ctx.system, { war: ctx.war, side: ctx.against }));
  }, () => {});
  let viaDeck = false, pending = null, said, helm = false, aimed = '', rows = '', attacks = null;
  let current, busy = false, drag, active = true, door, entering, held, error;
  let width = 1, height = 1;

  function stop() {
    keys.clear();
    stick.set(0, 0);
    drag = null;
  }
  // the room's loose things as bodies, and the powers over them (./force.js)
  let force = null;
  function arm(room) {
    force?.dispose();
    force = null;
    if (!room.air) return;
    createForce({ scene: room.scene, room, renderer: frame.renderer, picture }).then(
      (f) => {
        if (active && current === room) force = f;
        else f.dispose();
      },
      (err) => import.meta.env.DEV && console.error('The Force is unavailable', err),
    );
  }
  const caster = () => ({ at: current.camera.position.toArray(), facing: facingOf(current.camera) });
  function power(name) {
    if (!force || !current || busy) return { ok: false, why: 'unready' };
    const out = force.cast(name, caster(), performance.now() / 1000);
    ctx.onPower?.(name, out);
    invalidate();
    return out;
  }
  function sizePicture() {
    picture.setSize(width, height, frame.renderer.getPixelRatio());
  }
  function dress(room) {
    const r = frame.renderer;
    if (room.air) picture.room(room.scene, room.camera, room.air);
    else {
      r.toneMapping = T.ACESFilmicToneMapping;
      r.toneMappingExposure = 1;
    }
  }
  function fit() {
    const { camera, fov } = current;
    camera.aspect = width / height;
    if (current.id === 'exterior') {
      const lens = Math.tan(T.MathUtils.degToRad(current.spots[current.spot].fov / 2));
      const scale = T.MathUtils.clamp(camera.aspect / (current.spot ? 1.46 : 1.72), 0.22, 1);
      camera.fov = Math.min(89, 2 * T.MathUtils.radToDeg(Math.atan(lens / scale)));
    } else camera.fov = Math.min(96, fov * Math.max(1, 1.15 / camera.aspect));
    camera.updateProjectionMatrix();
  }
  function inform() {
    if (!active) return;
    report({
      busy, door, error, entering,
      room: current?.id, spot: current?.spot,
      destinations: current?.destinations,
      note: current?.note?.() || said || null,
      helm,
      attacks: helm ? attacks : null,
      spots: current?.spots.map((s) => s.name) ?? [],
    });
  }
  function nearby() {
    const { id, camera, berths } = current;
    const { x, z } = camera.position;
    // (a room's own doors first; a station standing in it is still offered: the gunnery room's)
    if (current.nearby) return current.nearby() ?? stationNear(id, x, z, camera.rotation.y);
    if (helm) return 'helm-off';
    const next = destination(id, x, z, camera.rotation.y, berths) ?? stationNear(id, x, z, camera.rotation.y);
    return id === 'hangar' && viaDeck && next === 'corridor' ? 'deck' : next;
  }
  function place(index = 0, from) {
    const { id, camera, spots } = current;
    current.spot = index;
    const view = spots[index];
    camera.rotation.order = 'YXZ';
    camera.position.fromArray(view.position);
    camera.lookAt(...view.target);
    current.select?.(view);
    if (id === 'corridor' && from) {
      camera.position.z = from === 'bridge' ? -14.8 : 14.8;
      camera.rotation.y = from === 'bridge' ? Math.PI : 0;
    }
    if (id === 'corridor' && from === 'training') {
      camera.position.set(-1.1, 1.62, TRAINING.panel);
      camera.rotation.set(0, -Math.PI / 2, 0);
    }
    if (id === 'corridor' && from === 'deck') {
      camera.position.set(1.1, 1.62, DECK_HATCH);
      camera.rotation.set(0, Math.PI / 2, 0);
    }
    if (from === 'cockpit' && id === 'hangar' && held) {
      camera.position.copy(held);
      camera.lookAt(0, 2, held.z - 4);
    }
    // a station spawned at, or its view left: the camera at the station's own spot
    const spot = pending?.room === id ? pending : from && spotOf(from)?.room === id ? spotOf(from) : null;
    if (spot) {
      camera.position.x = spot.x;
      camera.position.z = spot.z;
      camera.rotation.set(0, spot.yaw, 0);
    }
    if (!current.draw) watch.stand(pending?.room === id ? pending.station : null);
    helm = false;
    said = null;
    pending = null;
    held = null;
    fit();
    door = nearby();
    inform();
    invalidate();
  }
  async function change(id, viaDoor = false) {
    if (busy || !active) return;
    stop();
    // In flight the actual command deck is held at the lift below this view.
    if (id === 'deck' && ctx.aboard) return onLeave();
    if (current?.id === id) return place();
    busy = true;
    error = null;
    entering = id;
    door = null;
    inform();
    const [load, ...names] = id === 'deck' ? [ctx.loadDeck] : rooms[id];
    const loader = new T.TextureLoader();
    const maps = new Map();
    let cancelled = false;
    try {
      const [module] = await Promise.all([load(), ...names.map(async (name) => {
        const prefix = import.meta.env.BASE_URL + 'models/imperial/interior/';
        const tex = await loader.loadAsync(prefix + name + (small ? '-sm.webp' : '.webp'));
        if (!active || cancelled) tex.dispose();
        else maps.set(name, tex);
      })]);
      if (!active) return;
      const next = await module[id]((name) => maps.get(name), { renderer: frame.renderer, invalidate, reduced: ctx.reduced, watch, fight, loadFoe: (kind) => loadFoe?.(kind) ?? Promise.resolve(null), go: (to) => change(to, true) });
      if (!active) return release({ ...next, maps });
      maps.forEach((map) => { map.anisotropy = aniso; });
      const from = viaDoor && current?.id;
      const berth = from === 'hangar' && id === 'cockpit' ? current.camera.position.clone() : null;
      const initial = !current && id === ctx.entry.room && ctx.entry.spot;
      if (id === 'hangar' && from !== 'cockpit') viaDeck = from === 'deck' || (!current && ctx.aboard);
      const spot = from === 'hangar' && id === 'deck' ? 'Hangar lift' : initial;
      const index = spot ? next.spots.findIndex((view) => view.name === spot) : 0;
      release(current);
      current = { ...next, id, maps, fov: next.camera.fov };
      const shadows = frame.renderer.shadowMap;
      shadows.enabled = ['deck', 'hangar', 'bridge', 'training', 'gunnery', 'control'].includes(id);
      shadows.type = T.PCFShadowMap;
      busy = false;
      pace.reset();
      frame.setRatio(ratio());
      dress(current);
      sizePicture();
      arm(current);
      // from the bridge, the fight is beyond its own glass (./capital/bridgeGlass.js)
      glass?.dispose();
      glass = id === 'bridge' ? createBridgeGlass({ room: current, fight, watch, loadFoe: (kind) => loadFoe?.(kind) ?? Promise.resolve(null), tier: device().detail }) : null;
      place(Math.max(0, index), from);
      held = berth;
    } catch (err) {
      cancelled = true;
      maps.forEach((map) => map.dispose());
      busy = false;
      if (active) {
        if (import.meta.env.DEV) console.error('Interior unavailable', err);
        error = true;
        inform();
      }
    }
  }
  function enter() {
    // (a view may take the prompt itself: the fighter's landing is an order, not a door)
    // the helm is taken where it stands: the player stays on the bridge, their keys the wheel
    if (door === 'helm' || door === 'helm-off') {
      helm = door === 'helm';
      watch.stand(helm ? IN_PLACE.helm : null);
      stop();
      said = null;
      door = nearby();
      inform();
      return invalidate();
    }
    if (door && current.enter?.() !== false) change(door, true);
  }
  function target() {
    const r = fight.nextTarget();
    aimed = r.ok ? `Target · ${r.foe.name ?? r.foe.kind} · ${(Math.hypot(...r.foe.at.map((v, i) => v - watch.pose.at[i])) / 1000).toFixed(1)} km` : whyWords(r.why);
    invalidate();
    return r;
  }
  function part() {
    const r = fight.nextPart();
    aimed = !r.ok ? whyWords(r.why) : r.part == null ? `Target · ${r.foe.name ?? r.foe.kind} · the whole ship` : `Target · ${r.foe.name ?? r.foe.kind} · gun ${r.part + 1} of ${r.of}`;
    invalidate();
    return r;
  }
  function attack(id) {
    const r = readyAttack(watch, fight, id);
    aimed = r.ok ? `${attackRows(watch.ship(), watch.now).find((a) => a.id === id).label} away` : whyWords(r.why);
    rows = '';
    invalidate();
    return r;
  }
  function ground() {
    fight.ground = fight.ground ? null : 'under the keel';
    aimed = fight.ground ? 'Ground target marked under the keel' : 'Ground target cleared';
    invalidate();
  }
  // a boarding player put at a station (lib/capital/stations.js's spawnAt, by the watch)
  function spawn(station) {
    const at = watch.spawn(station);
    if (!at || busy) return;
    pending = at;
    change(at.room);
  }
  function rotate(dx, dy) {
    const rotation = current.camera.rotation;
    rotation.y -= dx;
    rotation.x = clamp(rotation.x - dy, -1.49, 1.49);
    invalidate();
  }
  const listen = (el, event, fn) => el.addEventListener(event, fn, { signal: signal.signal });
  listen(canvas, 'pointerdown', (e) => {
    if (!current || busy || current.id === 'exterior' || drag || e.button !== 0) return;
    // (a pointer already gone, or a synthetic one, has no capture to take: the drag still works without it)
    try { canvas.setPointerCapture(e.pointerId); } catch { /* no active pointer */ }
    canvas.focus({ preventScroll: true });
    drag = e;
  });
  listen(canvas, 'pointermove', (e) => {
    if (drag?.pointerId !== e.pointerId) return;
    rotate((e.clientX - drag.clientX) * 0.004, (e.clientY - drag.clientY) * 0.004);
    drag = e;
  });
  listen(canvas, 'lostpointercapture', (e) => { if (e.pointerId === drag?.pointerId) drag = null; });
  listen(canvas, 'wheel', (e) => {
    if (!current || current.id === 'exterior' || e.ctrlKey || document.activeElement !== canvas) return;
    e.preventDefault();
    const { camera } = current;
    camera.fov = clamp(camera.fov + Math.sign(e.deltaY) * 3, 24, 96);
    camera.updateProjectionMatrix();
    invalidate();
  });
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Star Destroyer tour');
  listen(window, 'blur', stop);
  listen(window, 'keyup', (e) => keys.delete(e.code));
  listen(window, 'keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (e.target.closest?.('dialog,[role="dialog"]') && !ctx.aboard) return;
    if (document.querySelector('dialog[open]:not(.imperial-lift),[aria-modal="true"]:not(.imperial-lift)') || ctx.el.getBoundingClientRect().bottom < height / 2) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      return onLeave();
    }
    if (!current || busy) return;
    if (e.code === 'KeyE' && !e.repeat) return enter();
    // at the helm, T lays the ship's batteries on the next ship of the enemy's line
    if (helm && e.code === 'KeyT' && !e.repeat) return target();
    // P lays them on the target's own guns, one after another, to take it apart
    if (helm && e.code === 'KeyP' && !e.repeat) return part();
    // and 1 to 5 ready the ship's heavy attacks; G marks the ground under the keel for the last
    if (helm && /^Digit[1-5]$/.test(e.code) && !e.repeat) return attack(ATTACK_KEYS[e.code]);
    if (helm && e.code === 'KeyG' && !e.repeat) return ground();
    if (POWER_KEYS[e.code] && !e.repeat) {
      e.preventDefault();
      return power(POWER_KEYS[e.code]);
    }
    if (!/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)) return;
    keys.add(e.code);
    e.preventDefault();
    invalidate();
  });
  if (ctx.station && watch.spawn(ctx.station)) spawn(ctx.station);
  else change(ctx.entry.room);
  if (import.meta.env.DEV && window.__imperialTour) {
    // (the powers, their state and the eye, for scripts/imperial-force-check.mjs)
    Object.assign(window.__imperialTour, {
      power,
      force: () => force,
      camera: () => current?.camera ?? null,
      // (the ship and where the player stands, for scripts/capital-check.mjs)
      watch,
      key: (code, on) => { if (on) keys.add(code); else keys.delete(code); invalidate(); },
      enter,
      room: () => current,
      helm: () => helm,
      fight,
      target,
      part,
      attack,
      ground,
      change,
    });
  }

  return {
    change, enter, place, power, spawn, watch, target, part, attack, ground,
    next: () => current?.next?.(),
    // a touch button held as a key is (a station's throttle, a fighter's boost)
    press(code, on) { if (on) keys.add(code); else keys.delete(code); invalidate(); },
    forceState: () => force?.state(performance.now() / 1000) ?? null,
    drawMap: (ctx, size, target) => current?.drawMap?.(ctx, size, target) ?? null,
    move(x, z) { stick.set(x, z); invalidate(); },
    resize(w, h) {
      width = Math.max(w, 1);
      height = Math.max(h, 1);
      // Reduce the ratio before enlarging the box. The other way round
      // can allocate the new size at the previous, much larger, ratio.
      const target = ratio() * pace.scale;
      if (target < frame.ratio) frame.setRatio(target);
      frame.setSize(width, height);
      if (target !== frame.ratio) frame.setRatio(target);
      sizePicture();
      if (current) fit();
    },
    setVisible(on) { if (!on) stop(); },
    render(ms, now) {
      if (!current || busy) return false;
      const { camera, scene, id } = current;
      const key = (name) => Number(keys.has(name));
      const scale = pace.frame(now);
      if (scale) {
        frame.setRatio(ratio() * scale);
        sizePicture();
      }
      // the ship lives whatever is drawn: stepped once, here
      watch.step(ms / 1000);
      fight.step(ms / 1000);
      if (current.draw) {
        const note = current.note?.() || null;
        if (current.nearby && (door !== (door = nearby()) || note !== said)) {
          said = note;
          inform();
        }
        return current.draw(key, ms / 1000, stick);
      }
      const dt = ms / 1000;
      if (helm) {
        // at the helm the keys and the stick steer the ship; the eye still looks about by the drag
        steer(watch, helmInput(key, stick), dt);
        const note = helmNote(watch.ship(), watch.pose, whyWords(watch.why)) + (aimed && !watch.why ? ` · ${aimed}` : '') + (outWords(watch.ship()) ? ` · ${outWords(watch.ship())}` : '');
        // (each attack and the seconds until it is ready: told again only when a second ticks over)
        const next = attackRows(watch.ship(), watch.now);
        const key2 = next.map((a) => a.wait).join();
        if (note !== said || key2 !== rows) {
          said = note;
          rows = key2;
          attacks = next;
          inform();
        }
      } else watch.walk(id, camera.position.x, camera.position.z);
      const dx = helm ? 0 : key('ArrowRight') - key('ArrowLeft');
      const dy = helm ? 0 : key('ArrowDown') - key('ArrowUp');
      if (dx || dy) rotate(dx * dt * 1.7, dy * dt * 1.7);
      const x = helm ? 0 : key('KeyD') - key('KeyA') + stick.x;
      const z = helm ? 0 : key('KeyS') - key('KeyW') + stick.y;
      const moving = id !== 'cockpit' && (x || z);
      const run = Boolean(key('ShiftLeft') || key('ShiftRight'));
      look.set(x, 0, z).clampLength(0, 1).applyAxisAngle(vertical, camera.rotation.y);
      const changing = current.advance?.(look, run, dt);
      if (moving && !current.advance) {
        const speed = (id === 'hangar' || id === 'training' ? 4 : 2.7) * (run ? 2.65 : 1);
        look.multiplyScalar(speed * dt);
        walk(current, camera.position, look.x, look.z);
      }
      const next = nearby();
      if (door !== next) {
        door = next;
        inform();
      }
      current.update?.(dt);
      glass?.update(dt, camera, height);
      if (force) {
        // (the Force's one clock, the same its casts are timed by)
        const t = performance.now() / 1000;
        force.step(Math.min(dt, 0.05), t, caster());
        ctx.onForce?.(force.state(t));
      }
      // (a room with a chain of its own draws itself: the training room's)
      if (current.post) current.post(frame.renderer, width, height);
      else if (current.air) {
        picture.tick(now / 1000);
        picture.render();
      } else frame.renderer.render(scene, camera);
      // (the dust drifts and glints: a room with air is drawn every frame)
      return Boolean(moving || dx || dy || changing || current.live || current.air || helm);
    },
    dispose() {
      active = false;
      signal.abort();
      force?.dispose();
      glass?.dispose();
      unstep();
      setShip(null);
      setOutside(null);
      release(current);
      picture.dispose();
      frame.dispose();
    },
  };
}
