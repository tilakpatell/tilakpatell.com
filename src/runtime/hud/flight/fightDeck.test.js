import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  createFightDeck,
  disposeFightSurface,
  flankPlaces,
  radarPointsToContacts,
  readPowerSlots,
  resizeFightSurface,
  shiftStrokes,
} from './fightDeck.js';
import { createFrame, distText } from './frame.js';
import { createFlightHud } from './flightHud.js';
import { touchArcOf } from '../fight/touchArc.js';
import { SURFACE } from '../fight/surface.js';
import { capOf } from '../../../lib/input/caps.js';

const mockSvgNode = (tag) => {
  const attrs = {};
  const children = [];
  return {
    tag,
    attrs,
    children,
    hidden: false,
    setAttribute: (k, v) => (attrs[k] = String(v)),
    removeAttribute: (k) => delete attrs[k],
    appendChild: (c) => children.push(c),
    replaceChildren: () => (children.length = 0),
  };
};

const mockDoc = { createElementNS: (_, tag) => mockSvgNode(tag), documentElement: { dataset: {} } };

const mockEl = (extra = {}) => {
  const attrs = new Set();
  const vals = new Map();
  const vars = new Map();
  return {
    isConnected: true,
    hidden: false,
    textContent: '',
    dataset: {},
    ownerDocument: mockDoc,
    style: {
      transform: '',
      left: '',
      top: '',
      setProperty: (k, v) => vars.set(k, String(v)),
      getPropertyValue: (k) => vars.get(k) ?? '',
    },
    toggleAttribute: (k, on) => (on ? attrs.add(k) : attrs.delete(k)),
    hasAttribute: (k) => attrs.has(k),
    setAttribute: (k, v) => (vals.set(k, String(v)), attrs.add(k)),
    getAttribute: (k) => vals.get(k) ?? null,
    removeAttribute: (k) => (vals.delete(k), attrs.delete(k)),
    ...extra,
  };
};

const mockCtx = () => new Proxy({}, { get: () => () => {}, set: () => true });

const mockCanvas = (w = 1920, h = 1080) => ({
  ...mockEl(),
  clientWidth: w,
  clientHeight: h,
  width: 0,
  height: 0,
  getContext: mockCtx,
});

const mockPowerSlot = (slot, id, phase = 'ready', k = 0, denied = false, reason = '') => {
  const reasonEl = mockEl({ textContent: reason });
  const el = mockEl({
    dataset: { slot, power: id, phase },
    querySelector: (s) => (s === '.hud-power-state' ? reasonEl : null),
  });
  el.style.setProperty('--k', String(k));
  if (denied) el.toggleAttribute('data-denied', true);
  return { el, reasonEl };
};

const mockPowers = (slots) => {
  const bySlot = Object.fromEntries(slots.map((s) => [s.el.dataset.slot, s.el]));
  return {
    querySelector: (sel) => {
      const m = sel.match(/\[data-slot="(\w+)"\]/);
      return m ? (bySlot[m[1]] ?? null) : null;
    },
  };
};

const mockFlightDom = ({ width = 1920, height = 1080, touch = false, skin = 'xwing', powers = null } = {}) => {
  const canvas = mockCanvas(width, height);
  resizeFightSurface(canvas, { width, height, touch, ratio: 1 });
  const casing = mockSvgNode('g');
  const line = mockSvgNode('g');
  const mark = { ...mockSvgNode('svg'), ownerDocument: mockDoc, hidden: true };
  const word = mockEl();
  const caution = mockEl();
  const caps = Array.from({ length: 3 }, () => mockEl({ hidden: true }));
  const capsHost = { children: caps };
  const radar = mockEl();
  const cluster = { ...mockEl(), querySelector: () => null, querySelectorAll: () => [] };
  const mapParts = {
    '.hud-cluster': cluster,
    '.fc-radar': radar,
    '.fight-surface': canvas,
    '.fight-caution': caution,
    '.fight-caution-mark': mark,
    '.fight-caution-mark .fight-casing': casing,
    '.fight-caution-mark .fight-line': line,
    '.fight-caution-word': word,
    '.fight-power-caps': capsHost,
    '.hud-powers': powers,
  };
  const map = mockEl({
    dataset: { ship: skin },
    querySelector: (s) => mapParts[s] ?? null,
    querySelectorAll: () => [],
  });
  const overlay = mockEl({
    parentElement: map,
    querySelector: () => null,
    querySelectorAll: () => [],
  });
  return { canvas, casing, line, mark, word, caution, caps, capsHost, radar, cluster, map, overlay };
};

