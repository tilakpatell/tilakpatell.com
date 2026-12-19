// The flight HUD's writer: frame.js's record put into the overlay's markup
// (FlightHud.jsx's FlightOverlay, the classes both maps drew), each frame by
// the map's frame loop. Each value is written only when it has changed,
// numbers compared before any string is made, so a frame that changes
// nothing writes nothing and makes nothing; `writes` counts this frame's.
// A part whose record is null (the arrows, on foot; the altitude or the
// wanted strip a map doesn't fill) is left as it was, but the target's card:
// null there is no target.
//
// The cluster's parts (FlightHud.jsx's, beside the overlay: under its
// parent) are written too: the kit's vitals and arms by the kit's own
// writer (runtime/hud/cluster.js), then, while the cluster shows, the speed,
// the kills and the target's card as the galaxy's cluster wrote them; the
// altitude and the wanted strip as the universe map wrote them; and the
// radar drawn on a tick's points.
//
//   createFlightHud({ distText, draw = drawRadar, clock, layer }) → { place(root, frame), writes }
//     layer: the sight's layer in the scene (sightLayer.js: { place(frame), hide() }), or none: placed with the overlay
//     root: the overlay's .universe-hud element, or null (nothing is written)
//     distText(d): a distance in the map's unit, for the lock, the nav and the card
//     draw(canvas, points, { range, dpr }): the radar's picture (radarDraw.js)
//     clock(): now in ms (performance.now by default), for the quiet HUD's holds
//   pokeHud(root): a fight key pressed (FlightHud.jsx): the guns and powers out for a fight's while
//
// And the quiet HUD's presence (../presence.js): from the record's threats,
// hits, lock and shields, the cluster's root is marked data-fight, data-target
// and data-low each frame (quiet.css shows and hides by them; a world that
// isn't quiet has the marks and nothing reads them); and, from those with the
// systems' least share (the lamps' record) and a missile on you, the fight's
// one state, data-state on the cluster's root and on the overlay, written
// when it changes (no sheet reads it yet: the combat UI's design, §3.2), and
// handed to the scenes (../fightState.js).

import { edgeOf, onScreen } from '../../../lib/combat/flight/targeting.js';
import { createFlightCluster } from '../cluster.js';
import { drawRadar } from './radarDraw.js';
import { speedShown, speedText } from './speedShown.js';
import { AWAY, createPresence } from '../presence.js';
import { setFightState } from '../fightState.js';
import { priced } from '../../../lib/money';
import { approach } from '../../../lib/ease.js';
import { LAMPS, lampOf } from './frame.js';
import { createFightDeck, hasCanvas2d } from './fightDeck.js';

// how fast the pip's halves follow the lead's worth, a second: they breathe, never flick (the design's §3.4)
export const PIP_RATE = 6;

// (when a fight key was last pressed, by the overlay it was pressed over)
const poked = new WeakMap();
const clockNow = () => (typeof performance === 'undefined' ? Date.now() : performance.now());
export const pokeHud = (root, now = clockNow()) => {
  if (root) poked.set(root, now);
};

// the least share of the ship's systems the lamps read (frame.js's LAMPS), or null with none (on foot)
const leastOf = (dm) => {
  if (!dm) return null;
  let least = 1;
  for (let i = 0; i < LAMPS.length; i++) {
    const h = dm[LAMPS[i][0]];
    if (typeof h === 'number' && h < least) least = h;
  }
  return least;
};

// a target's side, said on its card
const SIDE_WORD = { foe: 'Foe', friend: 'Friend', neutral: 'Neutral' };

