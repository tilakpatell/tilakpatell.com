// The live flight adapter for the single-canvas fight instrument kit (src/runtime/hud/fight/): it reads presence.js's
// one state, frame.js's read-only record, the map's skin (data-ship / data-hud-skin) and the power tiles' inline DOM
// state, and drives one surface.js canvas (plot, powers, hit ring, throttle arc at ≤ 20 Hz on change), one cased
// caution line (caution.js) and up to three teaching key caps read from src/lib/input/caps.js. Zero React commits,
// zero forced layout inside a frame (size and touch come only from ResizeObserver via resizeFightSurface).
import { lookOf } from '../fight/look.js';
import { createSurface, SURFACE } from '../fight/surface.js';
import { plotOf } from '../fight/plot.js';
import { powersOf } from '../fight/powers.js';
import { hitRingOf, throttleOf } from '../fight/meter.js';
import { cautionOf } from '../fight/caution.js';
import { GLYPHS } from '../fight/glyphs.js';
import { touchArcOf } from '../fight/touchArc.js';
import { shows } from '../presence.js';
import { distText, hudZoom, LAMPS, lampOf } from './frame.js';
import { speedShown, speedText } from './speedShown.js';
import { dressPlotStrokes, hitConfirmStrokes, rightFlankStrokes, sightArcStrokes, threatChevronStrokes } from './fightGeometry.js';
import { capOf } from '../../../lib/input/caps.js';
import { padInUse } from '../../../lib/padInUse';

const SVG_NS = 'http://www.w3.org/2000/svg';
const HIT_RING_LIFE = 1.5; // (seconds the faint shields share lingers after a hit: design §4.2)
const THROTTLE_LIFE = 2; // (seconds the throttle arc lingers after a speed change or boost: design §4.8)
const POWER_ACTIONS = Object.freeze({ primary: 'power', ultimate: 'ultimate', planet: 'planetPower' });
const POWER_SLOTS = Object.freeze(['primary', 'ultimate', 'planet']);
const PLANET_GLYPHS = Object.freeze({ lift: 'p-orbital', payload: 'p-ground', vaporiser: 'p-orbital', magnet: 'p-magnets' });
const PLOT_MARGIN_X = 52; // (units: clears the 44 u disc plus casing)
const POWERS_MARGIN_X = 76; // (units: clears three 46 u-pitched power rings)
const FLANK_DOWN = 0.86; // (first amendment §3.1)
const SEAT_DOWN = 0.66; // (first amendment §4.9: clear of the cockpit's own dash)
const FLANK_SPAN = 0.53; // (middle ± 0.53 of viewport height)

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// (size, touch flag and pixel ratio stored once on ResizeObserver / mount, never measured inside a frame)
const surfaceMeta = new WeakMap();
export function resizeFightSurface(canvas, meta) {
  if (!canvas || !meta) return;
  const prev = surfaceMeta.get(canvas);
  surfaceMeta.set(canvas, {
    width: meta.width || 0,
    height: meta.height || 0,
    touch: Boolean(meta.touch),
    ratio: meta.ratio || 1,
    rev: (prev?.rev ?? 0) + 1,
  });
}
export function disposeFightSurface(canvas) {
  if (canvas) surfaceMeta.delete(canvas);
}

// (one MutationObserver on <html> for skin attribute changes: avoids getComputedStyle or attribute scans each frame)
let skinEpoch = 0;
let watchingSkin = false;
const watchSkin = () => {
  if (watchingSkin) return;
  watchingSkin = true;
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
    new MutationObserver(() => skinEpoch++).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-hud-skin'],
    });
  }
};

// translates any stroke from fight/plot.js, powers.js or meter.js by [dx, dy] in sight units
export function shiftStrokes(list, dx, dy) {
  if (!dx && !dy) return list;
  const shiftPt = ([x, y]) => [x + dx, y + dy];
  return list.map((s) => {
    if (s.run) return { ...s, run: s.run.map(shiftPt) };
    if (s.runs) return { ...s, runs: s.runs.map((r) => r.map(shiftPt)) };
    if (s.arc) return { ...s, arc: [s.arc[0] + dx, s.arc[1] + dy, s.arc[2], s.arc[3], s.arc[4]] };
    if (s.ellipse) return { ...s, ellipse: [s.ellipse[0] + dx, s.ellipse[1] + dy, s.ellipse[2], s.ellipse[3]] };
    if (s.dot) return { ...s, dot: [s.dot[0] + dx, s.dot[1] + dy, s.dot[2]] };
    if (s.glyph) return { ...s, at: [s.at[0] + dx, s.at[1] + dy] };
    return s;
  });
}

