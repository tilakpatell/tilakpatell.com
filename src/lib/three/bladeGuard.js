// A blade's guard on a figure whose own set has none (lib/arms/stance.js's
// 'blade'): the owner's Seven Forms duel clips that GUARD names (its idle,
// Sword_Parry, and its fighting walks), read from the duelist's file the
// first time any figure takes up a blade, moved onto the figure's own rig from
// the duelist's rest (strokes.js), and laid over its idle, walk and run by
// its animator's restance. Leaving the blade puts back the clips it stood in.
// A figure off both rigs (one built from shapes) has none, and stays as it is.
//
//   createBladeGuard({ fetch }) → {
//     take(fig) → Promise<bool>: the guard laid on (false: the file did not come, or no rig it fits)
//     leave(fig): its own clips put back, where it took the guard
//     on(fig) → bool: standing in the guard now }
//   bladeGuard: the page's one (its file fetched once)

import { GUARD } from '../arms/stance';
import { SOURCES, bindRestOf, parseStrokes, rigNames, rigTarget, strokeClip } from './strokes';

const FILE = '/models/duel/strokes-duelist.bin';
const LOCO = ['idle', 'walk', 'run'];

export function createBladeGuard({ fetch: get = (url) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${url}`)))) } = {}) {
  let strokes = null;
  const setOf = () =>
    (strokes ??= get(FILE)
      .then(parseStrokes)
      .catch((e) => (console.error(`[on foot] the blade’s guard did not arrive (${FILE}): ${e?.message ?? e}`), (strokes = null), null)));
  const made = new WeakMap(); // figure → { name: clip } its guard, made once
  const kept = new WeakMap(); // figure → { name: clip } what it stood in before
  const want = new WeakMap(); // figure → the last ask's token: a leave while the file comes wins
  let ask = 0;

  const guardFor = (fig, set) => {
    if (made.has(fig)) return made.get(fig);
    const bones = fig?.bones ?? {};
    const byName = (n) => bones[n] ?? null;
    const names = rigNames(byName);
    let out = null;
    if (names) {
      const target = rigTarget(byName, { names, rest: bindRestOf(fig.model) });
      const clips = {};
      for (const [name, src] of Object.entries(GUARD)) {
        const c = strokeClip(set, src, target, { source: SOURCES.duelist });
        if (!c) continue;
        c.name = name;
        c.userData = { ...c.userData, stance: 'blade', from: src };
        clips[name] = c;
      }
      out = Object.keys(clips).length ? clips : null;
    }
    made.set(fig, out);
    return out;
  };

  return {
    on: (fig) => kept.has(fig),
    async take(fig) {
      const token = ++ask;
      want.set(fig, token);
      if (kept.has(fig)) return true;
      if (!fig?.anim?.restance) return false;
      const set = await setOf();
      if (!set || want.get(fig) !== token || kept.has(fig)) return Boolean(set) && kept.has(fig);
      const guard = guardFor(fig, set);
      if (!guard) return false;
      // (what it stands in now, by the names the guard takes over, to put back)
      const before = {};
      for (const name of Object.keys(guard)) {
        const c = fig.anim.actions?.[name]?.getClip?.() ?? null;
        if (c) before[name] = c;
      }
      kept.set(fig, before);
      fig.anim.restance(guard);
      if (fig.act) for (const n of LOCO) if (fig.anim.actions?.[n]) fig.act[n] = fig.anim.actions[n];
      return true;
    },
    leave(fig) {
      want.set(fig, ++ask);
      const before = kept.get(fig);
      if (!before) return;
      kept.delete(fig);
      fig.anim?.restance(before);
      if (fig.act) for (const n of LOCO) if (fig.anim?.actions?.[n]) fig.act[n] = fig.anim.actions[n];
    },
  };
}

export const bladeGuard = createBladeGuard();