export function createFlightHud({ distText, draw = drawRadar, clock = clockNow, layer = null }) {
  let els = null;
  const kit = createFlightCluster();
  const presence = createPresence();
  const deck = createFightDeck();
  // (the presence's input, one record)
  const sense = { threats: 0, hit: false, kill: false, lock: false, shields: null, systems: null, missile: false, lost: false };
  let lastPoke = -Infinity;
  const radarOpts = { range: 0, dpr: 1 }; // (the radar's options, one record)
  const edge = { x: 0, y: 0, angle: 0 };
  // (the pip's halves: how closed they are drawn, and when that was last stepped)
  const pip = { q: 1, at: 0, on: false };
  // an element and the last of each thing written to it (a distance, a number
  // with a fraction, in a slot of its own: see dist)
  const box = (el) => (el ? { el, last: {}, d: new Float64Array(1) } : null);
  const read = (r) => {
    const q = (c) => box(r.querySelector(c));
    const all = (c) => [...r.querySelectorAll(c)].map(box);
    const mates = all('.universe-mate');
    for (const m of mates) m.name = box(m.el.firstChild);
    // (the cluster's parts, beside the overlay)
    const map = r.parentElement ?? null;
    const p = (c) => box(map?.querySelector(c) ?? null);
    const cluster = map?.querySelector('.hud-cluster') ?? null;
    const stars = map ? [...map.querySelectorAll('.universe-wanted-stars i')].map(box) : [];
    return {
      root: box(r),
      // (the map's accent, read once a mount: the missile ring's colour in the scene, sightLayer.js)
      accent: typeof getComputedStyle === 'function' ? getComputedStyle(r).getPropertyValue('--hot').trim() : '',
      reticle: q('.universe-reticle'),
      path: q('.universe-flight-path'),
      lock: q('.universe-lock'),
      lockName: q('.universe-lock-name'),
      lockDist: q('.universe-lock-dist'),
      lead: q('.universe-lead'),
      incoming: q('.universe-incoming'),
      arc: q('.universe-hitarc'),
      incomingDist: q('.universe-incoming-dist'),
      warn: q('.universe-warn'),
      nav: q('.universe-nav'),
      navName: q('.universe-nav-name'),
      navDist: q('.universe-nav-dist'),
      mates,
      pod: q('.universe-pod'),
      podName: q('.universe-pod-name'),
      cluster,
      clusterRoot: box(cluster),
      // (the map's own root, beside the cluster and the overlay: the fight's state on it too, for the parts outside both)
      map: box(map),
      speed: p('.fc-speed'),
      speedN: p('.fc-speed-n'),
      kills: p('.fc-kills-n'),
      auto: p('.fc-auto'),
      autoBtn: p('.universe-autofire'),
      lamps: p('.fc-lamps'),
      lamp: map ? [...map.querySelectorAll('.fc-lamp')].map(box) : [],
      lampsWord: p('.fc-lamps-word'),
      target: p('.fc-target'),
      tName: p('.fc-target-name'),
      tDist: p('.fc-target-dist'),
      tHp: p('.fc-target-hp'),
      tSide: p('.fc-target-side'),
      // (the altitude's gauge: not called `alt`, the record's number, which is
      // read beside it in one call's arguments: under one name the engine read
      // the two through one load and made an object of the number each frame)
      gauge: p('.universe-alt'),
      wanted: p('.universe-wanted'),
      wantedWord: p('.universe-wanted-word'),
      wantedBounty: p('.universe-wanted-bounty'),
      stars,
      radar: map?.querySelector('.fc-radar') ?? null,
      fightCanvas: map?.querySelector('.fight-surface') ?? null,
      fightCanvasBox: p('.fight-surface'),
      // (the fight deck writes these two itself: the elements, not the writer's records)
      fightCaution: map?.querySelector('.fight-caution') ?? null,
      fightCautionMark: map?.querySelector('.fight-caution-mark') ?? null,
      fightCautionCasing: map?.querySelector('.fight-caution-mark .fight-casing') ?? null,
      fightCautionLine: map?.querySelector('.fight-caution-mark .fight-line') ?? null,
      fightCautionWord: map?.querySelector('.fight-caution-word') ?? null,
      fightPowerCaps: map?.querySelector('.fight-power-caps') ?? null,
      fightPowerMeta: map?.querySelector('.fight-power-meta') ?? null,
      fightArcMeta: map?.querySelector('.fight-arc-meta') ?? null,
      powersEl: map?.querySelector('.hud-powers') ?? null,
      fightActive: false,
    };
  };
  const hud = { writes: 0, place };
  // (the ship's parts of the cluster go on foot and come back as new ones: a
  // part the record has for them that's missing or gone from the page, and
  // they're all looked for again)
  const lost = (b) => !b || b.el.isConnected === false;
  const gone = (e, f) =>
    (f.speed && (lost(e.speed) || lost(e.speedN))) ||
    (f.radar && (!e.radar || e.radar.isConnected === false)) ||
    (e.fightCanvas && e.fightCanvas.isConnected === false);
  // (each write goes through here: skipped when it's what's there)
  const same = (b, key, v) => {
    if (b.last[key] === v) return true;
    b.last[key] = v;
    hud.writes++;
    return false;
  };
  const flag = (b, name, on) => {
    if (b && !same(b, name, on)) b.el.toggleAttribute(name, on);
  };
  const attr = (b, name, v) => {
    if (b && !same(b, name, v)) b.el.setAttribute(name, v);
  };
  const text = (b, s) => {
    if (b && !same(b, 'text', s)) b.el.textContent = s;
  };
  // (no number with a fraction is handed to a call here, nor kept among the
  // `last` values, which are many kinds of object: the engine makes each such
  // number an object of its own, a frame's worth each frame. A record goes on
  // whole, or its place in whole tenths of a pixel, and a distance is kept in
  // a number slot)
  // a record's distance (`dist`, or its own words, `text`): the number
  // compared first, the words made only when it's new
  // (the lock's tag and the target's card say the same range: its words made once for the two)
  const made = { d: new Float64Array(1), s: '' };
  made.d[0] = NaN;
  const dist = (b, rec) => {
    if (!b) return;
    const words = rec.text ?? null;
    if (words !== null) {
      b.d[0] = NaN; // (a number after the words is written again)
      return text(b, words);
    }
    if (b.d[0] === rec.dist) return;
    b.d[0] = rec.dist;
    if (made.d[0] !== rec.dist) {
      made.d[0] = rec.dist;
      made.s = distText(rec.dist);
    }
    text(b, made.s);
  };
  // a part at a point, in tenths of a pixel (whole numbers)
  const tenths = (v) => Math.round(v * 10);
  const move = (b, kx, ky) => {
    if (b.last.kx === kx && b.last.ky === ky) return;
    b.last.kx = kx;
    b.last.ky = ky;
    hud.writes++;
    b.el.style.transform = `translate3d(${(kx / 10).toFixed(1)}px, ${(ky / 10).toFixed(1)}px, 0)`;
  };
  const prop = (b, name, k, write) => {
    if (b.last[name] === k) return;
    b.last[name] = k;
    hud.writes++;
    b.el.style.setProperty(name, write(k));
  };
  // a number, compared as written: k a whole number standing for what's shown
  const put = (b, key, k, write) => {
    if (b && !same(b, key, k)) write(b.el, k);
  };
  const str = (el, k) => (el.textContent = String(k));
  // (k: the speed's tenths, or below nothing the speed set's, -1 - k, while the touch stick moves it)
  const spd = (el, k) => (el.textContent = speedText(k));
  // (k: a system's place in LAMPS × 1000 and its share in hundredths: its word and what it has left)
  const lampWord = (el, k) => (el.textContent = k < 0 ? '' : `${LAMPS[Math.floor(k / 1000)][1]} ${k % 1000}%`);
  const bounty = (el, k) => (el.textContent = k ? priced(k) : ''); // (in the ship's money: lib/money.js)
  const fiftieths = (el, k) => el.style.setProperty('--v', String(k / 50));
  const setMark = (el, k) => el.style.setProperty('--set', String(k / 50));
  const px = (k) => `${k}px`;
  const rad = (k) => `${(k / 1000).toFixed(3)}rad`;
  const share = (k) => (k / 1000).toFixed(3);
  const hundredths = (k) => (k / 100).toFixed(2);
  // a bracket at its point when that's in view, else an arrow at the edge of
  // the open area pointing the way (`sized`: the lock's and the way's, which
  // have a size, `p.r` in px; read only from those, so its load meets only
  // records that have one)
  const mark = (b, p, rect, sized) => {
    const off = !onScreen(p, rect);
    if (off) {
      edgeOf(p, rect, 28, edge);
      prop(b, '--a', Math.round(edge.angle * 1000), rad);
    }
    if (off) move(b, tenths(edge.x), tenths(edge.y));
    else move(b, tenths(p.x), tenths(p.y));
    flag(b, 'data-off', off);
    if (sized && p.r) prop(b, '--r', Math.round(p.r), px);
  };

  const LOW = 48; // (px from the open area's foot: an arrow this low has its range above it)
  function place(r, f) {
    hud.writes = 0;
    if (!r) {
      layer?.hide(); // (no overlay, none in the scene either)
      deck.hide(els);
      return;
    }
    if (!els || els.root.el !== r || gone(els, f)) els = read(r);
    flag(els.root, 'data-static', f.static);
    const { reticle, lock, lead, nav } = f;
    const e = els;
    const st = placePresence(e, r, f);
    if (e.reticle) {
      flag(e.reticle, 'data-on', reticle.on);
      if (reticle.on) {
        move(e.reticle, tenths(reticle.x), tenths(reticle.y));
        flag(e.reticle, 'data-hot', reticle.hot);
        flag(e.reticle, 'data-hit', reticle.hit);
        flag(e.reticle, 'data-kill', reticle.kill);
        flag(e.reticle, 'data-crit', reticle.crit);
      }
    }
    if (e.path) {
      flag(e.path, 'data-on', f.path.on);
      if (f.path.on) {
        move(e.path, tenths(f.path.x), tenths(f.path.y));
        flag(e.path, 'data-danger', f.path.danger);
      }
    }
    if (e.lock) {
      flag(e.lock, 'data-on', lock.on);
      if (lock.on) {
        mark(e.lock, lock, f.rect, true);
        // (its tag on the side with room: left of the mark in the right of the view; the mark itself says nothing of a
        // shot that will land: the reticle alone does)
        flag(e.lock, 'data-left', Boolean(f.rect) && lock.x > f.rect.x + f.rect.w * 0.72);
        // (off the screen, its tag kept on it: set in from a side edge, and over the arrow by the foot)
        const out = Boolean(f.rect) && !onScreen(lock, f.rect);
        flag(e.lock, 'data-east', out && edge.x > f.rect.x + f.rect.w * 0.8);
        flag(e.lock, 'data-west', out && edge.x < f.rect.x + f.rect.w * 0.2);
        flag(e.lock, 'data-south', out && edge.y > f.rect.y + f.rect.h - LOW);
        // (its side by the bracket's shape as well as its colour: flight.css)
        flag(e.lock, 'data-friend', lock.side === 'friend');
        flag(e.lock, 'data-neutral', lock.side === 'neutral');
        // (the missile lock's ring: filling as it acquires, whole and bright once locked: flight.css)
        flag(e.lock, 'data-acquiring', lock.missile === 'acquiring');
        flag(e.lock, 'data-missile', lock.missile === 'locked');
        if (lock.missile !== 'none') prop(e.lock, '--acq', Math.round(lock.acq * 1000), share);
        text(e.lockName, lock.name);
        dist(e.lockDist, lock);
        if (lock.tough !== null) {
          flag(e.lock, 'data-tough', lock.tough);
          if (lock.tough) prop(e.lock, '--hp', Math.round(lock.hp * 1000), share);
        }
      }
    }
    // where a hit came from (lane 2, slice 7): skipped while fightDeck draws the single-canvas hit ring
    if (e.arc) {
      const arcOn = !e.fightActive && f.arc.on;
      flag(e.arc, 'data-on', arcOn);
      if (arcOn) {
        if (reticle.on) move(e.arc, tenths(reticle.x), tenths(reticle.y));
        prop(e.arc, '--a', Math.round(f.arc.angle * 1000), rad);
      }
    }
    // a missile on you (lane 2, slice 6): its mark, or an arrow at the edge, and the warning with what to do about it
    const inc = f.incoming;
    if (e.incoming) {
      flag(e.incoming, 'data-on', inc.on);
      if (inc.on) {
        mark(e.incoming, inc, f.rect, false);
        dist(e.incomingDist, inc);
        // (an arrow by the bottom edge has its range above it, not cut off below: flight.css)
        flag(e.incoming, 'data-low', !onScreen(inc, f.rect) && edge.y > f.rect.y + f.rect.h - LOW);
      }
    }
    if (e.warn) {
      const warnOn = !e.fightActive && (inc.on || inc.shaken);
      flag(e.warn, 'data-on', warnOn);
      // (under the reticle, wherever the map has it: the galaxy's sits high; flight.css puts it a little below)
      if (warnOn) {
        const c = reticle.on ? reticle : f.rect ? { x: f.rect.x + f.rect.w / 2, y: f.rect.y + f.rect.h / 2 } : null;
        if (c) move(e.warn, tenths(c.x), tenths(c.y));
        flag(e.warn, 'data-shaken', inc.shaken); // (its words: shaken off, in its place a moment)
      }
    }
    // (what is after you and off the screen has no arrow of its own: the sight takes it when nothing is ahead, so the
    // pick's one arrow points at it, and a hit's arc and the radar say the rest. The record's count still feeds the
    // quiet HUD's presence, below)
    if (f.mates) {
      for (let i = 0; i < e.mates.length; i++) {
        const on = i < f.mates.n;
        flag(e.mates[i], 'data-on', on);
        if (on) {
          text(e.mates[i].name, f.mates.at[i].name);
          mark(e.mates[i], f.mates.at[i], f.rect, false);
        }
      }
    }
    if (e.pod && f.pod) {
      flag(e.pod, 'data-on', f.pod.on);
      if (f.pod.on) {
        text(e.podName, f.pod.name);
        flag(e.pod, 'data-hush', Boolean(f.pod.hush));
        mark(e.pod, f.pod, f.rect, false);
        // (at the edge, its name, longer than a callsign, kept on the screen: set in from the side the arrow's on)
        const off = !onScreen(f.pod, f.rect);
        flag(e.pod, 'data-right', off && Boolean(f.rect) && edge.x > f.rect.x + f.rect.w / 2);
        flag(e.pod, 'data-left', off && Boolean(f.rect) && edge.x <= f.rect.x + f.rect.w / 2);
      }
    }
    if (e.lead) {
      flag(e.lead, 'data-on', lead.on);
      if (lead.on) {
        // (its place is the rules' lead, to the tenth of a pixel, never eased: a pip that lags is a pip that lies. Its
        // halves close as the rules trust it: eased, so they breathe; set at once as it comes on or with motion reduced)
        move(e.lead, tenths(lead.x), tenths(lead.y));
        const now = clock();
        pip.q = pip.on && !lead.cut ? approach(pip.q, lead.q, PIP_RATE, Math.min(0.1, Math.max(0, (now - pip.at) / 1000))) : lead.q;
        pip.at = now;
        prop(e.lead, '--q', Math.round(pip.q * 100), hundredths);
        lead.eased = pip.q; // (the pip's halves as drawn, for the scene's: sightLayer.js)
      }
      pip.on = lead.on;
    }
    if (e.nav) {
      flag(e.nav, 'data-on', nav.on);
      if (nav.on) {
        mark(e.nav, nav, f.rect, true);
        flag(e.nav, 'data-way', nav.way);
        flag(e.nav, 'data-hush', Boolean(nav.hush)); // (one tag at the sight: frame.js's hushTags; flight.css hides its tag)
        text(e.navName, nav.name);
        dist(e.navDist, nav);
      }
    }
    placeCluster(e, f);
    if (st && e.fightCanvas && hasCanvas2d(e.fightCanvas)) {
      flag(e.fightCanvasBox, 'data-on', f.on !== false && st.state !== 'calm' && st.state !== 'down');
      hud.writes += deck.update(e, f, st.state, clock());
    }
    // the sight's layer in the scene (sightLayer.js), placed once the overlay's record is whole (the pip's halves eased
    // above), and the overlay told which of its marks it draws, so the sheet puts those away
    if (layer) {
      f.accent = e.accent;
      layer.place(f);
    }
    flag(e.root, 'data-layered', f.layered);
    flag(e.root, 'data-pip-layered', f.pipLayered);
    flag(e.root, 'data-ring-layered', f.ringLayered);
    flag(e.root, 'data-reticle-layered', f.reticleLayered);
  }

  // what the quiet HUD has out (presence.js), on the cluster's root
  function placePresence(e, r, f) {
    const c = e.clusterRoot;
    if (!c) return null;
    const now = clock();
    const p = poked.get(r);
    if (p !== undefined && p !== lastPoke) {
      lastPoke = p;
      presence.poke(p);
    }
    const v = f.cluster?.vitals ?? null;
    sense.threats = f.threats ? f.threats.n : 0;
    sense.hit = Boolean(f.reticle.hit);
    sense.kill = Boolean(f.reticle.kill);
    sense.lock = Boolean(f.lock.on);
    sense.shields = v && v.max > 0 ? v.value / v.max : null;
    sense.systems = leastOf(f.damage);
    sense.missile = Boolean(f.incoming?.on);
    sense.lost = Boolean(f.lost); // (your ship lost, the scene's word through the record: down)
    const st = presence.step(now, sense);
    flag(c, 'data-fight', st.fight);
    flag(c, 'data-target', st.target);
    flag(c, 'data-low', st.low);
    attr(c, 'data-state', st.state);
    attr(e.root, 'data-state', st.state);
    if (e.map && e.map.el !== c.el) {
      attr(e.map, 'data-state', st.state);
      flag(e.map, 'data-fight', st.fight);
    }
    // (and what gives way in it, presence's AWAY: the sheet hides a part by its name there, never by a state: giveway.css)
    if (e.map) attr(e.map, 'data-away', AWAY[st.state] ?? '');
    const kitOn = hasCanvas2d(e.fightCanvas) && st.state !== 'calm';
    e.fightActive = kitOn;
    flag(e.root, 'data-fight-kit', kitOn);
    if (e.map) flag(e.map, 'data-fight-kit', kitOn);
    setFightState(st.state); // (for the scenes: the film's vignette while critical, ../fightState.js)
    return st;
  }

  // the parts round the overlay
  function placeCluster(e, f) {
    const c = e.cluster?.classList;
    const quietFlying = Boolean(c && c.contains('fc-quiet') && !c.contains('fc-foot'));
    const hiddenByKit = e.fightActive && quietFlying;
    if (f.cluster) kit.place(e.cluster, f.cluster);
    if (f.cluster?.on) {
      const sp = f.speed;
      if (sp && !hiddenByKit) {
        // (the bar, the throttle set's mark when Set it sets it, and the figure: SET while a touch stick moves it; speedShown.js, every map's)
        const { fill, boost, set, nudge, n } = speedShown(sp);
        put(e.speed, 'sp', fill, fiftieths);
        flag(e.speed, 'data-boost', boost);
        flag(e.speed, 'data-set', set >= 0);
        if (set >= 0) put(e.speed, 'set', set, setMark);
        flag(e.speed, 'data-nudge', nudge);
        put(e.speedN, 'spn', n, spd);
      }
      if (!hiddenByKit && f.kills !== null && f.kills !== undefined) put(e.kills, 'kills', f.kills, str);
      flag(e.auto, 'data-on', Boolean(f.autoFire)); // (assisted fire on: the AUTO lamp, in the sight's amber)
      attr(e.autoBtn, 'aria-pressed', f.autoFire ? 'true' : 'false'); // (and the touch Auto button's)
      // the four systems' lamps: skipped while fightDeck renders the single-canvas hull plot
      const dm = f.damage;
      if (dm && e.lamps && !hiddenByKit) {
        let hurt = false;
        let worst = -1;
        let least = 1;
        for (let i = 0; i < e.lamp.length && i < LAMPS.length; i++) {
          const h = dm[LAMPS[i][0]];
          const level = lampOf(h);
          flag(e.lamp[i], 'data-amber', level === 1);
          flag(e.lamp[i], 'data-red', level === 2);
          if (h < 1) hurt = true;
          if (level > 0 && h < least) {
            least = h;
            worst = i;
          }
        }
        flag(e.lamps, 'data-on', hurt);
        put(e.lampsWord, 'word', worst < 0 ? -1 : worst * 1000 + Math.max(0, Math.round(least * 100)), lampWord);
      }
      // (the target's card, but while the quiet HUD hides it, quiet.css: nothing written to what isn't shown; written
      // whole again once it shows, since what was skipped was never marked written)
      const t = quietFlying ? undefined : f.target;
      if (t !== undefined) flag(e.target, 'data-on', Boolean(t));
      if (t) {
        text(e.tName, t.name);
        dist(e.tDist, t);
        flag(e.tHp, 'data-on', t.tough);
        if (t.tough) put(e.tHp, 'thp', Math.round(t.hp * 50), fiftieths);
        // (its side, the law's own as Law, and after you or not: lane 2, slice 3)
        text(e.tSide, t.law ? 'Law' : (SIDE_WORD[t.side] ?? SIDE_WORD.foe));
        flag(e.target, 'data-friend', t.side === 'friend');
        flag(e.target, 'data-neutral', t.side === 'neutral');
        flag(e.target, 'data-on-you', Boolean(t.onYou));
      }
    }
    const a = f.alt;
    if (a && e.gauge) {
      flag(e.gauge, 'data-on', a.on);
      if (a.on) {
        prop(e.gauge, '--alt', Math.round(a.alt * 1000), share);
        flag(e.gauge, 'data-moving', a.moving);
      }
    }
    const w = f.wanted;
    if (w && e.wanted) {
      flag(e.wanted, 'data-on', w.on);
      flag(e.wanted, 'data-search', w.search);
      for (let i = 0; i < e.stars.length; i++) flag(e.stars[i], 'data-lit', i < w.stars);
      text(e.wantedWord, w.word);
      put(e.wantedBounty, 'bounty', w.bounty, bounty);
    }
    const rd = f.radar;
    if (rd && e.radar && !e.fightActive) {
      radarOpts.range = rd.range;
      radarOpts.dpr = rd.dpr;
      draw(e.radar, rd.points, radarOpts);
      hud.writes++;
    }
  }
  return hud;
}

