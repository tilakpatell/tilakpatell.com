// The HUD's numbers, written straight into the elements that show them
// (docs/health/RULES.md, "The worlds' HUDs": numbers through refs): his
// health, the boost and the energon, a step's count and its clock, a boss's
// bar, and the pointer (which way, what, how far). Called every frame with
// sim.gauge(); an element is written only when what it shows has changed
// (the last value is kept on the element, so one that React has just made
// is written at once), and a frame in which nothing changed makes nothing.
//
//   hudEls(stage, into) → the elements, found
//   writeHud(els, g, yaw, px, pz)
//     els: { hp, hpN, boost, energon, count, timer, boss, arrow, where }
//       (any of them may be missing: not on show)
//     g: sim.gauge();  yaw: the camera's;  px, pz: where he is

import { far } from '../../../runtime/hud';

const set = (el, v, fn) => {
  if (!el || el.__v === v) return;
  el.__v = v;
  fn(el, v);
};
const share = (el, v) => el.style.setProperty('--v', String(v / 100));
const low = (el, v) => el.toggleAttribute('data-low', v);
const pct = (el, v) => (el.textContent = `${v}%`);
const num = (el, v) => (el.textContent = String(v));
const secs = (el, v) => (el.textContent = v < 0 ? '' : `${v} s`);
const turn = (el, v) => el.style.setProperty('--rel', `${v}deg`);
// (the count's words are made when the count moves: "3 of 8")
const tally = (el, v) => (el.textContent = v < 0 ? '' : `${Math.floor(v / 1000)} of ${v % 1000}`);

// The elements the frame writes into, found under `stage` (the world's
// section) and put on `into`. Found again after every render: React makes
// and takes away the count, the clock, the boost and the boss's bar as the
// game's words change, and a new element has nothing written on it yet.
export function hudEls(stage, into) {
  const q = (s) => stage?.querySelector(s) ?? null;
  into.hp = into.hpLow = q('.cyw-vitals .hud-vitals');
  into.hpN = q('.cyw-vitals .hud-vitals-n');
  into.boost = q('.cyw-boost');
  into.energon = q('.cyw-energon-n');
  into.count = q('.cyw-count');
  into.timer = into.timerLow = q('.cyw-timer');
  into.boss = q('.cyw-boss .hud-bar');
  into.arrow = q('.cyw-arrow');
  into.where = q('.cyw-where');
  into.cross = q('.cyw-cross');
  into.hurt = q('.cyw-hurt');
  return into;
}

export function writeHud(els, g, yaw, px, pz) {
  const hp = Math.round(g.hp * 100);
  set(els.hp, hp, share);
  set(els.hpN, hp, pct);
  set(els.hpLow, g.hp < 0.3, low);
  set(els.boost, Math.round(g.boost * 100), share);
  set(els.energon, g.energon, num);
  set(els.count, g.of ? g.count * 1000 + g.of : -1, tally);
  set(els.timer, g.timer < 0 ? -1 : Math.ceil(g.timer), secs);
  set(els.timerLow, g.timer >= 0 && g.timer <= 10, low);
  set(els.boss, g.boss < 0 ? 0 : Math.round(g.boss * 100), share);
  const t = g.target;
  if (!t.on) return;
  // which way it is from where the camera looks, to the nearest 3 degrees
  // (+ to the screen's right: the world's +x is its left)
  const bearing = Math.atan2(t.x - px, t.z - pz);
  const rel = Math.atan2(Math.sin(bearing - yaw), Math.cos(bearing - yaw));
  set(els.arrow, Math.round((-rel * 60) / Math.PI) * 3, turn);
  // how far, to the metre (and the words only when the metre or the name moves)
  const d = Math.round(g.dist);
  if (els.where && (els.where.__v !== d || els.where.__l !== t.label)) {
    els.where.__v = d;
    els.where.__l = t.label;
    els.where.textContent = `${t.label} · ${far(d)}`;
  }
}
