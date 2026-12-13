// What the page’s overlay does while a cutscene plays, apart from its drawing (Cutscene.jsx draws
// it): it starts the worker on the canvas it is handed, hears it, keeps what the overlay shows,
// passes on what the visitor and the page say, and hands over to the way cover if the worker is
// silent or fails. Pure of React and of the page, so the tests drive it with a fake worker and fake
// timers (docs/architecture/cutscenes.md, “The overlay”).
//
//   createOverlay({ scene, worker, canvas, size, timers?, onView, onDissolve, onDone, onFallback })
//     scene: the store’s (store.js); worker: { postMessage(m, transfer), terminate(), onmessage };
//     canvas: the OffscreenCanvas, transferred in `start`; size: { width, height, ratio }
//     onView(view): what to show, on every change; onDissolve(ms): the dissolve begins; onDone():
//     the scene is over; onFallback(why): the way cover should take over (`silent`: not `up` in
//     SILENT_MS; `slow`: no beat in FIRST_MS; or the worker’s error)
//     → { view(), key(key), pad(dir), choose(option), skip(), ready(), failed(), hide(), show(),
//         resize(width, height, ratio), end() }
//   view: { shown, beat, clip, act, card, choice: { options, chosen } | null, skip, dissolving }
//     shown: the worker has drawn (its first beat); card: through the first beat; choice: while the
//     choice is open; skip: once the world is ready, before the dissolve
//   optionFor(choice, { key?, pad? }) → the option a key or a pad’s direction picks, or null
//   readiness(settle) → step({ now, here, drawing }) → whether the world behind is ready: the page
//     it went to (`here`) has shown its world drawing (the way cover’s DRAWING) and then nothing for
//     `settle` ms. Quiet before it has drawn at all is the page left behind (the map’s world-host,
//     still up while the world’s code comes) or a page not yet mounted, never a world drawn.
//   SILENT_MS: how long the worker has to say it is up (the design’s Review Focus 3: a thread that
//     never started); FIRST_MS: how long it has to draw its first frame, its loading included

import { message } from '../../runtime/cutscene/protocol';

export const SILENT_MS = 2000;
export const FIRST_MS = 10000;

export function optionFor(choice, { key = null, pad = null } = {}) {
  if (!choice) return null;
  return choice.options.find((o) => (key != null && o.key.includes(key)) || (pad != null && o.pad === pad)) ?? null;
}

export function readiness(settle) {
  let seen = false;
  let quiet = null;
  return ({ now, here, drawing }) => {
    if (!here) return false;
    if (drawing) {
      seen = true;
      quiet = null;
      return false;
    }
    if (!seen) return false;
    if (quiet == null) quiet = now;
    return now - quiet >= settle;
  };
}

// what a message from the worker changes in what is shown
function viewOf(view, m, choice) {
  switch (m.type) {
    case 'beat': {
      const open = m.beat === 'choice';
      return {
        ...view,
        shown: true,
        beat: m.beat,
        clip: m.clip,
        act: m.act,
        card: m.beat === 'first',
        choice: open ? { options: choice.options, chosen: m.choice ?? view.choice?.chosen ?? null } : null,
      };
    }
    case 'dissolve':
      return { ...view, dissolving: true, skip: false, choice: null, card: false };
    default:
      return view;
  }
}

// (the page’s own, each called as itself: a browser refuses setTimeout called as a method of another object)
const TIMERS = { set: (f, ms) => setTimeout(f, ms), clear: (id) => clearTimeout(id) };

export function createOverlay({ scene, worker, canvas, size, timers = TIMERS, onView, onDissolve, onDone, onFallback }) {
  const way = scene.script.ways[scene.way];
  const choice = way?.choice ?? null;
  let view = { shown: false, beat: null, clip: null, act: 2, card: false, choice: null, skip: false, dissolving: false };
  let over = false;
  let isReady = false;
  let isFailed = false;
  let silent = 0;
  let slow = 0;
  const show = (next) => {
    if (next === view) return;
    view = next;
    onView?.(view);
  };
  const post = (type, fields) => {
    if (!over) worker.postMessage(message(type, fields));
  };

  const end = () => {
    if (over) return;
    timers.clear(silent);
    timers.clear(slow);
    worker.postMessage(message('stop'));
    over = true;
    worker.onmessage = null;
    worker.terminate();
  };
  const fallback = (why) => {
    if (over) return;
    end();
    onFallback?.(why);
  };

  worker.onmessage = (e) => {
    const m = e.data;
    if (over || !m || typeof m !== 'object') return;
    if (m.type === 'error') return fallback(m.why ?? 'error');
    if (m.type === 'done') {
      end();
      onDone?.();
      return;
    }
    if (m.type === 'up' || m.type === 'beat') timers.clear(silent);
    if (m.type === 'beat') timers.clear(slow);
    if (m.type === 'dissolve') onDissolve?.(m.ms);
    show(viewOf(view, m, choice));
  };
  worker.onerror = () => fallback('worker');

  silent = timers.set(() => fallback('silent'), SILENT_MS);
  slow = timers.set(() => fallback('slow'), FIRST_MS);
  worker.postMessage(
    message('start', {
      canvas,
      width: size.width,
      height: size.height,
      ratio: size.ratio,
      world: scene.script.world,
      way: scene.way,
      firstVisit: scene.firstVisit,
      dress: scene.dress,
      level: scene.level,
      tier: scene.tier,
    }),
    [canvas],
  );

  const choose = (option) => {
    if (!view.choice || view.choice.chosen || !choice?.options.some((o) => o.id === option)) return false;
    post('choose', { option });
    show({ ...view, choice: { ...view.choice, chosen: option } });
    return true;
  };

  return {
    view: () => view,
    key(key) {
      if (key === 'Enter') return this.skip();
      const o = view.choice ? optionFor(choice, { key }) : null;
      return o ? choose(o.id) : false;
    },
    pad(dir) {
      if (dir === 'a') return this.skip();
      const o = view.choice ? optionFor(choice, { pad: dir }) : null;
      return o ? choose(o.id) : false;
    },
    choose,
    skip() {
      if (!view.skip) return false;
      post('skip');
      show({ ...view, skip: false });
      return true;
    },
    ready() {
      if (isReady || over) return;
      isReady = true;
      post('ready');
      if (!view.dissolving) show({ ...view, skip: true });
    },
    failed() {
      if (isFailed || over) return;
      isFailed = true;
      post('failed');
    },
    hide: () => post('hide'),
    show: () => post('show'),
    resize: (width, height, ratio) => post('size', { width, height, ratio }),
    end,
  };
}