// where the two flanks sit (first amendment §3.1, §4.9; second amendment §4.12)
export function flankPlaces({ width, height, scale = 1, touch = false, seat = false }) {
  if (touch) {
    const arc = touchArcOf('flight', { width, height, scale });
    return { plot: arc.plot, powers: null };
  }
  const down = (seat ? SEAT_DOWN : FLANK_DOWN) * height;
  const span = FLANK_SPAN * height;
  const minPlot = Math.min(width / 2, PLOT_MARGIN_X * scale);
  const minPowers = Math.min(width / 2, POWERS_MARGIN_X * scale);
  return {
    plot: [clamp(width / 2 - span, minPlot, width - minPlot), down],
    powers: [clamp(width / 2 + span, minPowers, width - minPowers), down],
  };
}

// radar.js points ({ x right, y ahead, kind }) → plotOf contacts ({ b degrees clockwise from ahead, r 0..1, side })
export function radarPointsToContacts(points, n = points?.n ?? points?.length ?? 0) {
  const out = [];
  if (!points) return out;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (!p || p.kind === 'goal' || p.kind === 'pickup') continue;
    const c = {
      b: (Math.atan2(p.x, p.y) * 180) / Math.PI,
      r: clamp(Math.hypot(p.x, p.y), 0, 1),
      side: p.kind === 'ally' ? 'friend' : p.kind === 'neutral' ? 'neutral' : 'foe',
    };
    if (p.up) c.up = p.up;
    out.push(c);
  }
  return out;
}

const glyphForPower = (id) => {
  if (!id) return null;
  const key = `p-${id}`;
  if (GLYPHS[key]) return key;
  return PLANET_GLYPHS[id] ?? null;
};

// Cache power-slot DOM refs once per powers container so steady combat frames do zero querySelector walks.
const powerSlotNodes = new WeakMap();
const resolvePowerSlots = (powersEl) => {
  const cached = powerSlotNodes.get(powersEl);
  if (cached && cached.every((r) => r.el.isConnected !== false)) return cached;
  const rows = [];
  for (const slot of POWER_SLOTS) {
    const el = powersEl.querySelector(`[data-slot="${slot}"]`);
    if (!el) continue;
    rows.push({ slot, el, reasonEl: el.querySelector?.('.hud-power-state') ?? null });
  }
  powerSlotNodes.set(powersEl, rows);
  return rows;
};

// reads inline DOM state written by powerTiles.js / cataclysm/tile.js without forcing style or layout
export function readPowerSlots(powersEl) {
  if (!powersEl || typeof powersEl.querySelector !== 'function') return [];
  const rows = resolvePowerSlots(powersEl);
  const out = [];
  for (let i = 0; i < rows.length; i++) {
    const { slot, el, reasonEl } = rows[i];
    const id = el.dataset?.power ?? el.getAttribute?.('data-power') ?? null;
    const glyph = glyphForPower(id);
    if (!glyph) continue;
    const phase = el.dataset?.phase ?? el.getAttribute?.('data-phase') ?? 'ready';
    const rawK = parseFloat(el.style?.getPropertyValue?.('--k') ?? '');
    const k = Number.isFinite(rawK) ? clamp(rawK, 0, 1) : 0;
    const state = phase === 'active' ? 'on' : phase === 'ready' ? 'ready' : 'cool';
    const charge = phase === 'ready' ? 1 : 1 - k;
    const denied = Boolean(el.hasAttribute?.('data-denied'));
    const stateText = reasonEl?.textContent?.trim() ?? '';
    const reason = denied ? (stateText || 'Not ready') : '';
    // Compact tabular timer readout while cooling or active (e.g. "6s"), empty when ready
    const timer = !denied && state !== 'ready' && /\d/.test(stateText) ? stateText : '';
    out.push({ slot, id: `${slot}:${id}`, action: POWER_ACTIONS[slot], glyph, state, charge, denied, reason, timer });
  }
  return out;
}

