// The tour's add-ons: things a room carries beyond its own build (the Emperor's holocomm on the
// bridge now; Wave 2's next milestones after it), mounted, stepped and freed through one seam so
// ./tour.js stays small. An add-on is mounted when its room is the one drawn and freed when the
// walker leaves it; while one holds the walker (a call), it takes the keys of its mode
// (./tourKeys.js) and the walk, the doors and the Force wait.
//
//   createTourAddons({ level, reduced, personOf, battle, who, kinds? }) → addons
//     level: the tour's detail level; reduced: the visitor asks for less motion;
//     personOf(who) → Promise<person | null>: the tour's own figure of one of the two people
//     (./deckPerson.js's, made once and shared with the tour); battle() → the call's battle
//     context (./palpatineLines.js's readBattle); who() → the one walked ('vader' | 'piett');
//     kinds: the add-ons to make (ADDONS)
//   addons: {
//     show(room)            the room drawn from now on (each add-on mounts in its own room, frees elsewhere)
//     mode() → mode | null  the ./tourKeys.js mode an add-on holds the walker in ('palpatine'), or null
//     locked() → boolean    the walker is held: no walk, no doors, no other prompt
//     nearby(room) → prompt | null   an add-on's prompt where the walker stands ('palpatine')
//     enter(prompt) → boolean        the prompt taken, if it was an add-on's
//     key(code, { shift, repeat }) → boolean   a key taken by the mode held (dispatched by ./tourKeys.js)
//     act(action, arg) → boolean     the same from a button ('choose', 'view', 'end')
//     update(dt, room) → boolean     time on; true when what the HUD shows has changed
//     hud() → { call } | null        what the HUD shows of the add-ons
//     live() → boolean               an add-on draws every frame
//     dispose()
//   }
//   ADDONS: the add-ons made, in order: [palpatineAddon]
//   palpatineAddon(ctx) → the Emperor's holocomm on the bridge (./palpatineHolo.js, ./palpatineRules.js);
//     ctx.makeHolo: what draws it (createPalpatineHolo; a test's stand-in)
import * as T from 'three';
import { createPalpatineHolo } from './palpatineHolo';
import {
  beginTransmission, cameraPoseFor, chooseBranch, choicesOf, createTransmission, endTransmission, palpatineNear,
  speakingOf, stepTransmission, toggleView,
} from './palpatineRules';
import { dispatch } from './tourKeys';

