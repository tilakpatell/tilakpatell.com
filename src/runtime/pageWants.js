// Who waits for the pages' world and who wants it (./pageWorld.js): kept
// apart, importing nothing, so App's ./PageWorldSlot.jsx can listen for the
// first scene that wants the world without three.js or the runtime in the
// page's first download.

let up = null;
let refused = null;
const waiting = new Set();
const wanting = new Set();
let wants = 0;

// The world, once it's up (at once if it is); refused when it won't come
// (its mount failed or was lost), so the scene falls back as it would have.
// → Promise<world>
export function whenUp() {
  if (up) return Promise.resolve(up);
  if (refused) return Promise.reject(refused);
  return new Promise((resolve, reject) => waiting.add({ resolve, reject }));
}
export function refuse(why = 'no world') {
  refused = new Error(why);
  for (const w of waiting) w.reject(refused);
  waiting.clear();
}
export function askAgain() {
  refused = null;
}

// (the world's own: it's up, and it's gone)
export function arrive(world) {
  up = world;
  refused = null;
  for (const w of waiting) w.resolve(world);
  waiting.clear();
}
export function leave(world) {
  if (up === world) up = null;
}

// A scene wanting the world: the slot mounts it while any does. → let go
export function want() {
  wants += 1;
  for (const fn of wanting) fn(wants);
  let gone = false;
  return () => {
    if (gone) return;
    gone = true;
    wants -= 1;
    for (const fn of wanting) fn(wants);
  };
}
export const wanted = () => wants;
export function onWanted(fn) {
  wanting.add(fn);
  return () => wanting.delete(fn);
}

// (for the tests: nothing up, nobody waiting or wanting)
export function reset() {
  up = null;
  refused = null;
  waiting.clear();
  wanting.clear();
  wants = 0;
}
