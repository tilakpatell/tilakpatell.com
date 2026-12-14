// The entry cutscene’s thread: act 2, drawn in a Web Worker on the OffscreenCanvas the page hands
// it, so a busy main thread never stalls it (docs/architecture/cutscenes.md; the design’s §1 and
// §2). It wires the runtime’s pieces (runtime/cutscene/: the messages, the film, the stage and the
// loop) to the world’s script (../worlds) and the visitor’s ship, dressed by the map’s own code
// through universe/shared/dress.js, which reaches no page. It reads nothing from the page’s storage
// or device: what the page knows comes in `start`.
//
// The page makes it with new Worker(new URL('./thread/worker.js', import.meta.url), { type: 'module' })
// and speaks runtime/cutscene/protocol.js’s messages to it. On `start` it says `up` at once, then
// fetches the ship’s maps (shipMaps, from the first) and the path’s clips’ indexes and skies, makes
// the stage, dresses the ship (createPlumes, dressShip, with the map’s takeShip), primes the first clip and both branches, and runs the loop once the first clip’s
// frames are in and the ship’s own model is on. A hull never changes on screen: if the model is not
// on SHIP_WAIT after `start`, the scene plays through with its stand-in, and a model that comes after
// is let go unmounted. Each frame:
//   - the scene’s ms move on by the frame’s own interval, at most STEP_MOST, from the first frame
//     drawn: a stall pauses the scene rather than skip it, and a hidden page stops it;
//   - lib/cutscene/clock.js’s sceneAt says the clip and the time, the film gives the newest frame
//     decoded by then, and the ship is posed by that frame’s own time (shot.js), so the two never
//     drift apart; nothing is drawn till a new frame comes;
//   - a change of beat is posted, and primes what may follow it and drops what no longer may;
//     `dissolve` and `done` are posted as the clock says. No beat is posted till the first frame is
//     drawn, the first posted with it: the page’s overlay lifts its white on the first.
// `choose`, `ready`, `failed` and `skip` are stamped with the scene’s ms as they arrive. Once the
// world is ready the outro is decoded ahead to where a skip lands in it. A film that fails or stalls
// at any time (runtime/cutscene/film.js’s onError) ends the scene with `error`, its `why` the film’s.

import { Box3, Vector3 } from 'three';
import { SCENE, pathOf, sceneAt } from '../../../lib/cutscene/clock';
import { burnAt, cameraAt, shipAt, shipFade, shipInCamera } from '../../../lib/cutscene/shot';
import { disposeTree } from '../../../lib/three/renderer';
import { createFilm } from '../../../runtime/cutscene/film';
import { runLoop } from '../../../runtime/cutscene/loop';
import { isMessage, message } from '../../../runtime/cutscene/protocol';
import { createStage } from '../../../runtime/cutscene/stage';
import { createPlumes, dressShip, shipMaps, takeShip } from '../../universe/shared/dress';
import { scriptFor } from '../worlds/scripts';

// how long the ship is in the world, in metres: at the shots’ 15 m or so, under their 52°, it is as
// much of the frame as the map’s chase camera makes it (a quarter of its width)
const SHIP_M = 6;
// the most a frame moves the scene on, in ms
const STEP_MOST = 50;
// the longest the scene waits for the ship’s own model, from `start`, before it plays with its
// stand-in throughout, in ms
const SHIP_WAIT = 3000;

