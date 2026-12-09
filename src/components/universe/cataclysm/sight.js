// The attack sight: the planet power's own screen, opened by B (or a tap on
// the power's tile) in flight on the universe map. It locks on to what the
// nose is on and in range (a world, a moon, and for Rick's vaporiser a sun
// too), draws a mark round it on the screen with its name and how far, and
// says in a card what it is and what the power will do to it; B again (or
// Fire) uses the power on it, Esc (or Cancel) closes it. With a power on, the
// card stays to show it running, and B is the power's own (Luke's throw, the
// magnet let go, the beam stopped). play.js keeps it open and calls `place`
// every frame; AttackSight.jsx is its markup.
//
//   sightPress({ open, act, target, uses }) → 'open' | 'fire' | 'none' | 'empty' | 'act' (what a press does)
//   kindWords(target) → what it is ('Rock world', 'Icy moon', 'G-class star', 'Blue supergiant, O-class')
//   verdict(power, target) → { words, tone: 'ok' | 'big' }: what the power will do to it
//   markBox(ndc, rPx, w, h) → { x, y, size, shown }: the mark round a target whose middle is at ndc
//     (the camera's −1…1, z past 1 behind it) and whose radius is rPx pixels on a w × h screen
//   reachOf(target) → how far out from its middle the map's own tags measure to it (places/cards.js's placeReach)
//   farWords(units) → how far, short, in ship-lengths ('324', '4.6k'), as the map's tags say it (nav.js's shortDistance)
//   createSight() → { place(root, view) }: root the AttackSight element; view null (closed) or
//     { power, name, uses, max, clock, phase, target: { name, kind, far, words, tone } | null, mark | null, act (0…1) }
//     (while a power is on, Fire says what B does then: ATTACK.verbs)
//   (target: play.js's: near.js's body, or a sun, { kind: 'star', row: { id, name, radius }, system })

import { ATTACK } from '../words';
import { shortDistance } from '../nav';
import { placeReach } from '../places/cards';
import { PLANET_POWERS } from './arms';
import { starBoil, isSuper } from './stars';
import { boilTime } from './target';

const MARK_LEAST = 48; // (px: a finger's width, round the smallest world)
const MARK_GROW = 2.4; // (the mark's side, in the world's radii on the screen: its edge a little outside the world's)
const MARK_MOST = 0.8; // (of the screen's short side)
const TYPES = { rock: 'Rock world', ice: 'Ice world', gas: 'Gas giant', ringed: 'Ringed giant', lava: 'Lava world', ocean: 'Ocean world', forest: 'Forest world', desert: 'Desert world' };
const MOONS = { rocky: 'Rocky moon', icy: 'Icy moon' };
const STARS = { 'white dwarf': 'White dwarf', neutron: 'Neutron star' };

export function sightPress({ open, act, target, uses }) {
  if (act) return 'act';
  if (!open) return 'open';
  if (uses <= 0) return 'empty';
  return target ? 'fire' : 'none';
}

export function kindWords(t) {
  if (!t) return '';
  if (t.kind === 'star') {
    const c = t.system?.star?.class;
    if (STARS[c]) return STARS[c];
    return isSuper(t.system?.star) ? `Blue supergiant, ${c}-class` : `${c}-class star`;
  }
  if (t.kind === 'moon') return MOONS[t.row?.type] ?? 'Moon';
  return TYPES[t.row?.type] ?? 'World';
}

export function verdict(power, t) {
  if (!t) return { words: power === 'vaporiser' ? ATTACK.aimAny : ATTACK.aimWorld, tone: 'ok' };
  const p = PLANET_POWERS[power];
  const r = t.row?.radius ?? 20;
  if (t.kind === 'star') {
    const s = Math.round(starBoil(t.system.star, p.dur));
    const n = t.system.planets?.length ?? 0;
    return { words: isSuper(t.system.star) ? ATTACK.supernova(s) : ATTACK.nova(s, n), tone: 'big' };
  }
  if (power === 'payload') return { words: r < p.breaks ? ATTACK.breaks : ATTACK.knocked, tone: r < p.breaks ? 'big' : 'ok' };
  if (power === 'vaporiser') return { words: ATTACK.boils(Math.round(boilTime(r, p.dur))), tone: 'big' };
  if (power === 'lift') return { words: ATTACK.lifted, tone: 'ok' };
  return { words: ATTACK.towed, tone: 'ok' };
}

