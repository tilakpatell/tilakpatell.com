// A 2017 figure takes up a weapon's stance (walrusSets/stance.js): the
// stance's pack (clips-stance-<key>.glb) fetched the first time any figure
// asks for it, its clips bound to this body by bone name as every pack's
// are (walrus.js's clipsFor), and laid over the figure's own by the names
// they stand in for through its animator's restance. A pack that isn't
// there leaves the figure as it was (the humanoid set: never a missing
// clip); 'humanoid' puts back what the figure came with.
//
//   withStance(fig, { model, clips, loader, enabled, rest }) → fig, with (not
//   enabled, a phone's levels: always the humanoid's, nothing fetched; but
//   a gun's stance stands still in the humanoid pack's own pose for that
//   weapon, HELD, so the gun is in its hands and not hung in the air by an
//   unarmed idle)
//     (rest: the stance its empty hands walk in, walrusSets/stance.js's
//     locomotionFor(kind): an UNARMED key, taken as the figure lands and
//     wherever 'humanoid' is asked for, so a figure that puts its gun away,
//     or swings a saber, never walks the humanoid pack's rifle cycle; 'own'
//     or null keeps the figure's own pack, a hero's own walk)
//     stance(key) → Promise<key it now stands in>
//     rest → the rest key in use, or null
//     takePack(name) → Promise<[name…]>: a pack's clips (clips-<name>.glb, the
//       first person's 1p…) added to the figure's own, to play on its animator

import { PACK_DIR, clipsFor, loadWalrusPacks } from './walrus';
import { STANCE_KEYS, UNARMED, borrowsOf, stanceClips } from './walrusSets/stance';

export const stancePackUrl = (key) => `${PACK_DIR}/clips-stance-${key}.glb`;
// the humanoid pack's held pose for a stance's weapon, a phone's idle:
// walrusClips.js's aim.rifle, P_HM_Rifle_StandIdle_01, the rifle stance's
// own idle where its pack hasn't the loop; a pistol held in both hands in
// it too, as the pack's pistol pose (P_HM_Pistol_StandIdle_01) leaves the
// weapon's socket a hand's length out from the hand (seen on the universe's
// scout troopers at mid, 2026-10-21)
const HELD = { t: 'aim.rifle', l: 'aim.rifle', p: 'aim.rifle' };

export function withStance(fig, { model = fig.model, clips = fig.clips ?? {}, loader, enabled = true, rest = null } = {}) {
  let now = 'humanoid';
  const restKey = UNARMED[rest] ? rest : null;
  let laid = []; // the names the stance took over
  let ask = 0;
  const own = (names) => Object.fromEntries(names.filter((n) => clips[n]).map((n) => [n, clips[n]]));
  fig.rest = restKey;
  fig.stance = async (asked) => {
    const key = asked === 'humanoid' && restKey ? restKey : asked;
    const token = ++ask;
    if (key === now) return now;
    // (empty hands' stances load at every level, a few hundred KB: a figure with
    // none of a gun never walks the humanoid pack's rifle cycle, 2026-12-15)
    if (!(STANCE_KEYS.includes(key) || UNARMED[key]) || (!enabled && !UNARMED[key])) {
      // (the pack's own pose, never a copy of the idle standing in for it: walrus.js's fallbacks)
      const held = STANCE_KEYS.includes(key) && !clips[HELD[key]]?.userData?.fallback ? clips[HELD[key]] : null;
      const idle = held ? Object.assign(held.clone(), { name: 'idle', userData: { ...held.userData, stance: key } }) : null;
      fig.anim?.restance({ ...own(laid), ...(idle ? { idle } : {}) });
      laid = idle ? ['idle'] : [];
      now = idle ? key : 'humanoid';
      if (idle && fig.act && fig.anim?.actions.idle) fig.act.idle = fig.anim.actions.idle;
      return now;
    }
    const borrow = borrowsOf(key);
    const from = [...new Set(Object.values(borrow))];
    const got = await loadWalrusPacks([stancePackUrl(key), ...from.map(stancePackUrl)], { loader }).catch(() => new Map());
    if (token !== ask) return now;
    const bound = clipsFor(model, got);
    const over = stanceClips(bound, key);
    // (a clip its own pack lacks, from another stance's: the unarmed jump)
    for (const [name, other] of Object.entries(borrow)) if (!over[name] && stanceClips(bound, other)[name]) over[name] = stanceClips(bound, other)[name];
    const names = Object.keys(over);
    if (!names.length) return now;
    for (const [name, clip] of Object.entries(over)) {
      const c = clip.clone();
      c.name = name;
      c.userData = { ...clip.userData, stance: key };
      over[name] = c;
    }
    fig.anim?.restance({ ...own(laid.filter((n) => !over[n])), ...over });
    laid = names;
    now = key;
    // (the figure's own handles on its locomotion's actions)
    if (fig.act && fig.anim) for (const n of ['idle', 'walk', 'run', 'jump']) if (fig.anim.actions[n]) fig.act[n] = fig.anim.actions[n];
    return now;
  };
  const taken = new Map(); // pack → Promise<[name…]>
  fig.takePack = (pack) => {
    if (!taken.has(pack))
      taken.set(
        pack,
        loadWalrusPacks([`${PACK_DIR}/clips-${pack}.glb`], { loader })
          .catch(() => new Map())
          .then((got) => {
            const own = clipsFor(model, got);
            for (const [name, clip] of Object.entries(own)) if (!clips[name] && fig.anim?.add(name, clip)) clips[name] = clip;
            return Object.keys(own);
          }),
      );
    return taken.get(pack);
  };
  if (restKey) fig.stance(restKey).catch(() => {});
  return fig;
}