const aim = new T.Vector3();
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function palpatineAddon({ level, reduced = false, personOf = () => Promise.resolve(null), battle = () => ({}), who = () => 'vader', makeHolo = createPalpatineHolo }) {
  let room = null, holo = null, saved = null, calls = 0, said = '';
  let state = createTransmission({ still: reduced });
  const on = () => state.phase !== 'idle';
  // the call's camera, eased to the rules' pose (at once for a visitor who asks for less motion)
  function frame(camera, dt) {
    const pose = cameraPoseFor(state, state.who);
    const k = reduced ? 1 : 1 - Math.exp(-dt * 6);
    camera.position.lerp(aim.fromArray(pose.position), k);
    const [dx, dy, dz] = pose.target.map((v, i) => v - camera.position.getComponent(i));
    camera.rotation.order = 'YXZ';
    camera.rotation.y = turn(camera.rotation.y, Math.atan2(-dx, -dz), k);
    camera.rotation.x = turn(camera.rotation.x, Math.atan2(dy, Math.hypot(dx, dz)), k);
    camera.rotation.z = 0;
    camera.fov += (pose.fov - camera.fov) * k;
    camera.updateProjectionMatrix();
  }
  function restore() {
    if (!saved || !room) return;
    const { camera } = room;
    camera.position.copy(saved.position);
    camera.rotation.copy(saved.rotation);
    camera.fov = saved.fov;
    camera.updateProjectionMatrix();
    saved = null;
  }
  function hide() {
    if (on()) state = endTransmission(state);
    restore();
    holo?.dispose();
    holo = null;
    room = null;
    state = createTransmission({ still: reduced });
  }
  const begin = () => {
    const { camera } = room;
    saved = { position: camera.position.clone(), rotation: camera.rotation.clone(), fov: camera.fov };
    state = beginTransmission(state, { ...battle(), who: who(), priorCalls: calls, still: reduced });
    calls++;
  };
  const act = (action, arg) => {
    if (!on()) return false;
    if (action === 'choose') state = chooseBranch(state, arg);
    else if (action === 'view') state = toggleView(state);
    // (Escape says goodbye; pressed again while it is said, the call closes at once)
    else if (action === 'end') state = state.leaving ? endTransmission(state) : chooseBranch(state, 'end');
    else return false;
    return true;
  };
  return {
    id: 'palpatine',
    show(next) {
      if (next === room) return;
      hide();
      if (next?.id !== 'bridge' || !next.arch) return;
      room = next;
      holo = makeHolo({
        scene: room.scene, mount: room.arch.mount, glow: room.arch.glow, level,
        setRoomLight: (share) => room?.dim?.(share), vader: () => personOf('vader'),
      });
    },
    mode: () => (on() ? 'palpatine' : null),
    nearby(here) {
      if (!holo || on() || here !== room) return null;
      const c = here.camera;
      return palpatineNear(here.id, c.position.x, c.position.z, c.rotation.y, holo.callable());
    },
    enter(prompt) {
      if (prompt !== 'palpatine' || !holo?.callable() || on()) return false;
      begin();
      return true;
    },
    key(code, { shift = false, repeat = false } = {}) {
      if (!on()) return false;
      const got = dispatch('palpatine', code, { shift, who: state.who });
      // (a held call takes every key: nothing of the walk, the Force or the doors reaches past it)
      if (got && !repeat) act(got.action, got.arg);
      return true;
    },
    act,
    update(dt, here) {
      if (!holo || here !== room) return false;
      const was = on();
      if (was) {
        state = stepTransmission(state, dt);
        frame(room.camera, dt);
      }
      holo.update(dt, { state, camera: room.camera });
      if (was && !on()) restore();
      const line = speakingOf(state);
      const now = `${state.phase}:${state.view}:${line?.index ?? ''}:${state.turn}:${choicesOf(state).length}`;
      if (now === said) return false;
      said = now;
      return true;
    },
    hud() {
      if (!on()) return null;
      const line = speakingOf(state);
      return {
        who: state.who, phase: state.phase, view: state.view,
        line: line ? { by: line.by, text: line.text } : null,
        choices: choicesOf(state).map(({ id, key, alt, label }) => ({ id, key, alt, label })),
      };
    },
    live: () => on(),
    dispose: hide,
  };
}

export const ADDONS = Object.freeze([palpatineAddon]);

export function createTourAddons({ kinds = ADDONS, ...ctx } = {}) {
  const list = kinds.map((make) => make({ level: 'high', reduced: false, ...ctx }));
  const holding = () => list.find((a) => a.mode());
  return {
    show(room) { for (const a of list) a.show(room); },
    mode: () => holding()?.mode() ?? null,
    locked: () => Boolean(holding()),
    nearby(room) {
      for (const a of list) {
        const p = a.nearby(room);
        if (p) return p;
      }
      return null;
    },
    enter: (prompt) => list.some((a) => a.enter(prompt)),
    key: (code, opts) => holding()?.key(code, opts) ?? false,
    act: (action, arg) => holding()?.act(action, arg) ?? false,
    update(dt, room) {
      let changed = false;
      for (const a of list) changed = a.update(dt, room) || changed;
      return changed;
    },
    hud() {
      const call = list.find((a) => a.id === 'palpatine')?.hud() ?? null;
      return call ? { call } : null;
    },
    live: () => list.some((a) => a.live()),
    dispose() { for (const a of list) a.dispose(); },
  };
}
