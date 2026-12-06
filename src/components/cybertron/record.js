// Cybertron's record: everything a visitor's Cybertron keeps, in one place,
// for the world (game/GameWorld.jsx), the page (pages/Cybertron.jsx) and its
// games to read and add to, and to be told of the moment it changes. No
// React and no three in it: useRecord.js is the page's way of reading it,
// and campaign.js what the page makes of it.
//
// One side. The page's theme, city and motto and the world's capital and
// hero are one state, `side`, changed from either place: setSide() from the
// page or the world's start card, or an area crossed to in the world
// (`world({ area })`: Kaon is the Decepticons', everywhere else the
// Autobots'). `at` remembers where each side was, so changing sides and back
// returns you to the base, not to Iacon's gate.
//
//   createRecord({ storage, target }) → record   (`record` below is the page's)
//   record.get() → the snapshot: frozen, and the same object until a change
//     { side, area, at: { autobot, decepticon }, done: [mission ids],
//       met: [people's ids], energon, relics: { autobot: [ids], decepticon },
//       rollout: { autobot: { best: { level: score }, reached }, decepticon },
//       achievements: [ids] }
//   record.subscribe(fn) → off      told once a change, in this tab at once
//                                   and of another tab's by the storage event
//   record.setSide(side)            the page's button, the start card's
//   record.world({ area, done, met, energon })   the world's save: it only
//                                   ever adds (a mission, a face, a cube)
//   record.relic(side, id)          the Iacon database's vault
//   record.rolloutBest(side, level, score), record.rolloutReached(side, index)
//                                   Roll out's seam
//   record.refresh()                look at storage again (an achievement
//                                   just unlocked: Achievements.jsx keeps those)
// Every writer answers whether anything changed; nothing is written, and
// nobody told, when nothing did.
//
// Saves: `tp-cybertron-world` ({ side, area, at, done, met, energon }; the
// world's own save before this was { done, area }, still read and still
// written), the vaults `tp-iacon` and `tp-iacon-dcp`, Roll out's
// `tp-rollout-best`, `tp-rollout-best-dcp`, `tp-rollout-reached` and
// `tp-rollout-reached-dcp`, each under the key it always had; and
// `tp-achievements`, read only.

export const KEYS = {
  world: 'tp-cybertron-world',
  relics: { autobot: 'tp-iacon', decepticon: 'tp-iacon-dcp' },
  best: { autobot: 'tp-rollout-best', decepticon: 'tp-rollout-best-dcp' },
  reached: { autobot: 'tp-rollout-reached', decepticon: 'tp-rollout-reached-dcp' },
  achievements: 'tp-achievements',
};
export const SIDES = ['autobot', 'decepticon'];
// (the areas' own `side`, held to them by record.test.js)
export const AREA_SIDE = { iacon: 'autobot', base: 'autobot', jasper: 'autobot', kaon: 'decepticon' };
export const CAPITAL = { autobot: 'iacon', decepticon: 'kaon' };
export const REACH = 2; // Roll out's last stage

const LIST = 64; // ids kept in a list, at most: far more than there are
const isSide = (s) => SIDES.includes(s);
const ids = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))].slice(0, LIST) : []);
const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const scores = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([, n]) => Number.isFinite(n) && n > 0)) : {});
const added = (have, more) => {
  const next = ids([...have, ...ids(more)]);
  return next.length === have.length ? have : next;
};
const freeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.values(o).forEach(freeze);
    Object.freeze(o);
  }
  return o;
};
const browser = () => {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
};