describe('fightDeck pure helpers', () => {
  it('translates every stroke geometry kind in sight units', () => {
    const out = shiftStrokes(
      [
        { role: 'ink', w: 1.5, run: [[0, 1], [2, 3]] },
        { role: 'ink', w: 1.5, runs: [[[0, 0], [1, 1]]] },
        { role: 'ink', w: 1.5, arc: [1, 2, 10, 0, 90] },
        { role: 'ink', w: 1.5, ellipse: [3, 4, 8, 5] },
        { role: 'ink', dot: [5, 6, 1.2] },
        { role: 'ink', w: 1.5, glyph: 'p-focus', at: [7, 8], size: 20 },
      ],
      10,
      -5,
    );
    expect(out[0].run).toEqual([[10, -4], [12, -2]]);
    expect(out[1].runs).toEqual([[[10, -5], [11, -4]]]);
    expect(out[2].arc).toEqual([11, -3, 10, 0, 90]);
    expect(out[3].ellipse).toEqual([13, -1, 8, 5]);
    expect(out[4].dot).toEqual([15, 1, 1.2]);
    expect(out[5].at).toEqual([17, 3]);
    const same = [{ role: 'ink', w: 1.5, run: [[0, 0], [1, 1]] }];
    expect(shiftStrokes(same, 0, 0)).toBe(same);
  });

  it('places flanks by viewport height on desktop, seat, narrow 4:3 and both tablet orientations', () => {
    const hd = flankPlaces({ width: 1920, height: 1080, scale: 1 });
    expect(hd.plot).toEqual([1920 / 2 - 0.53 * 1080, 0.86 * 1080]);
    expect(hd.powers).toEqual([1920 / 2 + 0.53 * 1080, 0.86 * 1080]);

    const seat = flankPlaces({ width: 1920, height: 1080, scale: 1, seat: true });
    expect(seat.plot[1]).toBe(0.66 * 1080);
    expect(seat.powers[1]).toBe(0.66 * 1080);

    const narrow = flankPlaces({ width: 800, height: 600, scale: 1 });
    expect(narrow.plot[0]).toBeGreaterThanOrEqual(76);
    expect(narrow.powers[0]).toBeLessThanOrEqual(800 - 88);

    for (const [width, height] of [[1180, 820], [820, 1180]]) {
      const touch = flankPlaces({ width, height, scale: 1.25, touch: true });
      const arc = touchArcOf('flight', { width, height, scale: 1.25 });
      expect(touch.plot).toEqual(arc.plot);
      expect(touch.plot[1]).toBeLessThan(arc.stick.y0);
      expect(touch.powers).toBeNull();
    }
  });

  it('converts radar points to plot contacts forwarding threat, lock, rim, up and goals while skipping pickups', () => {
    const pts = [
      { x: 0, y: 0.5, kind: 'hostile', lock: true },
      { x: 0.5, y: 0, kind: 'ally' },
      { x: 0, y: -1.5, kind: 'neutral', rim: true },
      { x: 0.2, y: 0.2, kind: 'goal', up: 0.4 },
      { x: 0.3, y: 0.3, kind: 'pickup' },
      { x: -0.6, y: 0.8, kind: 'threat', rim: true, lock: true, up: -0.5 },
    ];
    pts.n = 6;
    const out = radarPointsToContacts(pts, pts.n);
    expect(out).toHaveLength(5);
    expect(out[0]).toEqual({ b: 0, r: 0.5, side: 'foe', lock: true });
    expect(out[1]).toEqual({ b: 90, r: 0.5, side: 'friend' });
    expect(out[2]).toEqual({ b: 180, r: 1, side: 'neutral', rim: true });
    expect(out[3]).toEqual({ b: 45, r: Math.hypot(0.2, 0.2), side: 'goal', up: 0.4 });
    expect(out[4]).toMatchObject({ side: 'foe', threat: true, rim: true, lock: true, up: -0.5 });
  });

  it('reads power slot phases, charge polarity, planet glyphs and denial reasons', () => {
    const p1 = mockPowerSlot('primary', 'focus', 'cooling', 0.4);
    const p2 = mockPowerSlot('ultimate', 'salvo', 'ready', 0);
    const p3 = mockPowerSlot('planet', 'lift', 'charging', 0.75, true, 'No world');
    const out = readPowerSlots(mockPowers([p1, p2, p3]));
    expect(out.map((p) => [p.action, p.glyph, p.state, +p.charge.toFixed(2), p.denied, p.reason])).toEqual([
      ['power', 'p-focus', 'cool', 0.6, false, ''],
      ['ultimate', 'p-salvo', 'ready', 1, false, ''],
      ['planetPower', 'p-orbital', 'cool', 0.25, true, 'No world'],
    ]);
  });
});

