// The game's strokes on a figure of the crews', played as they swing a
// blade: the owner's Seven Forms clips (lib/three/strokes.js), fetched the
// first time anyone swings, moved onto the figure's own rig once, added to its
// animator and played on its upper body over whatever its legs are doing, one
// after another as the swings come. The site's Meshy figures and the 2017
// game's take them; a built figure has none, and keeps the cut drawn in code.
//
//   STROKES: the strokes played in turn, a swing each
//   createFootStrokes({ fetch }) → { swing(fig, who) → the stroke's seconds (0: none played: the caller draws
//     its own cut), ready(fig) → bool }. While a stroke plays the caller lets the hand go where it
//     takes it (gunplay.js's set, the hold on the hilt, is not called), or the arms would be put back
//     who: 'vader' for his own set, anyone else the duelist's

import { SOURCES, bindRestOf, parseStrokes, rigNames, rigTarget, strokeClip } from '../../lib/three/strokes';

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
    // (from its rest as the skin was bound: it is mid-stride as the first swing comes)
    const target = rigTarget(byName, { names, rest: bindRestOf(fig.model) });
    const played = [];
    const secs = [];
    for (const s of STROKES) {
      // (from the rig the set was recorded on: the duelist's, or Vader's)
      const clip = strokeClip(strokes, s, target, { source: SOURCES[which] });
      const name = `stroke.${s}`;
      if (clip && (fig.anim.add(name, clip) || fig.anim.actions?.[name])) {
        played.push(name);
        secs.push(clip.duration);
      }
    }
    done.set(fig, played.length ? { names: played, secs, next: 0 } : 'none');
  };
  return {
    ready: (fig) => typeof done.get(fig) === 'object',
    swing(fig, who = null) {
      const st = done.get(fig);
      if (st === undefined) {
        prepare(fig, who === 'vader' ? 'vader' : 'duelist');
        return 0;
      }
      if (typeof st !== 'object') return 0;
      const i = st.next++ % st.names.length;
      fig.play?.(st.names[i], { layer: 'upper', fade: 0.06 });
      return st.secs[i];
    },
  };
}
