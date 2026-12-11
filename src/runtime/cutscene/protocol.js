// The entry cutscene’s messages, between the page and the worker that draws its act 2 on an
// OffscreenCanvas (docs/architecture/cutscenes.md). Each is a plain object with a `type`, so
// postMessage’s structured clone carries it as it is; the canvas goes in `start`’s transfer list.
// Both ends ask isMessage before they act on one, and so ignore anything else posted to them.
//
// Page → worker, TO_WORKER:
//   start { canvas, width, height, ratio, world, way, firstVisit, dress, level, tier }
//     canvas: the OffscreenCanvas, transferred; width, height: its size in CSS pixels; ratio: the
//     pixel ratio it is drawn at (the device tier’s); world: the world’s name, its script’s `world`
//     and its films’ folder (`hogwarts`); way: the script’s way in (`dive`); firstVisit: which outro
//     plays; dress: { kind, build, loadout, paint, looks, tiers? }, what the map dressed the ship from
//     (universe/shipDress.js’s dressShip); level: the pictures’ detail level (its shipMaps); tier:
//     the device’s tier, 'low' | 'mid' | 'high' (the film’s size, the plumes’ and the antialiasing)
//   size { width, height, ratio }   the canvas resized
//   choose { option }   an option of the choice pressed, by its id
//   ready {}   the world behind is ready (the way cover’s rule); failed {}   it failed
//   skip {}    the visitor skipped (heard once the world is ready)
//   hide {}, show {}   the page hidden and shown again: the loop and the scene’s clock stop and go on
//   stop {}    let everything go; the worker closes itself
// Worker → page, TO_PAGE:
//   up {}   `start` heard, at once: the thread is alive, and is loading what it draws
//   beat { act, beat, clip, choice?, holding }   on every change (lib/cutscene/clock.js’s names),
//     the first once the first frame is drawn (the page’s white lifts on it); choice: the option
//     chosen, once there is one, and the option whose branch plays
//   dissolve { ms }   the dissolve into the world begins, and lasts ms
//   done {}   the scene is over (or the world failed)
//   error { why }   the thread could not go on; the way cover takes over (why: `film-stalled` when
//     the film stopped coming, runtime/cutscene/film.js’s)
//
// Exports:
//   TO_WORKER, TO_PAGE: the names, in the order above
//   message(type, fields) → { type, ...fields }
//   isMessage(m) → boolean: an object whose type is one of those names

export const TO_WORKER = Object.freeze(['start', 'size', 'choose', 'ready', 'failed', 'skip', 'hide', 'show', 'stop']);
export const TO_PAGE = Object.freeze(['up', 'beat', 'dissolve', 'done', 'error']);

const NAMES = new Set([...TO_WORKER, ...TO_PAGE]);

export const message = (type, fields = {}) => ({ type, ...fields });

export const isMessage = (m) => m != null && typeof m === 'object' && !Array.isArray(m) && typeof m.type === 'string' && NAMES.has(m.type);
