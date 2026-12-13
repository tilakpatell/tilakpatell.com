// The hero’s entry and the party, run for ./scene.js: the entry’s clock
// (./hero.js), the cut from wherever you were to the party at Granby Ct
// (./heroset.js, fetched the first time it’s wanted, while the count goes
// down), the camera through the slow motion and round the party after it,
// clicks on the party (the gazebo’s swirl goes to the island), and the
// party on the island itself (./heroisland.js). And the party on foot:
// your own crew walking the lawn, the house and the court (./granbywalk.js,
// fetched the first time you set off), the gazebo's swirl underfoot taking
// you to the island as a click on it does. And the Tiffin House on the
// court at work (./tiffin/run.js, fetched the first time you walk near it):
// sat at a table or at a kitchen station it has the camera, the drag and
// the click; it tells the page 'earn' { id } as you earn its achievements;
// and on a day's work there you're dressed as one of the site's own people in
// the kitchen's whites (the walker's dress), yourself again when it's done.
//
// createHeroStage({ renderer, camera, env, detail, reduced, tell, onMode, target, warm })
// (`target()`: the buffer the party is drawn into, its shaders compiled for it; `warm(scene)`
// draws a scene once through the page's passes, out of sight, before it's first seen; as it
// loads it tells the page 'load' { of: 'party' | 'tiffin', step, value }, ./loadplan.js)
//   → { on, start({ skip }), hold(on) (the entry waits at its start: the clip
//   first), stop(), frame(dt, wall, pace) → { own, scene, bloom,
//   island }, shake(camera), drag(dx, dy), zoom(k), click(e, el), hover(e,
//   el), grab(e, el) → bool, carry(e, el, last) (a drag from the Tiffin
//   Room's worktop onto its pan), go(spot), fire(what), quad(w, h), hole(on) (the video wall a hole the
//   page's player shows through, or its own picture), island(scene), islandFrame(dt, t),
//   walk(on, at) → Promise<bool> (at: { x, z, yaw }, inside the gate if
//   none), walking, walker (its stick, jump, first and state), music({ id,
//   synth, time, playing }) (where the music is: the page says, from
//   YouTube's player or the synth beat), beat (./beatclock.js's clock now),
//   calm(on) (no flashing: reduced motion's, or the party menu's switch), aim(yaw)
//   (the party's orbit held there, for the frame measures),
//   tiffin (the Tiffin House at work, or null), dispose }
// `pace` is the frame's own seconds (to a second: ./pacing.js), which the
// walk and the camera's follows keep to.
// The party keeps one clock (./beatclock.js): the song playing's beats from
// ./beats.json, the synth loop's where there are none, or with nothing
// playing the synth loop on the party's own time; everything that moves on
// the beat is handed it each frame.
// While `own` is false (the count, the first half of the boom) the scene
// draws what it was drawing, shaken; after that the party has the screen.
// On low detail the party is let go AWAY ms after you leave it (a phone's
// memory: the textures and geometry it holds), unless you're back by then;
// on any other it's kept for the next visit.

import * as THREE from 'three';
import { FOOT_FOV } from '../universe/shared/foot';
import { ENTRY, PARTY_VIEW, advance, cueAt, titleAt } from './hero';
import { precompile } from '../../lib/three/renderer';
import { nextFrame, prepareScene, warmDraw } from '../../lib/three/gpuWork';
import { binLamp } from './tiffin/lamp';
import { clockAt, readMap, synthMap } from './beatclock';
import { share } from './pacing';
import BEATS from './beats.json';

export const AWAY = 30000;
export const WARM_PARTS = 8; // the venue's first draw, out of sight, in about this many parts a frame apart
export const MODELS_WAIT = 3000; // ms the party's build waits, at most, for its models and scans before it's prepared without the rest
const BLOOM = 0.32;
const WARP = 2.2;
const COOK = { shirt: 'white', legs: 'black' }; // the Tiffin Room's whites, worn on the job (./granbywalk.js dress)
const TIFFIN_AT = [31.5, 78]; // the Tiffin House's middle (./tiffin/plan.js)
const TIFFIN_NEAR = 45; // metres
const angleTo = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));
const ease = (u) => u * u * (3 - 2 * u);
const SYNTH = synthMap(128);
const maps = new Map();
const mapOf = (id) => {
  if (!maps.has(id)) maps.set(id, readMap(BEATS.tracks[id]));
  return maps.get(id);
};