export function createRecord({ storage = browser(), target = typeof window !== 'undefined' ? window : null } = {}) {
  const read = (key) => {
    try {
      const v = storage?.getItem(key);
      return v == null ? null : JSON.parse(v);
    } catch {
      return null;
    }
  };
  const write = (key, value) => {
    try {
      storage?.setItem(key, JSON.stringify(value));
    } catch {
      /* nowhere to keep it: it lasts for the page */
    }
  };

  // everything, as storage has it
  const load = () => {
    const w = read(KEYS.world);
    const kept = w && typeof w === 'object' && !Array.isArray(w) ? w : {};
    const at = { ...CAPITAL };
    for (const side of SIDES) if (AREA_SIDE[kept.at?.[side]] === side) at[side] = kept.at[side];
    // (the old save's one area says the side, where no side was kept)
    if (AREA_SIDE[kept.area]) at[AREA_SIDE[kept.area]] = kept.area;
    const side = AREA_SIDE[kept.area] ?? (isSide(kept.side) ? kept.side : 'autobot');
    const rollout = {};
    const relics = {};
    for (const s of SIDES) {
      relics[s] = ids(read(KEYS.relics[s]));
      rollout[s] = { best: scores(read(KEYS.best[s])), reached: Math.min(REACH, count(Number(read(KEYS.reached[s])))) };
    }
    return { side, area: at[side], at, done: ids(kept.done), met: ids(kept.met), energon: count(kept.energon), relics, rollout, achievements: ids(read(KEYS.achievements)) };
  };

  let now = freeze(load());
  let shape = JSON.stringify(now);
  const fns = new Set();
  // (over a copy: a listener that stops listening as it's told doesn't skip the next)
  const tell = () => [...fns].forEach((fn) => fn());
  // the next snapshot, if it is one
  const set = (made, keep) => {
    // (the achievements are the shell's to keep: looked at again with every
    // change, so one earned as a mission ends is in the same telling)
    const next = { ...made, achievements: ids(read(KEYS.achievements)) };
    const s = JSON.stringify(next);
    if (s === shape) return false;
    now = freeze(next);
    shape = s;
    keep?.();
    tell();
    return true;
  };
  const keepWorld = () => write(KEYS.world, { side: now.side, area: now.area, at: now.at, done: now.done, met: now.met, energon: now.energon });

  const refresh = () => set(load());
  const heard = (e) => {
    if (e?.key == null || Object.values(KEYS).some((k) => k === e.key || Object.values(k).includes(e.key))) refresh();
  };

  return {
    get: () => now,
    subscribe(fn) {
      if (!fns.size) target?.addEventListener?.('storage', heard);
      fns.add(fn);
      return () => {
        fns.delete(fn);
        if (!fns.size) target?.removeEventListener?.('storage', heard);
      };
    },
    setSide(side) {
      if (!isSide(side)) return false;
      return set({ ...now, side, area: now.at[side] }, keepWorld);
    },
    world({ area, done, met, energon } = {}) {
      const side = AREA_SIDE[area] ?? now.side;
      const at = AREA_SIDE[area] ? { ...now.at, [side]: area } : now.at;
      return set({ ...now, side, at, area: at[side], done: added(now.done, done), met: added(now.met, met), energon: Math.max(now.energon, count(energon)) }, keepWorld);
    },
    relic(side, id) {
      if (!isSide(side) || typeof id !== 'string' || !id) return false;
      return set({ ...now, relics: { ...now.relics, [side]: added(now.relics[side], [id]) } }, () => write(KEYS.relics[side], now.relics[side]));
    },
    rolloutBest(side, level, score) {
      if (!isSide(side) || typeof level !== 'string' || !level || !(score > (now.rollout[side].best[level] ?? 0))) return false;
      const best = { ...now.rollout[side].best, [level]: score };
      return set({ ...now, rollout: { ...now.rollout, [side]: { ...now.rollout[side], best } } }, () => write(KEYS.best[side], best));
    },
    rolloutReached(side, index) {
      const reached = Math.min(REACH, count(index));
      if (!isSide(side) || reached <= now.rollout[side].reached) return false;
      return set({ ...now, rollout: { ...now.rollout, [side]: { ...now.rollout[side], reached } } }, () => write(KEYS.reached[side], reached));
    },
    refresh,
  };
}

// the page's: one a tab
export const record = createRecord();
