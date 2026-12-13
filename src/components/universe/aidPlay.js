// A fight's aids used in the fight, for the scene (scene.js): the Cargo tab's
// use, 4 and 5 on the keys, L3 and R3 on a controller, and on touch a chip an
// aid on the powers row, shown only while one's aboard and a fight is on
// (market/aidUse.js says which, and when; market/aids.js what an aid does).
// An aid is spent only where it works, and only what applyAid says is
// applied; a key, a click or a chip says what happened on the HUD's note line,
// in the Cargo tab's words. Nothing works on foot, in a gunner's seat, frozen
// under a menu, wrecked, going down, in a jump or on the map: a key does
// nothing there and the chips hide.
//
// createAidPlay({ state, hold, arms, live, onFoot, hunting, docked, emit, note, invalidate }) → {
//   spend(good) → aids.js's { ok, why, … } (the Cargo tab's, through the map's useAid),
//   key(key, repeat) → true when the key was an aid's (used where it works, said),
//   pads(now, before): the stick clicks pressed since `before`, each used and said,
//   press(good): one aid's press from a page's own pad table (galaxy/pad.js's), used and said where aids work,
//   place(el): the touch chips written into el (UniverseMap.jsx's), only when they change }
//   hold() → the crew's hold or null; arms() → the armory; live() → whether aids work now; onFoot();
//   hunting() → whether hunters are after you;
//   docked() → whether at the Core's dock; note(text): the HUD's line

import { aidKey, aidPads, aidSaid, aidsShown, fightOn, spendAid } from './market/aidUse';
import { AIDS as SAID } from './words';
import './aids.css';

const NAME = { cells: 'Cell', ammo: 'Pack' };

export function createAidPlay({ state, hold, arms, live, onFoot, hunting, docked, emit, note, invalidate }) {
  const spend = (good) => {
    const arm = state.ship ? arms() : null;
    const r = spendAid({
      hold: hold(),
      good,
      // (the shields' most is 100 at every tier, as the recharge caps them in the frame: a tier's shields armour and recharge)
      ship: { shield: state.shield, shieldMax: 100, ammo: arm?.ammo ?? 0, ammoMax: arm?.ammoMax ?? 0, heavy: Boolean(arm?.ammoMax), onFoot: onFoot(), crashed: Boolean(state.crash), diving: Boolean(state.dive), spooling: Boolean(state.jump), docked: docked() },
    });
    if (!r.ok) return r;
    if (Number.isFinite(r.shield)) state.shield = r.shield;
    if (Number.isFinite(r.ammo)) arm.reload();
    emit({ type: 'aid', good });
    invalidate();
    return r;
  };
  const say = (good) => {
    const r = spend(good);
    note(aidSaid(r, good));
    invalidate();
    return r;
  };
  // (the chips last written, so the page's buttons are made again only when what they show changes)
  let shownKey = null;
  let shownEl = null;
  return {
    spend,
    key(key, repeat) {
      const good = aidKey(key, repeat);
      if (!good) return false;
      if (live()) say(good);
      return true;
    },
    pads(now, before) {
      if (!live()) return;
      for (const good of aidPads(now, before)) say(good);
    },
    press(good) {
      if (live()) say(good);
    },
    place(el) {
      if (!el) return;
      const h = live() ? hold() : null;
      const chips = h ? aidsShown({ count: (g) => h.count(g), fight: fightOn({ hunting: hunting(), hitAt: state.hitAt ?? -Infinity, clock: state.clock }) }) : [];
      const key = chips.map((c) => `${c.good}:${c.n}`).join('|');
      if (key === shownKey && el === shownEl) return;
      shownKey = key;
      shownEl = el;
      el.hidden = !chips.length;
      el.replaceChildren(
        ...chips.map((c) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'universe-aid';
          b.dataset.aid = c.good;
          b.setAttribute('aria-label', `${c.good === 'cells' ? SAID.use.cells(40) : SAID.use.ammo}: ${c.n} aboard`);
          b.innerHTML = `<b>${NAME[c.good]}</b><span>×${c.n}</span>`;
          // (a tap, not a hold: the press is the use; the chip keeps the stick's drag off it)
          b.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            say(c.good);
          });
          return b;
        }),
      );
    },
  };
}