const post = (type, fields) => self.postMessage(message(type, fields));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function json(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

async function picture(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return createImageBitmap(await res.blob());
}

function play(start) {
  const startedAt = performance.now();
  const { world, way, firstVisit, dress, level, tier } = start;
  const small = tier !== 'high';
  // the scene’s clock, and what has been heard on it
  const heard = { chosen: null, chosenAt: null, readyAt: null, failedAt: null, skipAt: null };
  let ms = 0;
  let last = null;
  let began = false;
  let hidden = false;
  let loaded = false;
  let over = false;
  let busy = false;
  let stopLoop = null;
  let scene = null; // (the clock’s last answer)
  let told = null;
  let dissolved = false;
  let hullSet = false; // (the ship’s hull as it plays the scene: its model on, or not to come now)
  let size = { width: start.width, height: start.height, ratio: start.ratio };
  // what is made
  let script = null;
  let path = null;
  let index = null;
  let skies = {};
  let stage = null;
  let film = null;
  let plumes = null;
  let dressed = null;
  let lit = null;
  const primed = new Set();
  const drawn = { clip: null, t: 0, ms: 0, dt: 0 };

  const clipOf = (id) => script.clips[id];
  const options = () => path.choice.options;

  function fail(why) {
    if (over) return;
    post('error', { why: String(why?.message ?? why) });
    stop();
  }

  // what may play from this beat on: primed, if it isn’t; the rest let go
  function follow() {
    if (!film || !scene) return;
    const ahead =
      scene.beat === 'first' || scene.beat === 'choice'
        ? [path.first, ...options().map((o) => o.clip)]
        : scene.beat === 'branch'
          ? [scene.clip, path.hold]
          : scene.beat === 'hold'
            ? [path.hold]
            : [];
    // (the outro from the branch on, or as soon as the world is ready: a skip goes to it from anywhere)
    const keep = new Set([...ahead, ...(scene.beat !== 'first' && scene.beat !== 'choice') || heard.readyAt != null ? [path.outro] : []]);
    for (const id of primed) {
      if (keep.has(id)) continue;
      film.drop(id);
      primed.delete(id);
    }
    for (const id of keep) {
      if (primed.has(id)) continue;
      primed.add(id);
      film.prime(id).catch((e) => primed.has(id) && fail(e));
    }
  }

  // once the world is ready a skip may come: the outro decoded ahead to where a skip lands in it
  function skippable() {
    if (!film || heard.readyAt == null) return;
    film.ahead(path.outro, Math.max(0, Math.round(clipOf(path.outro).seconds * 1000) - SCENE.skipTail) / 1000);
  }

  function tell(s) {
    const option = s.beat === 'branch' ? options().find((o) => o.clip === s.clip)?.id : s.beat === 'choice' ? heard.chosen : null;
    const beat = { act: s.act, beat: s.beat, clip: s.clip, holding: s.holding, ...(option ? { choice: option } : {}) };
    const key = JSON.stringify(beat);
    if (key !== told) {
      told = key;
      post('beat', beat);
    }
    if (s.dissolve > 0 && !dissolved) {
      dissolved = true;
      post('dissolve', { ms: Math.round((1 - s.dissolve) * SCENE.dissolve) });
    }
  }

  // the ship’s plumes and its crew, stepped as the map steps them, at the frame’s own time
  function tickShip(camera, px) {
    const { exhaust, engines } = plumes;
    const model = dressed.model;
    const throttle = shipAt(clipOf(drawn.clip), drawn.t).throttle;
    const t = drawn.ms / 1000;
    model.update(t);
    model.setThrottle(throttle);
    model.drive?.(drawn.dt, { throttle, boost: false, turn: 0, climb: 0 });
    exhaust.set(throttle, 0);
    exhaust.update(drawn.dt, t, camera);
    engines.update(t, camera, px);
  }

  function step(now) {
    if (over) return false;
    if (busy) return true;
    // (the frame’s own interval, from the first frame drawn: not the wall’s clock)
    if (began && last != null) ms += Math.min(STEP_MOST, Math.max(0, now - last));
    last = now;
    const s = sceneAt({ path, clips: script.clips, ms, ...heard });
    const changed = s.beat !== scene?.beat || s.clip !== scene?.clip;
    scene = s;
    if (began) tell(s);
    if (changed) follow();
    if (s.done) {
      post('done');
      finish();
      return false;
    }
    const frame = film.frameAt(s.clip, s.t);
    if (!frame) return true;
    // the ship and the scenery at the frame’s own time
    const clip = clipOf(s.clip);
    const t = frame.timestamp / 1e6;
    drawn.dt = drawn.clip == null ? 0 : Math.min(0.1, Math.max(0, (ms - drawn.ms) / 1000));
    Object.assign(drawn, { clip: s.clip, t, ms });
    busy = true;
    light(s.clip)
      .then(() => stage.draw(frame, { ...shipInCamera(clip, t), camera: cameraAt(clip, t), ground: clip.ground ?? null }, shipFade(clip, t), burnAt(clip, t)))
      .then(() => {
        if (began) return;
        // (the first frame drawn: the scene’s clock starts, and its first beat goes with it)
        began = true;
        tell(scene);
      }, fail)
      .finally(() => (busy = false));
    return true;
  }

  // the clip’s own light and sky, when the clip changes
  function light(id) {
    const want = `${JSON.stringify(index[id].light)}|${index[id].sky}`;
    if (want === lit) return Promise.resolve();
    lit = want;
    return stage.setLight(index[id].light, skies[id] ?? null);
  }

  function go() {
    if (over || hidden || stopLoop || !loaded) return;
    last = null;
    stopLoop = runLoop(step);
  }

  function halt() {
    stopLoop?.();
    stopLoop = null;
  }

  // the scene is over: the loop and the film go; the rest waits for `stop`
  function finish() {
    over = true;
    halt();
    primed.clear();
    film?.dispose();
  }

  function stop() {
    finish();
    film = null;
    if (dressed) {
      plumes.exhaust.mount(null, null); // (as the map does: shipDress.js’s header)
      dressed.dispose();
      disposeTree(dressed.model.group, { keepShared: true });
      dressed = null;
    }
    if (plumes) {
      plumes.exhaust.dispose();
      plumes.engines.dispose();
      plumes = null;
    }
    stage?.dispose();
    stage = null;
    for (const sky of Object.values(skies)) sky?.close?.(); // (a clip with no sky has null)
    skies = {};
    self.close();
  }

  async function load() {
    // (the ship’s pictures fetched from the first, beside the films’ indexes and the light, not after them)
    const maps = shipMaps(level);
    maps.catch(() => {}); // (heard where it is awaited)
    script = await scriptFor(`/${world}`);
    if (!script || script.world !== world) throw new Error(`no cutscene for ${world}`);
    path = pathOf(script, way, { firstVisit: Boolean(firstVisit) });
    if (!path) throw new Error(`no way ${way} into ${world}`);
    if (!dress?.kind) throw new Error('no ship');
    const base = `/films/cutscenes/${world}/`;
    const ids = [...new Set([path.first, ...options().map((o) => o.clip), path.hold, path.outro])];
    index = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await json(`${base}${id}.json`)])));
    // (a sky shared by clips is fetched once)
    const pictures = new Map();
    for (const id of ids) if (index[id].sky && !pictures.has(index[id].sky)) pictures.set(index[id].sky, picture(`${base}${index[id].sky}`));
    for (const id of ids) skies[id] = index[id].sky ? await pictures.get(index[id].sky) : null;
    if (over) return;

    stage = createStage(start.canvas, { ratio: size.ratio, tier, onLost: () => fail('the drawing context was lost') });
    stage.setSize(size.width, size.height, size.ratio);
    film = createFilm({ base, index, small, loops: [path.hold], onError: (id, e) => fail(e) });
    scene = sceneAt({ path, clips: script.clips, ms: 0, ...heard });
    follow();
    skippable();
    const first = film.prime(path.first);
    // every clip’s environment made now, not on the frame it cuts to; the first clip’s last, to begin in
    for (const id of [...ids.filter((id) => id !== path.first), path.first]) await light(id);

    const T = await maps;
    if (over) return;
    plumes = createPlumes({ parent: stage.world, small });
    const loadout = { ...dress.loadout, ...(dress.paint ? { paint: dress.paint } : {}) };
    dressed = dressShip({
      kind: dress.kind,
      T,
      build: dress.build ?? null,
      loadout,
      tiers: dress.tiers ?? null,
      looks: dress.looks,
      exhaust: plumes.exhaust,
      take: (kind) => takeShip(kind, level),
      prepare: (root) => stage.prepare(root),
      wanted: () => !hullSet,
      // (the stand-in as built, before its parts: made SHIP_M long, nose along −z as every ship is)
      place: (model) => {
        const length = new Box3().setFromObject(model.group).getSize(new Vector3()).z;
        model.group.scale.setScalar(SHIP_M / Math.max(length, 1e-6));
      },
    });
    stage.setShip(dressed.model.group, tickShip);
    // (the model awaited SHIP_WAIT from `start` at most; past that, one that comes is let go)
    const hull = Promise.race([dressed.ready, sleep(Math.max(0, SHIP_WAIT - (performance.now() - startedAt)))]).then(() => (hullSet = true));
    await Promise.all([first, hull, stage.prepare()]);
    loaded = true;
    go();
  }

  return {
    load: () => load().catch(fail),
    hear(m) {
      if (over) {
        if (m.type === 'stop') stop();
        return;
      }
      switch (m.type) {
        case 'size':
          size = { width: m.width, height: m.height, ratio: m.ratio };
          stage?.setSize(size.width, size.height, size.ratio);
          break;
        case 'choose':
          // (heard while the choice is open; the clock holds a choice to its window itself)
          if (scene?.beat === 'choice' && path.choice.options.some((o) => o.id === m.option)) {
            heard.chosen = m.option;
            heard.chosenAt = ms;
          }
          break;
        case 'ready':
          if (heard.readyAt != null) break;
          heard.readyAt = ms;
          follow();
          skippable();
          break;
        case 'failed':
          if (heard.failedAt != null) break;
          heard.failedAt = ms;
          if (!stopLoop) {
            post('done');
            finish();
          }
          break;
        case 'skip':
          // (a skip counts once the world is ready, as the clock has it)
          if (heard.readyAt != null && heard.skipAt == null) heard.skipAt = ms;
          break;
        case 'hide':
          hidden = true;
          halt();
          break;
        case 'show':
          hidden = false;
          go();
          break;
        case 'stop':
          stop();
          break;
      }
    },
  };
}

// (one scene a worker: its canvas can be handed over only once)
let current = null;
self.onmessage = (e) => {
  const m = e.data;
  if (!isMessage(m)) return;
  if (m.type === 'start') {
    if (current) return;
    current = play(m);
    post('up'); // (before anything is fetched: the page hears the thread is alive)
    current.load();
    return;
  }
  current?.hear(m);
};