const makeSvg = (doc, tag, attrs) => {
  const n = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

// (the caution's mark is an <svg>, which has no `hidden` property: the attribute is what shows and hides it)
const showMark = (el, on) => {
  el.hidden = !on;
  el.toggleAttribute?.('hidden', !on);
};

const drawCautionShape = (markEl, casingEl, lineEl, shape, role) => {
  if (!markEl || !casingEl || !lineEl) return;
  if (!shape || !GLYPHS[shape]) {
    showMark(markEl, false);
    markEl.removeAttribute?.('data-role');
    return;
  }
  const doc = markEl.ownerDocument ?? document;
  casingEl.replaceChildren();
  lineEl.replaceChildren();
  for (const it of GLYPHS[shape]) {
    if (it.c) {
      const attrs = { cx: it.c[0], cy: it.c[1], r: it.c[2] };
      casingEl.appendChild(makeSvg(doc, 'circle', attrs));
      lineEl.appendChild(makeSvg(doc, 'circle', it.dot ? { ...attrs, class: 'fight-dot' } : attrs));
    } else if (it.d) {
      casingEl.appendChild(makeSvg(doc, 'path', { d: it.d }));
      lineEl.appendChild(makeSvg(doc, 'path', { d: it.d }));
    }
  }
  markEl.setAttribute('data-role', role || 'ink');
  showMark(markEl, true);
};

// whether a canvas can actually paint 2D (unit/scenario tests pass bare stand-in objects)
export const hasCanvas2d = (canvas) => Boolean(canvas && typeof canvas.getContext === 'function');

export function createFightDeck({ surfaceFactory = createSurface, isPad = padInUse } = {}) {
  let canvas = null;
  let surface = null;
  let lastRev = -1;
  let lastRatio = -1;
  let lastSkinEpoch = -1;
  let lastSkin = null;
  let lastU = 0;
  let look = null;
  let lastPaintedAt = -Infinity;
  let cleared = true;

  // cached radar contacts between radar ticks (frame.radar is null between ticks)
  let contacts = [];

  // edge-triggered fight state
  let hitAngleWas = NaN;
  let hitOnWas = false;
  let hitStartAt = -Infinity;
  let hitConfirmKind = null;
  let hitConfirmUntil = -Infinity;
  let speedWas = NaN;
  let boostWas = false;
  let throttleUntil = -Infinity;
  const sysWas = new Int8Array(LAMPS.length);
  let sysReady = false;
  let armsWas = '';
  let incomingWas = false;
  let shakenWas = false;
  let shieldsZeroWas = false;
  let subLockedWas = false;
  let subLockedWord = '';

  // power usage & refusal tracking
  const powerUses = {};
  const powerPhaseWas = {};
  const powerDeniedWas = {};
  const powerRefusedAt = {};
  let handWas = null;
  let handChangedAt = -Infinity;

  // caution queue (kept small by pruning expired non-holding entries in place)
  let asks = [];

  // DOM dirty caches
  let cautionKey = '';
  let cautionPosKey = '';
  let cautionOn = false;
  const capCache = ['', '', ''];
  const metaCache = ['', '', '', ''];
  const arcMetaCache = ['', '', '', ''];

  const resetEdge = () => {
    contacts = [];
    hitAngleWas = NaN;
    hitOnWas = false;
    hitStartAt = -Infinity;
    hitConfirmKind = null;
    hitConfirmUntil = -Infinity;
    speedWas = NaN;
    boostWas = false;
    throttleUntil = -Infinity;
    sysWas.fill(0);
    sysReady = false;
    armsWas = '';
    incomingWas = false;
    shakenWas = false;
    shieldsZeroWas = false;
    subLockedWas = false;
    subLockedWord = '';
    asks = [];
    cautionKey = '';
    cautionPosKey = '';
    cautionOn = false;
    capCache.fill('');
    metaCache.fill('');
    arcMetaCache.fill('');
  };

  const setHoldAsk = (kind, on, words, nowS) => {
    let idx = -1;
    for (let i = 0; i < asks.length; i++) {
      if (asks[i].kind === kind && asks[i].holds !== undefined) {
        idx = i;
        break;
      }
    }
    if (on) {
      if (idx === -1) asks.push({ kind, at: nowS, words, holds: true });
      else {
        asks[idx].holds = true;
        asks[idx].words = words;
      }
    } else if (idx !== -1) {
      asks.splice(idx, 1);
    }
  };

  const pruneAsks = (nowS) => {
    for (let i = asks.length - 1; i >= 0; i--) {
      const a = asks[i];
      if (!a.holds && nowS - a.at >= 5) asks.splice(i, 1);
    }
  };

  const hideCaps = (capsEl) => {
    let writes = 0;
    const nodes = capsEl?.children;
    if (!nodes) return 0;
    for (let i = 0; i < nodes.length; i++) {
      if (capCache[i] !== '') {
        capCache[i] = '';
        nodes[i].hidden = true;
        writes++;
      }
    }
    return writes;
  };

  const hideMeta = (metaEl) => {
    let writes = 0;
    const nodes = metaEl?.children;
    if (!nodes) return 0;
    for (let i = 0; i < nodes.length; i++) {
      if (metaCache[i] !== '') {
        metaCache[i] = '';
        nodes[i].hidden = true;
        writes++;
      }
    }
    return writes;
  };

  const hideArcMeta = (arcEl) => {
    let writes = 0;
    const nodes = arcEl?.children;
    if (!nodes) return 0;
    for (let i = 0; i < nodes.length; i++) {
      if (arcMetaCache[i] !== '') {
        arcMetaCache[i] = '';
        nodes[i].hidden = true;
        writes++;
      }
    }
    return writes;
  };

  const hideCaution = (els) => {
    let writes = 0;
    if (cautionOn && els.fightCaution) {
      cautionOn = false;
      els.fightCaution.toggleAttribute('data-on', false);
      els.fightCaution.hidden = true;
      writes++;
    }
    if (cautionKey !== '') {
      cautionKey = '';
      if (els.fightCautionMark) showMark(els.fightCautionMark, false);
      if (els.fightCautionWord) els.fightCautionWord.textContent = '';
      writes++;
    }
    return writes;
  };

  const readSkin = (els) => {
    watchSkin();
    const mapSkin = els.map?.el?.dataset?.ship || null;
    if (mapSkin) return mapSkin;
    if (lastSkinEpoch !== skinEpoch) {
      lastSkinEpoch = skinEpoch;
      lastSkin = els.root?.el?.ownerDocument?.documentElement?.dataset?.hudSkin || null;
    }
    return lastSkin;
  };

  const hide = (els) => {
    let writes = 0;
    if (surface && !cleared) {
      surface.draw([], look ?? lookOf({}), { at: [0, 0], now: Math.max(0, lastPaintedAt + 1 / SURFACE.hz) });
      cleared = true;
    }
    if (els) {
      writes += hideCaution(els);
      writes += hideCaps(els.fightPowerCaps);
      writes += hideMeta(els.fightPowerMeta);
      writes += hideArcMeta(els.fightArcMeta);
    }
    return writes;
  };

  return {
    hide,
    reset() {
      resetEdge();
      surface = null;
      canvas = null;
      lastRev = -1;
      lastRatio = -1;
      lastU = 0;
      look = null;
      lastPaintedAt = -Infinity;
      cleared = true;
    },
    update(els, f, state, nowMs) {
      const c = els?.fightCanvas;
      if (!hasCanvas2d(c)) return 0;

      // radar.js reuses and mutates the same points array in place on each tick (frame.radar is null between ticks)
      if (f.radar?.points) {
        contacts = radarPointsToContacts(f.radar.points, f.radar.points.n);
      }

      const meta = surfaceMeta.get(c);
      if (!meta || !meta.width || !meta.height) return 0;

      if (c !== canvas || meta.ratio !== lastRatio) {
        canvas = c;
        lastRatio = meta.ratio;
        surface = surfaceFactory(c, { ratio: meta.ratio });
        lastRev = -1;
        cleared = true;
      }
      if (meta.rev !== lastRev) {
        lastRev = meta.rev;
        surface.resize();
        cleared = true;
      }

      const nowS = nowMs / 1000;
      const active = f.on !== false && state !== 'calm' && state !== 'down';
      if (!active) {
        let writes = 0;
        if (!cleared && nowS - lastPaintedAt >= 1 / SURFACE.hz) {
          if (surface.draw([], look ?? lookOf({}), { at: [0, 0], now: nowS })) {
            lastPaintedAt = nowS;
            cleared = true;
          }
        }
        writes += hideCaution(els);
        writes += hideCaps(els.fightPowerCaps);
        writes += hideMeta(els.fightPowerMeta);
        writes += hideArcMeta(els.fightArcMeta);
        if (state === 'down' || f.on === false) {
          hitOnWas = false;
          incomingWas = false;
          shieldsZeroWas = false;
          asks = [];
        }
        return writes;
      }

      let writes = 0;
      const zoom = hudZoom(meta.width, meta.height);
      const u = zoom * (meta.touch ? 1.25 : 1);
      const skin = readSkin(els);
      if (!look || skin !== lastSkin || u !== lastU) {
        lastSkin = skin;
        lastU = u;
        look = lookOf({ skin, scale: u });
      }

      const hand = meta.touch ? 'touch' : isPad() ? 'pad' : 'keys';
      if (handWas !== null && handWas !== hand) handChangedAt = nowS;
      handWas = hand;

      const v = f.cluster?.vitals ?? null;
      const shields = v && v.max > 0 ? clamp(v.value / v.max, 0, 1) : 1;

      // hit ring edge tracking
      const hitOn = Boolean(f.arc?.on);
      if (hitOn && (!hitOnWas || Math.abs((f.arc.angle ?? 0) - hitAngleWas) > 0.05)) {
        hitStartAt = nowS;
        hitAngleWas = f.arc.angle ?? 0;
      }
      hitOnWas = hitOn;

      // Latch reticle hit/crit/kill confirmation ticks on the 20 Hz surface so 1-frame hits are crisply felt
      if (f.reticle?.kill) {
        hitConfirmKind = 'kill';
        hitConfirmUntil = nowS + 0.24;
      } else if (f.reticle?.crit && (hitConfirmKind !== 'kill' || nowS >= hitConfirmUntil)) {
        hitConfirmKind = 'crit';
        hitConfirmUntil = nowS + 0.18;
      } else if (f.reticle?.hit && (hitConfirmKind == null || hitConfirmKind === 'hit' || nowS >= hitConfirmUntil)) {
        hitConfirmKind = 'hit';
        hitConfirmUntil = nowS + 0.14;
      } else if (hitConfirmKind && nowS >= hitConfirmUntil) {
        hitConfirmKind = null;
      }

      // throttle edge tracking (shown only while changing, boosting, or 2 s after)
      const sp = f.speed;
      if (sp && sp.top > 0) {
        const boosting = Boolean(sp.boosting);
        if (!Number.isNaN(speedWas) && (Math.abs(sp.v - speedWas) > 0.05 || boosting !== boostWas)) {
          throttleUntil = nowS + THROTTLE_LIFE;
        } else if (boosting) {
          throttleUntil = nowS + THROTTLE_LIFE;
        }
        speedWas = sp.v;
        boostWas = boosting;
      }

      // system hurt/out cautions
      if (f.damage) {
        for (let i = 0; i < LAMPS.length; i++) {
          const h = f.damage[LAMPS[i][0]];
          const lvl = typeof h === 'number' ? lampOf(h) : 0;
          if (sysReady && lvl > sysWas[i]) {
            asks.push({ kind: 'system', at: nowS, words: `${LAMPS[i][1]} ${lvl === 2 ? 'out' : 'hit'}` });
          }
          sysWas[i] = lvl;
        }
        sysReady = true;
      }

      // weapon line change caution
      const armsName = f.cluster?.arms?.name ?? '';
      if (armsWas && armsName && armsName !== armsWas) {
        asks.push({ kind: 'name', at: nowS, words: armsName });
      }
      armsWas = armsName;

      // incoming missile & shields down holding cautions
      const incoming = Boolean(f.incoming?.on);
      if (incoming !== incomingWas) {
        setHoldAsk('missile', incoming, 'Missile · boost away', nowS);
        incomingWas = incoming;
      }
      const shaken = Boolean(f.incoming?.shaken);
      if (shaken && !shakenWas) asks.push({ kind: 'name', at: nowS, words: 'Missile shaken off' });
      shakenWas = shaken;

      const shieldsZero = shields <= 0;
      if (shieldsZero !== shieldsZeroWas) {
        setHoldAsk('shields', shieldsZero, 'Shields down', nowS);
        shieldsZeroWas = shieldsZero;
      }

      // power slots (read from inline DOM state written by powerTiles / cataclysm/tile)
      const rawPowers = readPowerSlots(els.powersEl);
      for (const p of rawPowers) {
        const prevPhase = powerPhaseWas[p.id];
        if (prevPhase && prevPhase !== 'on' && p.state === 'on') powerUses[p.id] = (powerUses[p.id] ?? 0) + 1;
        powerPhaseWas[p.id] = p.state;
        const prevDenied = Boolean(powerDeniedWas[p.id]);
        if (p.denied && !prevDenied) {
          powerRefusedAt[p.id] = nowS;
          asks.push({ kind: 'refused', at: nowS, words: p.reason });
        }
        powerDeniedWas[p.id] = p.denied;
      }

      // locked tough hostile target (e.g. capital shield dome, hangar, engines, bridge, reactor):
      // surface name and remaining health % on the single cased line when no higher-weight caution holds
      const subLocked = Boolean(f.lock?.on && f.lock.tough && f.lock.name && f.lock.side !== 'friend');
      if (subLocked) {
        const pct = Math.round(clamp(f.lock.hp ?? 0, 0, 1) * 100);
        const word = `${f.lock.name} · ${pct}%`;
        if (!subLockedWas || word !== subLockedWord) {
          setHoldAsk('name', true, word, nowS);
          subLockedWas = true;
          subLockedWord = word;
        }
      } else if (subLockedWas) {
        setHoldAsk('name', false, '', nowS);
        subLockedWas = false;
        subLockedWord = '';
      }

      pruneAsks(nowS);

      // 1) caution line under the sight (76 u below reticle)
      const cx = f.reticle?.on ? f.reticle.x : meta.width / 2;
      const cy = f.reticle?.on ? f.reticle.y : meta.height / 2;
      const caution = shows('caution', state) ? cautionOf(asks, nowS) : null;
      if (els.fightCaution) {
        const on = Boolean(caution);
        if (on !== cautionOn) {
          cautionOn = on;
          els.fightCaution.toggleAttribute('data-on', on);
          els.fightCaution.hidden = !on;
          writes++;
        }
        if (caution) {
          const pk = `${Math.round(cx)}|${Math.round(cy)}`;
          if (pk !== cautionPosKey) {
            cautionPosKey = pk;
            els.fightCaution.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(cy)}px, 0)`;
            writes++;
          }
          const ck = `${caution.kind}|${caution.shape ?? ''}|${caution.role}|${caution.words}`;
          if (ck !== cautionKey) {
            cautionKey = ck;
            drawCautionShape(els.fightCautionMark, els.fightCautionCasing, els.fightCautionLine, caution.shape, caution.role);
            if (els.fightCautionWord) {
              els.fightCautionWord.textContent = caution.words;
              els.fightCautionWord.setAttribute('data-role', caution.role);
            }
            writes++;
          }
        } else if (cautionKey !== '') {
          cautionKey = '';
          if (els.fightCautionMark) showMark(els.fightCautionMark, false);
          if (els.fightCautionWord) els.fightCautionWord.textContent = '';
          writes++;
        }
      }

      // 2) single canvas instruments at ≤ 20 Hz, only when strokes changed
      if (nowS - lastPaintedAt >= 1 / SURFACE.hz) {
        const places = flankPlaces({ width: meta.width, height: meta.height, scale: u, touch: meta.touch, seat: Boolean(f.seat) });
        const strokes = [];

        if (shows('plot', state)) {
          const plotStrokes = plotOf({
            hull: look.hull,
            damage: f.damage ?? {},
            lost: [],
            shields,
            contacts,
            state,
            seat: Boolean(f.seat),
          });
          const dressed = dressPlotStrokes(plotStrokes, { skin: skin ?? look.hull, state, seat: Boolean(f.seat), contacts });
          if (dressed.length) strokes.push(...shiftStrokes(dressed, places.plot[0] / u, places.plot[1] / u));
        }

        let powerRow = [];
        if (shows('powers', state) && places.powers) {
          const rightFlank = rightFlankStrokes({
            skin: skin ?? look.hull,
            state,
            arms: f.cluster?.arms ?? null,
            count: Math.max(1, rawPowers.length),
          });
          if (rightFlank.length) strokes.push(...shiftStrokes(rightFlank, places.powers[0] / u, places.powers[1] / u));
          if (rawPowers.length) {
            powerRow = powersOf(
              rawPowers.map((p) => ({
                id: p.id,
                glyph: p.glyph,
                state: p.state,
                charge: p.charge,
                key: capOf('flight', p.action, { hand }),
                refusedAt: powerRefusedAt[p.id] ?? null,
              })),
              { uses: powerUses, now: nowS, hand, handChangedAt },
            );
            for (const o of powerRow) {
              strokes.push(...shiftStrokes(o.strokes, places.powers[0] / u + o.x, places.powers[1] / u));
            }
          }
        }

        if (hitOn || shields < 0.35) {
          const bearing = hitOn ? (f.arc.angle * 180) / Math.PI : 0;
          const since = hitOn ? Math.max(0, nowS - hitStartAt) : HIT_RING_LIFE;
          const ring = hitRingOf({ bearing, share: shields, hull: shields <= 0, since });
          strokes.push(...shiftStrokes(hitOn ? ring : ring.filter((s) => s.tag === 'share'), cx / u, cy / u));
        }

        const speedShare = sp && sp.top > 0 ? clamp(sp.v / sp.top, 0, 1) : 0.45;
        const throttleOn = Boolean(sp && sp.top > 0 && nowS < throttleUntil && shows('throttle', state));
        if (throttleOn) {
          const throttle = throttleOf({
            now: speedShare,
            set: sp.set != null && Number.isFinite(sp.set) ? clamp(sp.set / sp.top, 0, 1) : speedShare,
            boost: Boolean(sp.boosting),
          });
          strokes.push(...shiftStrokes(throttle, cx / u, cy / u));
        }

        // AAA Squadrons / Battlefront 2 sweeping dual-arc cockpit sight (shields left, weapons/throttle right)
        const arcR = meta.touch ? 56 : clamp(Math.round((meta.height * 0.22) / u), 84, 138);
        const sightArcs = sightArcStrokes({
          shields,
          throttleActive: throttleOn,
          speedShare,
          boost: Boolean(sp?.boosting),
          arcR,
          arms: f.cluster?.arms ?? null,
          lock: f.lock,
          lead: f.lead,
          reticle: f.reticle,
          u,
          state,
        });
        if (sightArcs.length) strokes.push(...shiftStrokes(sightArcs, cx / u, cy / u));

        // Off-screen enemy threat chevrons hugging outer reticle ring
        const chevrons = threatChevronStrokes({ contacts, state });
        if (chevrons.length) strokes.push(...shiftStrokes(chevrons, cx / u, cy / u));

        // Crisp hit/crit/kill confirmation vector ticks around reticle
        if (hitConfirmKind && nowS < hitConfirmUntil) {
          const ticks = hitConfirmStrokes({ kind: hitConfirmKind, state });
          if (ticks.length) strokes.push(...shiftStrokes(ticks, cx / u, cy / u));
        }

        if (surface.draw(strokes, look, { at: [0, 0], now: nowS })) {
          lastPaintedAt = nowS;
          cleared = strokes.length === 0;
        }

        // update sweeping cockpit arc telemetry tags (SHD / SPD / LAS / RNG or THR) via translate3d only
        const arcNodes = els.fightArcMeta?.children;
        if (arcNodes && arcNodes.length >= 4) {
          const shdRole = shields < 0.35 ? 'warn' : shields < 0.55 ? 'amber' : 'accent';
          const lasRole = sp?.boosting ? 'warn' : 'amber';
          const spdFig = sp ? speedText(speedShown(sp).n) : '';
          const rngFig = f.lock?.on && Number.isFinite(f.lock.dist)
            ? `RNG ${distText(f.lock.dist)}`
            : sp && sp.top > 0
              ? `THR ${Math.round(speedShare * 100)}%`
              : '';
          const tags = [
            ['SHD', shdRole, clamp(Math.round(cx - (arcR + 30) * u), 32, meta.width - 32), clamp(Math.round(cy), 24, meta.height - 24)],
            [spdFig, 'figure', clamp(Math.round(cx - arcR * 0.78 * u), 48, meta.width - 48), clamp(Math.round(cy + arcR * 0.86 * u), 24, meta.height - 24)],
            ['LAS', lasRole, clamp(Math.round(cx + (arcR + 30) * u), 32, meta.width - 32), clamp(Math.round(cy), 24, meta.height - 24)],
            [rngFig, 'figure', clamp(Math.round(cx + arcR * 0.78 * u), 48, meta.width - 48), clamp(Math.round(cy + arcR * 0.86 * u), 24, meta.height - 24)],
          ];
          for (let i = 0; i < 4; i++) {
            const node = arcNodes[i];
            const [txt, role, x, y] = tags[i];
            const next = txt ? `${txt}|${role}|${x}|${y}` : '';
            if (next === arcMetaCache[i]) continue;
            arcMetaCache[i] = next;
            if (!txt) {
              node.hidden = true;
            } else {
              node.textContent = txt;
              node.setAttribute('data-role', role);
              node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
              node.hidden = false;
            }
            writes++;
          }
        }

        // update power teaching key caps (only on desktop / pad, first 3 uses or 5 s after hand switch)
        const capNodes = els.fightPowerCaps?.children;
        if (capNodes) {
          for (let i = 0; i < capNodes.length; i++) {
            const node = capNodes[i];
            const o = powerRow[i];
            const show = Boolean(o?.cap && places.powers);
            const x = show ? Math.round(places.powers[0] + o.x * u) : 0;
            const y = show ? Math.round(places.powers[1] + 24 * u) : 0;
            const next = show ? `${o.cap}|${x}|${y}` : '';
            if (next === capCache[i]) continue;
            capCache[i] = next;
            if (!show) {
              node.hidden = true;
            } else {
              node.textContent = o.cap;
              node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
              node.hidden = false;
            }
            writes++;
          }
        }

        // update right-flank tabular figures: power cooldown timers + heavy ordnance / weapon readout
        const metaNodes = els.fightPowerMeta?.children;
        if (metaNodes) {
          for (let i = 0; i < 3 && i < metaNodes.length; i++) {
            const node = metaNodes[i];
            const o = powerRow[i];
            const raw = rawPowers[i];
            const fig = o && raw?.timer && places.powers ? raw.timer : '';
            const yOff = o?.cap ? 40 : 24;
            const x = fig ? Math.round(places.powers[0] + o.x * u) : 0;
            const y = fig ? Math.round(places.powers[1] + yOff * u) : 0;
            const next = fig ? `${fig}|${x}|${y}` : '';
            if (next === metaCache[i]) continue;
            metaCache[i] = next;
            if (!fig) {
              node.hidden = true;
            } else {
              node.textContent = fig;
              node.style.transform = `translate3d(${x}px, ${y}px, 0)`;
              node.hidden = false;
            }
            writes++;
          }
          const armsNode = metaNodes[3];
          if (armsNode) {
            const arms = f.cluster?.arms ?? null;
            const armsFig = places.powers && arms?.name
              ? arms.max > 0
                ? `${arms.name} · ${arms.ammo}/${arms.max}`
                : arms.name
              : '';
            const ax = armsFig ? Math.round(places.powers[0]) : 0;
            const ay = armsFig ? Math.round(places.powers[1] - 36 * u) : 0;
            const nextArms = armsFig ? `${armsFig}|${ax}|${ay}` : '';
            if (nextArms !== metaCache[3]) {
              metaCache[3] = nextArms;
              if (!armsFig) {
                armsNode.hidden = true;
              } else {
                armsNode.textContent = armsFig;
                armsNode.style.transform = `translate3d(${ax}px, ${ay}px, 0)`;
                armsNode.hidden = false;
              }
              writes++;
            }
          }
        }
      }

      return writes;
    },
  };
}
