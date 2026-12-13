// The keys the Curve flies by, held while they're down: as the universe
// map's, never while typing in a field (controls.js's keyFlies, through the
// universe's flight rig, universe/shared/rig.js), and all let
// go when the window loses focus or the tab is hidden, since the key's lift
// is never heard there and the ship would fly on by itself.
//
// createKeys(map, { win, doc }) → { keys, set(name, on), dispose() }
// map: { [key, lower case]: name } (scene.js's KEYS)

import { keyFlies } from '../universe/shared/rig';

export function createKeys(map, { win = window, doc = document, blocked = () => false } = {}) {
  const keys = {};
  const nameOf = (e) => map[String(e.key ?? '').toLowerCase()];
  const down = (e) => {
    if (blocked() || !keyFlies(e.target, e.key)) return;
    const k = nameOf(e);
    if (!k || (e.repeat && !keys[k])) return;
    keys[k] = true;
    e.preventDefault?.();
  };
  const up = (e) => {
    const k = nameOf(e);
    if (k) keys[k] = false;
  };
  const letGo = () => {
    for (const k of Object.keys(keys)) keys[k] = false;
  };
  const hidden = () => doc.hidden && letGo();
  win.addEventListener('keydown', down);
  win.addEventListener('keyup', up);
  win.addEventListener('blur', letGo);
  doc.addEventListener('visibilitychange', hidden);
  return {
    keys,
    clear: letGo,
    set(name, on) {
      if (Object.values(map).includes(name)) keys[name] = on;
    },
    dispose() {
      win.removeEventListener('keydown', down);
      win.removeEventListener('keyup', up);
      win.removeEventListener('blur', letGo);
      doc.removeEventListener('visibilitychange', hidden);
    },
  };
}