export function createHeroStage({ renderer, camera, env, detail = 'high', reduced = false, tell = () => {}, onMode = () => {}, target = () => null, warm = null }) {
  let venue = null;
  let building = null;
  let isle = null;
  let isleLoading = false;
  let on = false;
  let clock = 0;
  let partyT = 0;
  let entering = false;
  let told = '';
  let warp = null;
  let gone = false;
  let waiting = false; // the entry waits at its start (the birthday clip first: ./HeroEntry.jsx hold)
  const cam = { yaw: 0, pitch: PARTY_VIEW.pitch, dist: PARTY_VIEW.dist, target: new THREE.Vector3(...PARTY_VIEW.target) };
  const goal = { yaw: 0, pitch: PARTY_VIEW.pitch, dist: PARTY_VIEW.dist, target: new THREE.Vector3(...PARTY_VIEW.target) };
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const drawn = new THREE.Vector2();
  const corner = new THREE.Vector3();
  const from = new THREE.Vector3();
  let idle = 0;
  let aimed = false; // (held where aim() put it: no idle turn until a drag)
  let walker = null;
  let walkerLoading = null;
  let tiffin = null; // the Tiffin House at work (./tiffin/run.js), fetched as you walk near it
  let tiffinLoading = null;
  let dressed = false; // (you're in the Tiffin Room's whites: on the job)
  const SWIRL = 1.4; // metres from the gazebo's middle: stepped into its swirl
  // the music, as the page last said, kept going between its words
  const song = { map: null, t: 0, playing: false };
  let beat = clockAt(SYNTH, 0);
  let calm = reduced;

  let away = null;
  const build = () => {
    if (building) return building;
    // (said to the page's loading overlay; the venue is the party's only once its shaders are in)
    // (in steps of a twenty-fifth: each word is a commit of the page's whole tree, and the
    // slices said one a picture and one a shader, a few dozen commits through the count)
    let said = '';
    const loading = (step, value = 0) => {
      const key = `${step}|${Math.floor(value * 25)}`;
      if (key === said) return;
      said = key;
      tell({ type: 'load', of: 'party', step, value });
    };
    loading('fetch');
    const made = import('./heroset')
      .then(async (m) => {
        loading('build');
        await nextFrame().then(() => new Promise((done) => setTimeout(done, 0))); // (the overlay says so before the build holds the page)
        return m.buildVenue({ detail, reduced, progress: (k) => loading('build', k) }); // (made in slices: ./heroset.js)
      })
      .then(async (v) => {
        // (gone, or let go while it was being made)
        const stale = () => gone || building !== made;
        if (stale()) {
          v.dispose();
          return null;
        }
        v.scene.environment = env;
        v.scene.environmentIntensity = 0.18; // (deep night: the party's own lights show it off, the house its washes)
        // (the Tiffin House's lamp over its bins, dark, in from the start: its lights never change after)
        if (v.tiffin) v.scene.add(binLamp({ shadows: detail !== 'low' }));
        // what's still on its way (his model, the elephants, the bulls, the crowd's bodies, the
        // scans) given a moment while the count goes down, so it's on the chip before the boom
        // rather than arriving in the slow motion, each a stall as it's first drawn
        loading('models');
        await Promise.race([v.models ?? v.ready, new Promise((done) => setTimeout(done, MODELS_WAIT))]);
        await nextFrame(); // (and swapped in for their stand-ins: theirs is a step after the load)
        if (stale()) {
          v.dispose();
          return null;
        }
        // then everything it draws sent to the chip in slices, its pictures and its shaders
        // (for the composer's buffer), and drawn once out of sight through the composer, its
        // effects and every hidden thing too: the boom's frame was the party's first draw, every
        // picture sent and every buffer made in it (docs/superpowers/evidence/dickansh/entry-2026-12-13.md)
        loading('shaders');
        // (the wall's hole, its material while the page's player is laid under it, made with the
        // rest: it was first drawn as the reveal showed the wall, a shader made in that frame)
        const spare = v.screen?.hole ? new THREE.Mesh(v.screen.mesh.geometry, v.screen.hole) : null;
        if (spare) {
          spare.visible = false;
          v.screen.mesh.add(spare);
        }
        await prepareScene({ renderer, roots: [v.scene], scene: v.scene, camera, target: target(), onProgress: (k) => loading('shaders', k * 0.8), alive: () => !stale() });
        // the first draw a part at a time, a frame between: the whole venue drawn at once was one
        // frame of 4.5 s in software GL and a 415 ms run of the script's own
        if (warm && !stale()) await warmParts(v, () => !stale(), (k) => loading('shaders', 0.8 + k * 0.2));
        spare?.removeFromParent();
        if (stale()) {
          v.dispose();
          return null;
        }
        venue = v;
        v.setCalm?.(calm);
        return v;
      });
    // (built, let go or failed: the overlay goes either way)
    const over = () => loading('done', 1);
    made.then(over, over);
    building = made;
    return made;
  };
  // The venue drawn once out of sight in WARM_PARTS parts of about as many things each, a frame
  // between: every other part's drawn things hidden (never a light, nor a group that holds one: a
  // light hidden and shown would make every material's shader again) and that part's own hidden
  // things shown, by gpuWork's warmDraw
  const warmParts = async (v, alive, onStep) => {
    const parts = v.scene.children.filter((o) => !o.isLight);
    const weight = (o) => {
      let n = 0;
      o.traverse((c) => (c.isMesh || c.isPoints || c.isLine || c.isSprite) && (n += 1));
      return n;
    };
    const total = parts.reduce((a, o) => a + weight(o), 0) || 1;
    const groups = [[]];
    let inGroup = 0;
    for (const o of parts) {
      const w = weight(o);
      if (inGroup > 0 && inGroup + w > total / WARM_PARTS) {
        groups.push([]);
        inGroup = 0;
      }
      groups.at(-1).push(o);
      inGroup += w;
    }
    const drawn = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;
    for (let i = 0; i < groups.length && alive(); i++) {
      const group = new Set(groups[i]);
      // (the rest's drawn things hidden, never a group: the lights in a group stay, and shown
      // again inside the draw itself, never across a frame: a model that comes in meanwhile sets
      // its own and its stand-in's)
      const draw = () => {
        const hidden = [];
        for (const o of parts) if (!group.has(o)) o.traverse((c) => drawn(c) && c.visible && hidden.push(c));
        for (const o of hidden) o.visible = false;
        try {
          warm(v.scene);
        } finally {
          for (const o of hidden) o.visible = true;
        }
      };
      await warmDraw(renderer, draw, groups[i]);
      onStep((i + 1) / groups.length);
    }
  };
  // at a station in the Tiffin House the close-up looks down at its worktop: the party's own
  // things outside (its buildings, crowd, elephants, hero, strings, sparks) are put away till
  // you're up again, not drawn for nothing behind the kitchen's walls. The lights stay (a light
  // gone and back would have every material built again), and the house and its staff
  let indoors = null; // what was put away: [Object3D]
  const keepIndoors = (o) => o.isLight || o.name.startsWith('tiffin') || o.isCamera || o.userData.friend === true; // (friends online at the next station: ./granbywalk.js)
  const toIndoors = (inside) => {
    if (inside === Boolean(indoors) || !venue) return;
    if (inside) {
      indoors = venue.scene.children.filter((o) => o.visible && !keepIndoors(o));
      for (const o of indoors) o.visible = false;
    } else {
      for (const o of indoors) o.visible = true;
      indoors = null;
    }
  };
  // the party let go, to be made afresh if it's wanted again
  const forget = () => {
    away = null;
    if (on) return;
    toIndoors(false);
    tiffin?.dispose();
    tiffin = null;
    tiffinLoading = null;
    walker?.dispose();
    walker = null;
    walkerLoading = null;
    venue?.dispose();
    venue = null;
    building = null;
  };

  // the Tiffin House's life fetched the first time you're on foot within TIFFIN_NEAR of it
  const tiffinNear = () => {
    if (tiffin || tiffinLoading || !walker?.on || !venue?.tiffin) return;
    const at = walker.state();
    if (Math.hypot(at.x - TIFFIN_AT[0], at.z - TIFFIN_AT[1]) > TIFFIN_NEAR) return;
    const v = venue;
    const loading = (step, value = 0) => tell({ type: 'load', of: 'tiffin', step, value });
    loading('fetch');
    tiffinLoading = import('./tiffin/run')
      .then(async (m) => {
        if (gone || venue !== v) return;
        loading('build');
        const had = new Set(v.scene.children);
        // (built a slice a frame, as the party's venue is: it was one task of about 430 ms in software GL)
        const made = await m.createTiffin({ house: v.tiffin, scene: v.scene, camera, detail, renderer, reduced, target, earn: (id) => tell({ type: 'earn', id }), pause: () => nextFrame().then(() => new Promise((done) => setTimeout(done, 0))) });
        if (gone || venue !== v) return void made.dispose();
        tiffin = made;
        // what it brought in (its people, their plates) compiled in the background against the
        // party's buffer while you're still outside: walking in compiled them on first sight, a
        // stall of 2.4 s at the door in software GL (docs/superpowers/evidence/dickansh/smooth-2026-12-13.md)
        const brought = [v.tiffin.group, ...v.scene.children.filter((o) => !had.has(o))];
        return Promise.all(brought.map((o) => precompile(renderer, o, camera, v.scene, target())));
      })
      .catch(() => {
        tiffinLoading = null;
      })
      .finally(() => loading('done', 1));
  };

  const setGoal = (s) => {
    if (!s) return;
    if (s.from) {
      // (a place to look from, rather than a thing to look at)
      const off = s.from.clone().sub(s.target);
      goal.dist = off.length();
      goal.pitch = Math.asin(off.y / goal.dist);
      goal.yaw = angleTo(cam.yaw, Math.atan2(off.x, off.z));
    } else Object.assign(goal, { yaw: angleTo(cam.yaw, s.yaw), pitch: s.pitch, dist: s.dist });
    goal.target.copy(s.target);
  };
  // (a place, or a walk, asked for while the venue was still being built: gone to once it's up)
  // (a spot's name, or { walk: at } for on foot, from `at` if it was given)
  let wanted = null;
  const toParty = () => {
    entering = false;
    clock = ENTRY;
    const s = venue?.spots.party;
    if (s) {
      Object.assign(cam, { yaw: s.yaw, pitch: s.pitch, dist: s.dist });
      cam.target.copy(s.target);
      setGoal(s);
      const want = wanted;
      wanted = null;
      if (want?.walk) queueMicrotask(() => stage.walk(true, want.at));
      else if (want) setGoal(venue.spots[want]);
    }
    onMode('party');
  };
  const say = (cue) => {
    const title = entering ? (titleAt(clock)?.id ?? null) : null;
    const key = `${cue.phase}|${cue.n}|${title}`;
    if (key === told) return;
    told = key;
    tell({ type: 'cue', phase: cue.phase, n: cue.n, title });
  };

  const stage = {
    get on() {
      return on;
    },
    get entering() {
      return entering;
    },
    start({ skip = false } = {}) {
      clearTimeout(away);
      away = null;
      on = true;
      warp = null;
      waiting = false;
      told = '';
      wanted = null;
      build();
      if (skip) {
        entering = false;
        clock = ENTRY;
        if (venue) toParty();
        else build().then((v) => v && on && toParty());
        onMode('party');
      } else {
        entering = true;
        clock = 0;
        partyT = 0;
        onMode('hero');
      }
    },
    // the entry held at its very start, or let go (the birthday clip played first, before it)
    hold(on) {
      waiting = Boolean(on) && entering;
    },
    // straight past the rest of the entry
    skip() {
      waiting = false;
      if (entering && venue) toParty();
    },
    stop() {
      on = false;
      entering = false;
      warp = null;
      if (walker?.on) {
        walker.stop();
        tell({ type: 'partywalk', on: false });
      }
      venue?.setPower(0);
      if (detail === 'low' && building) {
        clearTimeout(away);
        away = setTimeout(forget, AWAY);
      }
    },
    frame(dt, wall, pace = wall) {
      if (!on) return { own: false };
      if (entering && !waiting) clock = advance(clock, wall * (reduced ? 1.5 : 1), Boolean(venue));
      const cue = entering ? cueAt(clock) : cueAt(ENTRY + 1);
      say(cue);
      if (entering && cue.phase === 'party') toParty();
      if (!venue || !cue.party) return { own: false, cue, bloom: BLOOM + (cue.phase === 'boom' ? cue.u * 3 : 0) };
      partyT += dt * cue.speed;
      if (song.playing) song.t += wall;
      beat = clockAt(song.playing ? (song.map ?? SYNTH) : SYNTH, song.playing ? song.t : partyT);
      venue.update(dt * cue.speed, partyT, entering ? cue : { phase: 'party' }, beat);
      venue.setView(renderer.getDrawingBufferSize(drawn).y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
      tiffinNear();
      tiffin?.update(dt, partyT, walker);
      toIndoors(Boolean(tiffin?.inside));
      // (a day on in the Tiffin Room: you work it as one of the site's own people, in the kitchen's whites)
      const whites = Boolean(tiffin?.working);
      if (whites !== dressed && walker?.dress) {
        dressed = whites;
        walker.dress(whites ? COOK : null);
      }
      let bloom = BLOOM + 0.18;
      // (the glow kicks with the beat, hardest through a drop)
      if (!calm) bloom += (1 - (tiffin?.hush ?? 0)) * beat.hit * (beat.section === 'drop' ? 0.45 : beat.section === 'build' ? 0.12 + beat.u * 0.2 : 0.08); // (none at the Tiffin House: ./tiffin/run.js `hush`)
      if (warp) {
        // into the gazebo’s swirl, and out over the island
        warp.t += wall;
        const u = Math.min(1, warp.t / WARP);
        const e = ease(u);
        const into = venue.portalAt.clone().add(new THREE.Vector3(1.5, 0, 0));
        camera.position.lerpVectors(warp.from, into, e);
        camera.lookAt(warp.look.clone().lerp(venue.portalAt.clone().add(new THREE.Vector3(6, 0, 0)), e));
        camera.fov = 50 + (reduced ? 0 : e * 55);
        camera.updateProjectionMatrix();
        venue.setPower(e);
        bloom += e * e * 1.6;
        if (u >= 1) {
          stage.stop();
          return { own: false, island: true };
        }
      } else if (entering) {
        const s = venue.shot(cue);
        camera.position.copy(s.pos);
        if (!reduced) camera.position.y += Math.sin(clock * 1.3) * 0.03;
        camera.lookAt(s.look);
        camera.fov = s.fov;
        camera.updateProjectionMatrix();
        if (cue.phase === 'boom') bloom += (1 - cue.u) * 3;
      } else if (tiffin?.holds) {
        // sat at a table or at a station in the Tiffin House: it has the camera
        tiffin.view(camera, pace); // (its eases on the clock's own pace, as the walk's)
        walker?.update(pace, partyT); // (stood still: only the friends online move, ./granbywalk.js keep)
      } else if (walker?.on) {
        // on foot: the walker has the camera, through the person's own lens
        // (on the clock's own pace: a slow frame is walked whole, in partywalk's slices, not dropped)
        walker.update(pace, partyT);
        const k = share(4, pace);
        if (Math.abs(camera.fov - FOOT_FOV) > 0.01) {
          camera.fov += (FOOT_FOV - camera.fov) * k;
          camera.updateProjectionMatrix();
        }
        // (into the gazebo's swirl: to the island)
        const at = walker.state();
        if (Math.hypot(at.x - venue.portalAt.x, at.z - venue.portalAt.z) < SWIRL) stage.through();
      } else {
        // (the orbit's follow on the clock's own pace too: a slow frame eases as far as its time)
        idle += pace;
        if (idle > 5 && !reduced && !aimed) goal.yaw += pace * 0.05;
        goal.pitch = Math.max(0.04, Math.min(1.3, goal.pitch));
        goal.dist = Math.max(4, Math.min(95, goal.dist));
        const k = share(2.8, pace);
        cam.yaw += (goal.yaw - cam.yaw) * k;
        cam.pitch += (goal.pitch - cam.pitch) * k;
        cam.dist += (goal.dist - cam.dist) * k;
        cam.target.lerp(goal.target, k);
        const cp = Math.cos(cam.pitch);
        camera.position.set(cam.target.x + Math.sin(cam.yaw) * cp * cam.dist, Math.max(0.6, cam.target.y + Math.sin(cam.pitch) * cam.dist), cam.target.z + Math.cos(cam.yaw) * cp * cam.dist);
        camera.lookAt(cam.target);
        if (Math.abs(camera.fov - 50) > 0.01) {
          camera.fov += (50 - camera.fov) * k;
          camera.updateProjectionMatrix();
        }
      }
      venue.near?.(camera.position);
      return { own: true, scene: venue.scene, bloom, cue };
    },
    // the count’s drum shaking the camera, and the boom
    shake(cam0) {
      if (!on || reduced || !entering || waiting) return;
      const cue = cueAt(clock);
      const k = cue.phase === 'count' ? Math.pow(1 - cue.u, 6) * 0.06 * (6 - cue.n) : cue.phase === 'boom' ? 0.5 * (1 - cue.u) : 0;
      if (k) cam0.position.add(corner.set((Math.random() - 0.5) * k, (Math.random() - 0.5) * k, (Math.random() - 0.5) * k));
    },
    drag(dx, dy) {
      if (entering || warp) return;
      if (tiffin?.holds) return tiffin.look(dx, dy);
      if (walker?.on) return walker.look(dx, dy);
      goal.yaw -= dx * 0.0055;
      goal.pitch += dy * 0.004;
      idle = 0;
      aimed = false;
    },
    // the party's orbit held at this yaw (radians), its idle turn stopped till a drag: the same view before and after a change
    aim(yaw) {
      goal.yaw = cam.yaw = yaw;
      // (and the rest of the orbit where it's going: the same view, from wherever it was)
      Object.assign(cam, { pitch: goal.pitch, dist: goal.dist });
      cam.target.copy(goal.target);
      idle = 0;
      aimed = true;
    },
    zoom(k) {
      if (entering || warp || walker?.on) return;
      goal.dist *= k;
      idle = 0;
    },
    pick(e, el) {
      if (!venue || entering || warp) return null;
      const box = el.getBoundingClientRect();
      ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      // (at the Tiffin Room's station, what's on its worktop under the pointer: its picture shows over it)
      if (tiffin?.holds) return tiffin.hover(ray) ? 'bin' : null;
      return ray.intersectObject(venue.portal, false).length ? 'portal' : null;
    },
    // at the Tiffin Room's station, a drag that starts on what's on the worktop carries it (to the pan)
    grab(e, el) {
      if (!tiffin?.holds || !venue) return false;
      const box = el.getBoundingClientRect();
      ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      return tiffin.grab(ray);
    },
    carry(e, el, last = false) {
      if (!tiffin) return;
      const box = el.getBoundingClientRect();
      ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (last === 'cancel') tiffin.drop(null);
      else if (last) tiffin.drop(ray);
      else tiffin.carry(ray);
    },
    click(e, el) {
      if (tiffin?.holds && venue) {
        // (a bite of what's clicked on, at the table)
        const box = el.getBoundingClientRect();
        ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        tiffin.click(ray);
        return;
      }
      if (stage.pick(e, el) === 'portal') stage.through();
    },
    // through the gazebo to the island
    through() {
      if (!venue || entering || warp) return;
      if (walker?.on) {
        // (from where you stand, the swirl in front of you)
        walker.stop();
        tell({ type: 'partywalk', on: false });
        cam.target.copy(venue.portalAt);
      }
      warp = { t: 0, from: camera.position.clone(), look: from.copy(cam.target).clone() };
      tell({ type: 'mode', mode: 'warp' });
    },
    go(name) {
      if (on && !venue && !entering && !warp) wanted = name;
      if (!venue || entering || warp) return;
      stage.walk(false);
      setGoal(venue.spots[name]);
      idle = 0;
    },
    fire(what) {
      venue?.fire(what, partyT);
      isle?.fire?.(what);
    },
    // the video wall a hole while the page's player is laid under it, its own picture else
    hole(on) {
      if (!venue) return;
      const { mesh, shown, hole } = venue.screen;
      mesh.material = on ? hole : shown;
    },
    // the video wall’s four corners on the page, or null when it’s out of sight
    quad(cw, ch) {
      if (!on || !venue || warp || (entering && cueAt(clock).phase !== 'reveal')) return null;
      const { mesh, w, h } = venue.screen;
      const out = [];
      mesh.updateWorldMatrix(true, false);
      camera.updateMatrixWorld();
      for (const [sx, sy] of [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ]) {
        corner.set((sx * w) / 2, (sy * h) / 2, 0).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        if (corner.z > -0.2) return null;
        corner.applyMatrix4(camera.projectionMatrix);
        out.push((corner.x * 0.5 + 0.5) * cw, (0.5 - corner.y * 0.5) * ch);
      }
      const facing = (out[2] - out[0]) * (out[7] - out[1]) - (out[6] - out[0]) * (out[3] - out[1]);
      return facing > 0 ? out : null;
    },
    // the island’s own party, put up the first time you’re there
    island(scene) {
      if (isle || isleLoading) return;
      isleLoading = true;
      import('./heroisland')
        .then((m) => {
          if (gone) return;
          isle = m.buildIslandParty({ detail });
          scene.add(isle.group);
        })
        .catch(() => {});
    },
    islandFrame(dt, t) {
      if (!isle) return;
      if (song.playing) song.t += dt;
      beat = clockAt(song.playing ? (song.map ?? SYNTH) : SYNTH, song.playing ? song.t : t);
      isle.update(dt, t, beat);
      isle.setView(renderer.getDrawingBufferSize(drawn).y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
    },
    // on foot round the party (from inside the gate, or `at`), or back to looking on
    walk(want = true, at = undefined) {
      if (!want) {
        // (sat or at a station: up first, then off your feet)
        if (tiffin?.holds) tiffin.back();
        if (walker?.on) {
          walker.stop();
          const at = walker.state();
          if (at.inside && venue.spots.house) {
            // (indoors there's no standing back without a wall in the way: out at once to look at the house)
            setGoal(venue.spots.house);
            Object.assign(cam, { yaw: goal.yaw, pitch: goal.pitch, dist: goal.dist });
            cam.target.copy(goal.target);
            idle = 0;
            tell({ type: 'partywalk', on: false });
            return Promise.resolve(false);
          }
          // (the look-on camera picks up from where the walker's was, and stands back)
          cam.target.set(at.x, at.y + 1.6, at.z);
          const off = from.copy(camera.position).sub(cam.target);
          Object.assign(cam, { dist: Math.max(1, off.length()), yaw: Math.atan2(off.x, off.z) });
          cam.pitch = Math.asin(Math.max(-1, Math.min(1, off.y / cam.dist)));
          Object.assign(goal, { yaw: cam.yaw, pitch: 0.32, dist: 16 });
          goal.target.copy(cam.target);
          idle = 0;
          tell({ type: 'partywalk', on: false });
        }
        return Promise.resolve(false);
      }
      if (on && !venue && !entering && !warp) wanted = { walk: true, at };
      if (!venue || entering || warp) return Promise.resolve(false);
      walkerLoading ??= Promise.all([import('./granbywalk'), import('./partywalk')]).then(([g, p]) => {
        if (gone || !venue) return null;
        walker = g.createGranbyWalk({ scene: venue.scene, camera, walk: p.partyWalk(detail, venue.standing ?? []), reduced });
        dressed = false; // (a new walker is in its own clothes)
        return walker;
      });
      return walkerLoading.then(
        (w) => {
          if (!w || !on || entering || warp) return false;
          if (w.on && at) w.stop();
          w.start(at);
          tell({ type: 'partywalk', on: true });
          return true;
        },
        () => false,
      );
    },
    get walking() {
      return Boolean(walker?.on);
    },
    // where the music is: a song's id (its beats from ./beats.json) or the
    // synth loop, its time in it, and whether it's playing
    music({ id = null, synth = false, time = null, playing = false } = {}) {
      song.map = synth ? SYNTH : id ? mapOf(id) : null;
      song.playing = playing && (synth || Boolean(id));
      if (time == null) return;
      // (a big gap is a seek or a new song: jump; a small one is the player's word arriving late: lean)
      if (Math.abs(time - song.t) > 0.3) song.t = time;
      else song.t += (time - song.t) * 0.25;
    },
    get beat() {
      return beat;
    },
    // no flashing (the party's switch): no strobe, no beat in the bloom, the flashes dimmed
    calm(on) {
      calm = Boolean(on) || reduced;
      venue?.setCalm(calm);
    },
    get walker() {
      return walker;
    },
    // the Tiffin House at work, once it's been walked near (./tiffin/run.js), or null
    get tiffin() {
      return tiffin;
    },
    dispose() {
      gone = true;
      clearTimeout(away);
      tiffin?.dispose();
      tiffin = null;
      walker?.dispose();
      walker = null;
      venue?.dispose();
      isle?.group.removeFromParent();
      isle?.dispose();
      venue = null;
      isle = null;
    },
  };
  return stage;
}
