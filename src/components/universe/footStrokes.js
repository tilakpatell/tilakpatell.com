// The game's strokes on a figure of the crews', played as they swing a
// blade: the owner's Seven Forms clips (lib/three/strokes.js), fetched the
// first time anyone swings, moved onto the figure's own rig once, added to its
// animator and played on its upper body over whatever its legs are doing, one
// after another as the swings come. The site's Meshy figures and the 2017
// game's take them; a built figure has none, and keeps the cut drawn in code.
//
//   STROKES: the strokes played in turn, a swing each
//   createFootStrokes({ fetch }) → { swing(fig, who) → whether a stroke was played, ready(fig) → bool }
//     who: 'vader' for his own set, anyone else the duelist's

import { parseStrokes, rigNames, rigTarget, strokeClip } from '../../lib/three/strokes';

export const STROKES = Object.freeze(['Right_Hand_Sword_Slash', 'Left_Slash', 'Thrust_Slash', 'Attack', 'Charged_Slash']);
const FILE = { duelist: '/models/duel/strokes-duelist.bin', vader: '/models/duel/strokes-vader.bin' };

export function createFootStrokes({ fetch: get = (url) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${url}`)))) } = {}) {
  const sets = new Map(); // which set → Promise<strokes | null>
  const done = new WeakMap(); // figure → { names, next } | 'asked' | 'none'
  const setOf = (which) => {
    if (!sets.has(which))
      sets.set(
        which,
        get(FILE[which])
          .then(parseStrokes)
          .catch((e) => (console.error(`[on foot] the strokes did not arrive (${FILE[which]}): ${e?.message ?? e}`), null)),
      );
    return sets.get(which);
  };
  // (the figure's rig and its animator, the strokes moved onto it and added: once a figure)
  const prepare = async (fig, which) => {
    done.set(fig, 'asked');
    const strokes = await setOf(which);
    const bones = fig?.bones ?? {};
    const byName = (n) => bones[n] ?? null;
    // (the site's Meshy rig, or the 2017 game's: rigNames knows them apart)
    const names = rigNames(byName);
    if (!strokes || !fig?.anim?.add || !names) return done.set(fig, 'none');
    const target = rigTarget(byName, { names });
    const played = [];
    for (const s of STROKES) {
      const clip = strokeClip(strokes, s, target);
      const name = `stroke.${s}`;
      if (clip && (fig.anim.add(name, clip) || fig.anim.actions?.[name])) played.push(name);
    }
    done.set(fig, played.length ? { names: played, next: 0 } : 'none');
  };
  return {
    ready: (fig) => typeof done.get(fig) === 'object',
    swing(fig, who = null) {
      const st = done.get(fig);
      if (st === undefined) {
        prepare(fig, who === 'vader' ? 'vader' : 'duelist');
        return false;
      }
      if (typeof st !== 'object') return false;
      const name = st.names[st.next++ % st.names.length];
      fig.play?.(name, { layer: 'upper', fade: 0.06 });
      return true;
    },
  };
}