export function markBox(ndc, rPx, w, h) {
  const x = ((ndc[0] + 1) / 2) * w;
  const y = ((1 - ndc[1]) / 2) * h;
  const size = Math.round(Math.max(MARK_LEAST, Math.min(Math.min(w, h) * MARK_MOST, rPx * MARK_GROW)));
  const shown = ndc[2] < 1 && Math.abs(ndc[0]) <= 1.05 && Math.abs(ndc[1]) <= 1.05;
  return { x: Math.round(x), y: Math.round(y), size, shown };
}

// how far, short, in ship-lengths (nav.js's shortDistance, the HUD's measure beside a target)
// (so the sight's distance and the tag the map puts on the same world say one number)
export function reachOf(t) {
  if (t?.kind === 'star' && t.system?.star) return placeReach('system', t.system);
  if (!(t?.row?.radius > 0)) return 0;
  return placeReach(t.kind === 'moon' ? 'moon' : 'planet', t.row);
}

export const farWords = (units) => shortDistance(units);

// the DOM, written only where what it shows has changed
export function createSight() {
  let el = { root: null };
  const text = (node, v) => {
    if (node && node.textContent !== v) node.textContent = v;
  };
  return {
    place(root, v) {
      if (root !== el.root) {
        const q = (sel) => root?.querySelector(sel) ?? null;
        el = { root, mark: q('.universe-sight-mark'), tagName: q('.universe-sight-tag b'), tagFar: q('.universe-sight-tag small'), power: q('.universe-sight-power'), uses: q('.universe-sight-uses'), target: q('.universe-sight-target'), kind: q('.universe-sight-kind'), range: q('.universe-sight-range'), verdict: q('.universe-sight-verdict'), bar: q('.universe-sight-bar'), fire: q('.universe-sight-fire-word'), sig: '', markSig: '' };
      }
      if (!root) return;
      const open = Boolean(v);
      if (root.hidden === open) root.hidden = !open;
      if (!open) return;
      const t = v.target;
      const state = v.phase === 'active' ? 'active' : v.uses <= 0 ? 'empty' : t ? 'locked' : 'aim';
      const sig = `${state}|${v.power}|${v.name}|${v.uses}|${v.clock}|${t?.name}|${t?.kind}|${t?.far}|${t?.words}|${t?.tone}`;
      if (sig !== el.sig) {
        el.sig = sig;
        root.dataset.state = state;
        root.dataset.tone = t?.tone ?? 'ok';
        text(el.power, v.name);
        text(el.uses, v.max > 1 ? `×${v.uses}` : '');
        text(el.target, t?.name ?? ATTACK.none);
        text(el.kind, t?.kind ?? '—');
        text(el.range, t?.far ?? '—');
        // (none left: when the next is back; on: what it's doing to it, the bar its run)
        text(el.verdict, state === 'empty' ? ATTACK.back(v.clock) : state === 'active' ? (t?.words ?? ATTACK.on) : (t?.words ?? ''));
        text(el.tagName, t?.name ?? '');
        text(el.tagFar, t?.far ?? '');
        text(el.fire, state === 'active' ? (ATTACK.verbs[v.power] ?? ATTACK.fire) : ATTACK.fire);
      }
      if (el.bar) el.bar.style.setProperty('--fill', String(Math.round((v.act ?? 0) * 100) / 100));
      const m = v.mark;
      const markSig = m && m.shown ? `${m.x},${m.y},${m.size}` : 'off';
      if (markSig !== el.markSig && el.mark) {
        el.markSig = markSig;
        el.mark.hidden = markSig === 'off';
        if (m && m.shown) {
          el.mark.style.transform = `translate(${m.x}px, ${m.y}px)`;
          el.mark.style.setProperty('--size', `${m.size}px`);
        }
      }
    },
  };
}