describe('createFightDeck and createFlightHud live wiring', () => {
  it('draws plot, powers, hit ring and throttle on one surface at <= 20 Hz, updates reused radar points, and clears in calm/down', () => {
    const paints = [];
    const deck = createFightDeck({
      surfaceFactory: (canvas) => ({
        resize() {},
        draw(list, look, opts) {
          paints.push({ list, look, opts, canvas });
          return true;
        },
      }),
      isPad: () => false,
    });
    const p1 = mockPowerSlot('primary', 'focus', 'ready', 0);
    const p2 = mockPowerSlot('ultimate', 'salvo', 'charging', 0.5);
    const dom = mockFlightDom({ skin: 'falcon', powers: mockPowers([p1, p2]) });
    const els = {
      map: { el: dom.map },
      root: { el: dom.overlay },
      fightCanvas: dom.canvas,
      fightCaution: dom.caution,
      fightCautionMark: dom.mark,
      fightCautionCasing: dom.casing,
      fightCautionLine: dom.line,
      fightCautionWord: dom.word,
      fightPowerCaps: dom.capsHost,
      powersEl: mockPowers([p1, p2]),
    };

    const f = createFrame();
    f.on = true;
    f.reticle.on = true;
    f.reticle.x = 960;
    f.reticle.y = 540;
    f.cluster = { on: true, vitals: { value: 25, max: 100, low: true }, arms: { name: 'Laser cannons' }, abilities: null };
    f.speed = { v: 10, top: 20, boosting: true, set: 15 };
    f.damage = { engines: 1, wings: 1, guns: 1, shields: 1 };
    const pts = [{ x: 0, y: 0.5, kind: 'hostile' }];
    pts.n = 1;
    f.radar = { points: pts, range: 40, dpr: 1 };

    // calm: nothing painted
    expect(deck.update(els, f, 'calm', 0)).toBe(0);
    expect(paints).toHaveLength(0);

    // fight: paints plot (falcon hull + shields + contact), powers, low-shield share ring, throttle arc
    deck.update(els, f, 'fight', 100);
    expect(paints).toHaveLength(1);
    expect(paints[0].look.hull).toBe('falcon');
    expect(paints[0].list.some((s) => s.tag === 'contact')).toBe(true);
    expect(paints[0].list.some((s) => s.tag === 'ring')).toBe(true);
    expect(paints[0].list.some((s) => s.tag === 'share')).toBe(true);
    expect(paints[0].list.some((s) => s.tag === 'now')).toBe(true);
    expect(dom.caps[0].textContent).toBe(capOf('flight', 'power', { hand: 'keys' }));
    expect(dom.caps[0].hidden).toBe(false);

    // throttled inside 1/20 s (50 ms)
    deck.update(els, f, 'fight', 120);
    expect(paints).toHaveLength(1);

    // radar mutates the SAME points array in place: updated contact still flows into plot
    pts[0].x = 0.8;
    pts[0].y = 0;
    deck.update(els, f, 'fight', 160);
    expect(paints).toHaveLength(2);
    expect(paints[1].list.some((s) => s.tag === 'contact')).toBe(true);
    const oldX = paints[0].list.find((s) => s.tag === 'contact').runs[0][0][0];
    const newX = paints[1].list.find((s) => s.tag === 'contact').runs[0][0][0];
    expect(newX).not.toBe(oldX);

    // down: clears canvas and hides caps
    deck.update(els, f, 'down', 220);
    expect(paints[2].list).toEqual([]);
    expect(dom.caps[0].hidden).toBe(true);
    disposeFightSurface(dom.canvas);
  });

  it('orders cautions by weight (missile > shields > system > refused > name) and teaches caps for 3 uses then hides them', () => {
    let pad = false;
    const deck = createFightDeck({
      surfaceFactory: () => ({ resize() {}, draw: () => true }),
      isPad: () => pad,
    });
    const p1 = mockPowerSlot('primary', 'focus', 'ready', 0);
    const powersEl = mockPowers([p1]);
    const dom = mockFlightDom({ powers: powersEl });
    const els = {
      map: { el: dom.map },
      root: { el: dom.overlay },
      fightCanvas: dom.canvas,
      fightCaution: dom.caution,
      fightCautionMark: dom.mark,
      fightCautionCasing: dom.casing,
      fightCautionLine: dom.line,
      fightCautionWord: dom.word,
      fightPowerCaps: dom.capsHost,
      powersEl,
    };
    const f = createFrame();
    f.on = true;
    f.reticle.on = true;
    f.reticle.x = 960;
    f.reticle.y = 540;
    f.cluster = { on: true, vitals: { value: 100, max: 100, low: false }, arms: { name: 'Laser cannons' }, abilities: null };
    f.damage = { engines: 1, wings: 1, guns: 1, shields: 1 };

    deck.update(els, f, 'fight', 0);
    // weapon switch name
    f.cluster.arms.name = 'Ion cannons';
    deck.update(els, f, 'fight', 100);
    expect(dom.word.textContent).toBe('Ion cannons');

    // power refusal overrides name
    p1.el.toggleAttribute('data-denied', true);
    p1.reasonEl.textContent = 'Cooling';
    deck.update(els, f, 'fight', 200);
    expect(dom.word.textContent).toBe('Cooling');
    p1.el.toggleAttribute('data-denied', false);

    // system hurt overrides refusal
    f.damage.engines = 0.4;
    deck.update(els, f, 'fight', 300);
    expect(dom.word.textContent).toBe('Engines hit');
    expect(dom.mark.hidden).toBe(false);

    // shields down overrides system hurt
    f.cluster.vitals.value = 0;
    deck.update(els, f, 'critical', 400);
    expect(dom.word.textContent).toBe('Shields down');

    // incoming missile overrides shields down
    f.incoming.on = true;
    deck.update(els, f, 'critical', 500);
    expect(dom.word.textContent).toBe('Missile · boost away');
    expect(dom.line.children.length).toBeGreaterThan(0);
    expect(dom.casing.children.length).toBe(dom.line.children.length);

    // 3 uses hide the power teaching cap, switching to pad brings it back for 5 s
    for (let i = 0; i < 3; i++) {
      p1.el.dataset.phase = 'active';
      deck.update(els, f, 'critical', 600 + i * 200);
      p1.el.dataset.phase = 'ready';
      deck.update(els, f, 'critical', 700 + i * 200);
    }
    expect(dom.caps[0].hidden).toBe(true);
    pad = true;
    deck.update(els, f, 'critical', 1300);
    expect(dom.caps[0].hidden).toBe(false);
    expect(dom.caps[0].textContent).toBe(capOf('flight', 'power', { hand: 'pad' }));
    deck.update(els, f, 'critical', 7000);
    expect(dom.caps[0].hidden).toBe(true);

    disposeFightSurface(dom.canvas);
  });

  it('sets data-fight-kit and skips duplicate framed radar redraws during alert/fight/critical/down in createFlightHud', () => {
    let now = 0;
    const radarCalls = [];
    const dom = mockFlightDom();
    const hud = createFlightHud({
      distText,
      clock: () => now,
      draw: (...a) => radarCalls.push(a),
    });
    const f = createFrame();
    f.on = true;
    f.cluster = { on: true, vitals: { value: 100, max: 100, low: false }, arms: { name: 'Lasers', line: 'primary', index: 0, ammo: 0, max: 0, filling: 0 }, abilities: null };
    f.radar = { points: [], range: 40, dpr: 1 };

    // calm: framed radar draws, fight kit off
    hud.place(dom.overlay, f);
    expect(dom.map.hasAttribute('data-fight-kit')).toBe(false);
    expect(radarCalls).toHaveLength(1);

    // fight: fight kit takes over, duplicate framed radar stops drawing
    f.reticle.hit = true;
    now = 100;
    hud.place(dom.overlay, f);
    expect(dom.map.hasAttribute('data-fight-kit')).toBe(true);
    expect(dom.overlay.hasAttribute('data-fight-kit')).toBe(true);
    expect(dom.canvas.hasAttribute('data-on')).toBe(true);
    expect(radarCalls).toHaveLength(1);

    // down: fight kit stays active (hides old cluster), canvas turns off
    f.lost = true;
    now = 200;
    hud.place(dom.overlay, f);
    expect(dom.map.hasAttribute('data-fight-kit')).toBe(true);
    expect(dom.canvas.hasAttribute('data-on')).toBe(false);
    expect(radarCalls).toHaveLength(1);

    // hide cleanly when overlay unmounts
    hud.place(null, f);
    disposeFightSurface(dom.canvas);
  });

  // (regression from PR #3506: flightHud once passed {el, last} wrapper records for caution elements,
  // throwing TypeError on the first caution and dropping 3D to the flat map)
  it('writes a caution to real DOM elements through createFlightHud on power refusal and clears cleanly', () => {
    let now = 0;
    const tractor = mockPowerSlot('primary', 'tractor', 'ready', 0);
    const dom = mockFlightDom({ skin: 'destroyer', powers: mockPowers([tractor]) });
    const hud = createFlightHud({ distText, clock: () => now, draw: () => {} });
    const f = createFrame();
    f.on = true;
    f.cluster = { on: true, vitals: { value: 100, max: 100, low: false }, arms: { name: 'Turbolasers', line: 'primary', index: 0, ammo: 0, max: 0, filling: 0 }, abilities: null };
    f.reticle.hit = true;
    hud.place(dom.overlay, f);

    tractor.el.toggleAttribute('data-denied', true);
    tractor.reasonEl.textContent = 'Nothing in range';
    now = 100;
    hud.place(dom.overlay, f);
    expect(dom.caution.hasAttribute('data-on')).toBe(true);
    expect(dom.caution.style.transform).toContain('translate3d');
    expect(dom.word.textContent).toBe('Nothing in range');
    expect(dom.word.getAttribute('data-role')).not.toBeNull();

    hud.place(null, f);
    expect(dom.caution.hasAttribute('data-on')).toBe(false);
    expect(dom.word.textContent).toBe('');
    disposeFightSurface(dom.canvas);
  });

  it('caps surface draws at SURFACE.hz', () => {
    expect(SURFACE.hz).toBe(20);
  });

  it('surfaces a locked tough hostile subsystem name and health % on the caution line and clears on unlock', () => {
    const deck = createFightDeck({ surfaceFactory: () => ({ resize() {}, draw: () => true }), isPad: () => false });
    const dom = mockFlightDom();
    const els = {
      map: { el: dom.map },
      root: { el: dom.overlay },
      fightCanvas: dom.canvas,
      fightCaution: dom.caution,
      fightCautionMark: dom.mark,
      fightCautionCasing: dom.casing,
      fightCautionLine: dom.line,
      fightCautionWord: dom.word,
      fightPowerCaps: dom.capsHost,
      powersEl: null,
    };
    const f = createFrame();
    f.on = true;
    f.reticle.on = true;
    f.reticle.x = 960;
    f.reticle.y = 540;
    f.lock = { on: true, name: 'Ventral reactor', tough: true, hp: 0.64, side: 'foe' };
    deck.update(els, f, 'fight', 100);
    expect(dom.word.textContent).toBe('Ventral reactor · 64%');
    f.lock = { on: false, name: '', tough: null, hp: 0, side: 'foe' };
    deck.update(els, f, 'fight', 200);
    expect(dom.word.textContent).toBe('');
    disposeFightSurface(dom.canvas);
  });

  it('paints minimalist tilted elliptical plot, clean dual sight arcs, compact finite ordnance and keeps center sight text-free', () => {
    const paints = [];
    const deck = createFightDeck({
      surfaceFactory: () => ({
        resize() {},
        draw(list) {
          paints.push(list);
          return true;
        },
      }),
      isPad: () => false,
    });
    const p1 = mockPowerSlot('primary', 'focus', 'cooling', 0.4, false, '6s');
    const p2 = mockPowerSlot('ultimate', 'salvo', 'charging', 0.8, false, '20%');
    const powersEl = mockPowers([p1, p2]);
    const dom = mockFlightDom({ skin: 'destroyer', powers: powersEl });
    const metaNodes = Array.from({ length: 4 }, () => mockEl({ hidden: true }));
    const arcNodes = Array.from({ length: 4 }, () => mockEl({ hidden: true }));
    const els = {
      map: { el: dom.map },
      root: { el: dom.overlay },
      fightCanvas: dom.canvas,
      fightCaution: dom.caution,
      fightCautionMark: dom.mark,
      fightCautionCasing: dom.casing,
      fightCautionLine: dom.line,
      fightCautionWord: dom.word,
      fightPowerCaps: dom.capsHost,
      fightPowerMeta: { children: metaNodes },
      fightArcMeta: { children: arcNodes },
      powersEl,
    };
    const f = createFrame();
    f.on = true;
    f.reticle.on = true;
    f.reticle.x = 960;
    f.reticle.y = 540;
    f.reticle.hit = true;
    f.speed = { v: 14, top: 20, boosting: false, set: 14 };
    f.lock = { on: true, x: 960, y: 500, dist: 142, name: 'TIE Fighter', side: 'foe' };
    f.radar = { range: 120, n: 1, points: [{ x: 0.5, y: -0.2, kind: 'hostile', up: 0.7 }] };
    f.cluster = { on: true, vitals: { value: 75, max: 100, low: false }, arms: { name: 'Proton torpedoes', ammo: 4, max: 6, filling: 0 }, abilities: null };
    f.damage = { engines: 1, wings: 1, guns: 1, shields: 1 };

    deck.update(els, f, 'fight', 100);
    expect(paints).toHaveLength(1);
    expect(paints[0].some((s) => s.ellipse)).toBe(true);
    expect(paints[0].some((s) => s.tag === 'bracket')).toBe(true);
    expect(paints[0].some((s) => s.tag === 'radar-cone')).toBe(true);
    expect(paints[0].some((s) => s.tag === 'right-bracket')).toBe(false);
    expect(paints[0].some((s) => s.tag === 'weapon-pips')).toBe(false);
    expect(paints[0].some((s) => s.tag === 'contact-stalk')).toBe(true);
    expect(paints[0].some((s) => s.tag === 'sight-shields')).toBe(true);
    expect(paints[0].some((s) => s.tag === 'sight-energy')).toBe(true);
    expect(paints[0].some((s) => s.tag === 'ordnance-pip')).toBe(true);
    expect(paints[0].some((s) => s.tag === 'threat-chevron')).toBe(true);
    expect(paints[0].some((s) => s.tag === 'hit-confirm')).toBe(true);
    expect(metaNodes[0].textContent).toBe('6s');
    expect(metaNodes[0].hidden).toBe(false);
    // Finite ordnance shows compact ratio only (never bulky weapon name banner); center sight stays text-free
    expect(metaNodes[3].textContent).toBe('4/6');
    expect(metaNodes[3].hidden).toBe(false);
    expect(arcNodes.every((n) => n.hidden === true)).toBe(true);

    // Infinite primary lasers hide armsNode cleanly
    f.cluster.arms = { name: 'Laser cannons', ammo: 0, max: 0, filling: 0 };
    deck.update(els, f, 'fight', 160);
    expect(metaNodes[3].hidden).toBe(true);

    // Unchanged frame writes zero DOM updates to right-flank and arc meta
    expect(deck.update(els, f, 'fight', 220)).toBe(0);

    // KeyX ultimate denial ("Charging") followed by charged activation never throws and shows clean caution
    p2.el.toggleAttribute('data-denied', true);
    p2.reasonEl.textContent = 'Charging';
    expect(() => deck.update(els, f, 'fight', 280)).not.toThrow();
    expect(dom.word.textContent).toBe('Charging');
    p2.el.toggleAttribute('data-denied', false);
    p2.el.dataset.phase = 'active';
    p2.reasonEl.textContent = 'On 3s';
    expect(() => deck.update(els, f, 'fight', 340)).not.toThrow();

    // Returning to calm clears right-flank and arc telemetry cleanly
    deck.update(els, f, 'calm', 400);
    expect(metaNodes[0].hidden).toBe(true);
    expect(metaNodes[3].hidden).toBe(true);
    expect(arcNodes.every((n) => n.hidden === true)).toBe(true);
    disposeFightSurface(dom.canvas);
  });
});

describe('fightDeck.css adheres to the fight sheet rules', () => {
  const css = readFileSync(new URL('./fightDeck.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('draws nothing the GPU pays twice for and no gradients or infinite animations', () => {
    for (const bad of ['filter', 'mask', 'backdrop-filter', 'mix-blend-mode', 'zoom', 'will-change']) {
      expect(css).not.toMatch(new RegExp(`(^|[\\s;{])${bad}\\s*:`));
    }
    expect(css).not.toMatch(/gradient\(/);
    expect(css).not.toMatch(/infinite/);
  });

  it('uses --fight-u for every length outside media queries and one reduced-motion block', () => {
    const noMedia = css.replace(/@media[^{]+/g, '');
    expect(noMedia).not.toMatch(/[\d.]+px\b/);
    expect(css.match(/@media \(prefers-reduced-motion: reduce\)/g)).toHaveLength(1);
  });

  it('restricts colours to fight tokens and the nav-map shadow colour', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    const rgbs = new Set([...css.matchAll(/rgb\((\d+ \d+ \d+)/g)].map((m) => m[1]));
    expect([...rgbs]).toEqual(['3 4 10']);
  });
});
