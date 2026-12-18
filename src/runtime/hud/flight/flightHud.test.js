import { describe, expect, it } from 'vitest';
import { createFrame, distText } from './frame.js';
import { PIP_RATE, createFlightHud } from './flightHud.js';
import { AWAY } from '../presence.js';
import { fightState } from '../fightState.js';

// (a stand-in element: its last writes in `at`, their count in `n`; all writes in `total`)
let total = 0;
const el = () => {
  const e = { n: 0, at: {}, firstChild: null };
  const w = (k) => (v) => {
    e.n++;
    total++;
    e.at[k] = v;
  };
  e.toggleAttribute = (a, v) => w(a)(v);
  e.style = { setProperty: (k, v) => w(k)(v), set transform(v) { w('transform')(v); } };
  Object.defineProperty(e, 'textContent', { set: w('text') });
  return e;
};
const setUp = () => {
  const $ = Object.fromEntries(['reticle', 'flight-path', 'lock', 'lock-name', 'lock-dist', 'lead', 'hitarc', 'incoming', 'incoming-dist', 'warn', 'nav', 'nav-name', 'nav-dist'].map((c) => [c, el()]));
  const threats = [el(), el(), el()];
  const mates = [1, 2, 3, 4].map(() => Object.assign(el(), { firstChild: el() }));
  const root = Object.assign(el(), { querySelector: (c) => $[c.slice(10)], querySelectorAll: (c) => (c === '.universe-threat' ? threats : mates) });
  const hud = createFlightHud({ distText });
  const f = Object.assign(createFrame(), { on: true, rect: { x: 0, y: 0, w: 1440, h: 900 } });
  Object.assign(f.reticle, { on: true, x: 720.04, y: 449.96, hot: true, hit: false, kill: true });
  Object.assign(f.lock, { on: true, x: 700, y: 400, z: 50, r: 93.6, hot: false, name: 'TIE', dist: 12.34, text: null, tough: true, hp: 2 / 3 });
  Object.assign(f.lead, { on: true, x: 710.06, y: 440, hot: true, q: 1 });
  const again = () => (hud.place(root, f), hud.writes);
  again();
  return { $, root, threats, mates, f, again };
};

describe('the flight HUD’s writer', () => {
  it('writes the gun line and the lock as placeHud did', () => {
    const { $, f, again } = setUp();
    expect($.reticle.at).toEqual({ 'data-on': true, transform: 'translate3d(720.0px, 450.0px, 0)', 'data-hot': true, 'data-hit': false, 'data-kill': true, 'data-crit': false });
    expect($.lock.at).toEqual({ 'data-on': true, transform: 'translate3d(700.0px, 400.0px, 0)', 'data-off': false, '--r': '94px', 'data-left': false, 'data-east': false, 'data-west': false, 'data-south': false, 'data-friend': false, 'data-neutral': false, 'data-acquiring': false, 'data-missile': false, 'data-tough': true, '--hp': '0.667' }); // (a foe: neither side's mark; no missile lock)
    expect([$['lock-name'].at.text, $['lock-dist'].at.text]).toEqual(['TIE', '12']);
    f.lock.dist = 9.96;
    const tenth = [again(), $['lock-dist'].at.text];
    f.lock.text = '12 m';
    expect([...tenth, again(), $['lock-dist'].at.text]).toEqual([1, '10.0', 1, '12 m']);
  });
  it('closes the pip’s halves as the lead is trusted: set as it comes on, eased after, a cut with motion reduced', () => {
    let now = 1000;
    const lead = el();
    const root = Object.assign(el(), { querySelector: (c) => (c === '.universe-lead' ? lead : null), querySelectorAll: () => [] });
    const hud = createFlightHud({ distText, clock: () => now });
    const f = Object.assign(createFrame(), { on: true, rect: { x: 0, y: 0, w: 1440, h: 900 } });
    Object.assign(f.lead, { on: true, x: 700, y: 400, q: 0.4, cut: false });
    hud.place(root, f);
    expect([lead.at.transform, lead.at['--q']]).toEqual(['translate3d(700.0px, 400.0px, 0)', '0.40']); // (as it comes on: where it is)
    f.lead.q = 1;
    f.lead.x = 760; // (its place is the rules', at once: never eased)
    now += 100;
    hud.place(root, f);
    expect([lead.at.transform, lead.at['--q']]).toEqual(['translate3d(760.0px, 400.0px, 0)', (0.4 + 0.6 * (1 - Math.exp(-PIP_RATE * 0.1))).toFixed(2)]);
    for (let i = 0; i < 30; i++) (now += 100), hud.place(root, f);
    expect(lead.at['--q']).toBe('1.00');
    hud.place(root, f);
    expect(hud.writes).toBe(0); // (still: nothing written)
    Object.assign(f.lead, { q: 0.2, cut: true });
    now += 16;
    hud.place(root, f);
    expect(lead.at['--q']).toBe('0.20');
  });
  it('places the sight’s layer with the overlay, puts it away without, and marks the root while it draws the corners', () => {
    const calls = [];
    const layer = { place: (f) => (calls.push('place'), (f.layered = true)), hide: () => calls.push('hide') };
    const root = Object.assign(el(), { querySelector: () => null, querySelectorAll: () => [] });
    const hud = createFlightHud({ distText, layer });
    const f = Object.assign(createFrame(), { on: true, rect: { x: 0, y: 0, w: 1440, h: 900 } });
    hud.place(root, f);
    hud.place(null, f);
    expect([calls, root.at['data-layered']]).toEqual([['place', 'hide'], true]);
    // (placed once the record is whole: the pip's halves as the overlay drew them handed on)
    expect(f.lead.eased).toBe(1);
  });
  it('draws the missile lock’s ring: filling as it acquires, whole once locked', () => {
    const { $, f, again } = setUp();
    Object.assign(f.lock, { missile: 'acquiring', acq: 0.25 });
    again();
    expect([$.lock.at['data-acquiring'], $.lock.at['data-missile'], $.lock.at['--acq']]).toEqual([true, false, '0.250']);
    Object.assign(f.lock, { missile: 'locked', acq: 1 });
    again();
    expect([$.lock.at['data-acquiring'], $.lock.at['data-missile'], $.lock.at['--acq']]).toEqual([false, true, '1.000']);
    Object.assign(f.lock, { missile: 'none', acq: 0 });
    again();
    expect([$.lock.at['data-acquiring'], $.lock.at['data-missile']]).toEqual([false, false]);
  });
  it('draws a hit’s arc at the reticle, turned to its side once, and puts it away', () => {
    const { $, f, again } = setUp();
    expect($.hitarc.at['data-on']).toBe(false);
    Object.assign(f.arc, { on: true, angle: -Math.PI / 2 });
    const writes = again();
    expect([$.hitarc.at['data-on'], $.hitarc.at['--a'], $.hitarc.at.transform]).toEqual([true, '-1.571rad', 'translate3d(720.0px, 450.0px, 0)']);
    expect(again()).toBe(0); // (nothing again till it changes: a transform a hit)
    expect(writes).toBeGreaterThan(0);
    f.arc.on = false;
    again();
    expect($.hitarc.at['data-on']).toBe(false);
  });
  it('shows a missile on you: its mark (an arrow at the edge off the screen), its range, and the warning', () => {
    const { $, f, again } = setUp();
    expect($.incoming.at['data-on']).toBe(false);
    expect($.warn.at['data-on']).toBe(false);
    Object.assign(f.incoming, { on: true, x: 600, y: 300, z: 20, dist: 14.2 });
    again();
    expect([$.incoming.at['data-on'], $.incoming.at['data-off'], $.incoming.at.transform, $['incoming-dist'].at.text, $.warn.at['data-on']]).toEqual([true, false, 'translate3d(600.0px, 300.0px, 0)', '14', true]);
    expect($.warn.at.transform).toBe('translate3d(720.0px, 450.0px, 0)'); // (at the reticle: flight.css puts it under)
    Object.assign(f.incoming, { x: 2000, y: 300 }); // (off the screen to the right: an arrow at the edge)
    again();
    expect([$.incoming.at['data-off'], $.incoming.at['data-low']]).toEqual([true, false]);
    Object.assign(f.incoming, { x: 700, y: 5000 }); // (below the screen: the arrow at the bottom edge, its range above it)
    again();
    expect([$.incoming.at['data-off'], $.incoming.at['data-low']]).toEqual([true, true]);
    f.incoming.on = false;
    again();
    expect([$.incoming.at['data-on'], $.warn.at['data-on']]).toEqual([false, false]);
    f.incoming.shaken = true; // (one thrown off: the warning's place says so)
    again();
    expect([$.incoming.at['data-on'], $.warn.at['data-on'], $.warn.at['data-shaken']]).toEqual([false, true, true]);
  });
  it('moves the flight path and restores its normal marker once clear of danger', () => {
    const { $, f, again } = setUp();
    const mark = $['flight-path'];
    Object.assign(f.path, { on: true, x: 210, y: 180, danger: true });
    again();
    expect(mark.at).toEqual({ 'data-on': true, 'data-danger': true, transform: 'translate3d(210.0px, 180.0px, 0)' });
    expect(again()).toBe(0);
    f.path.danger = false;
    again();
    expect(mark.at['data-danger']).toBe(false);
    f.path.on = false;
    again();
    expect(mark.at['data-on']).toBe(false);
  });
  it('draws no arrow for a threat (the pick’s is the one), and a mate’s at the edge, named', () => {
    const { threats, mates, f, again } = setUp();
    f.threats.n = 1;
    Object.assign(f.threats.at[0], { x: 720, y: 2000, z: 10 });
    f.mates.n = 1;
    Object.assign(f.mates.at[0], { x: 2000, y: 450, z: -50, name: 'M1' });
    again();
    expect(threats.map((t) => t.n)).toEqual([0, 0, 0]); // (nothing written to a threat's element: none is asked for)
    expect(mates.map((t) => t.at['data-on'])).toEqual([true, false, false, false]);
    expect([mates[0].at.transform, mates[0].at['--a'], mates[0].firstChild.at.text]).toEqual(['translate3d(28.0px, 450.0px, 0)', '-3.142rad', 'M1']);
  });
  it('keeps the pick’s tag on the screen at the edge: set in from the side, over the arrow by the foot', () => {
    const { $, f, again } = setUp();
    const at = (x, y) => (Object.assign(f.lock, { x, y }), again(), ['data-off', 'data-east', 'data-west', 'data-south'].map((k) => $.lock.at[k]));
    expect(at(2000, 450)).toEqual([true, true, false, false]);
    expect(at(-600, 450)).toEqual([true, false, true, false]);
    expect(at(720, 2000)).toEqual([true, false, false, true]);
    expect(at(700, 400)).toEqual([false, false, false, false]);
  });
  it('leaves a null part, and the hp flag while tough is null; sets data-static', () => {
    const { root, mates, $, f, again } = setUp();
    f.mates.n = 1;
    Object.assign(f.mates.at[0], { x: 2000, y: 450, z: 10, name: 'M1' });
    again();
    const before = mates[0].n;
    Object.assign(f, { mates: null, static: true });
    Object.assign(f.lock, { tough: null, hp: 0.1 });
    again();
    expect([mates[0].n, mates[0].at['data-on'], $.lock.at['data-tough'], $.lock.at['--hp'], root.at['data-static']]).toEqual([before, true, true, '0.667', true]);
  });
  it('marks the way’s tag hushed while the pick’s tag stands by the reticle (one tag at the sight)', () => {
    const { $, f, again } = setUp();
    Object.assign(f.nav, { on: true, x: 740, y: 460, z: 30, r: 40, way: false, name: 'Selix', dist: 5, text: null, hush: true });
    again();
    expect([$.nav.at['data-hush'], $['nav-name'].at.text]).toEqual([true, 'Selix']);
    f.nav.hush = false;
    again();
    expect($.nav.at['data-hush']).toBe(false);
  });
  it('writes only what changed: none for the same record, five a frame with a lock held', () => {
    const { $, f, again } = setUp();
    const n = total;
    expect([again(), total]).toEqual([0, n]);
    f.reticle.hot = false;
    expect(again()).toBe(1);
    Object.assign(f.reticle, { x: 721.04 });
    Object.assign(f.lock, { x: 701, r: 95.2, dist: 13.2 });
    Object.assign(f.lead, { x: 711.06 });
    expect([again(), $.lock.at['--r'], $['lock-dist'].at.text, $.lead.at.transform]).toEqual([5, '95px', '13', 'translate3d(711.1px, 440.0px, 0)']);
  });
});

describe('the cluster’s parts (moved from galaxy/cluster.test.js)', () => {
  // (a stand-in for each element, with the calls the writers make)
  const clusterEl = () => {
    const attrs = new Set();
    const vars = new Map();
    const vals = new Map();
    return {
      textContent: '',
      hidden: false,
      dataset: {},
      style: { setProperty: (k, v) => vars.set(k, v), getPropertyValue: (k) => vars.get(k) ?? '' },
      toggleAttribute: (n, on) => (on ? attrs.add(n) : attrs.delete(n)),
      hasAttribute: (n) => attrs.has(n),
      setAttribute: (n, v) => vals.set(n, String(v)),
      getAttribute: (n) => vals.get(n) ?? null,
      sets: () => vals.size,
    };
  };
  // (the cluster's blocks, the kit's vitals and arms, and the parts round it: the altitude, the wanted strip, the radar)
  const PARTS = ['.fc-lamps', '.fc-lamps-word', '.hud-vitals', '.hud-vitals-n', '.hud-arms', '.hud-arms-name', '.fc-speed', '.fc-speed-n', '.fc-kills-n', '.fc-target', '.fc-target-name', '.fc-target-dist', '.fc-target-hp', '.fc-target-side', '.universe-alt', '.universe-wanted', '.universe-wanted-word', '.universe-wanted-bounty', '.fc-radar', '.fc-auto', '.universe-autofire'];
  const MANY = { '.fc-lamp': 4, '.hud-arms-line': 3, '.hud-arms-pip': 8, '.universe-wanted-stars i': 5 };
  // (the map: the overlay's parent, holding the cluster, which is itself here)
  const clusterDom = () => {
    const parts = Object.fromEntries(PARTS.map((s) => [s, clusterEl()]));
    const many = Object.fromEntries(Object.entries(MANY).map(([s, n]) => [s, Array.from({ length: n }, clusterEl)]));
    const root = { ...clusterEl(), many, querySelectorAll: (s) => many[s] ?? [] };
    root.querySelector = (s) => (s === '.hud-cluster' ? root : (parts[s] ?? null));
    return root;
  };
  const laser = { name: 'Laser cannons', line: 'primary', index: 0, ammo: 0, max: 0, filling: 0 };
  const mapOverlay = (map) => ({ ...clusterEl(), parentElement: map, querySelector: () => null, querySelectorAll: () => [] });
  const fv = (frame, o = {}) => {
    const x = { on: true, shield: 82, low: false, speed: 6, top: 12, boosting: false, kills: 3, lock: null, arms: laser, ...o };
    frame.cluster = { on: x.on, vitals: { value: x.shield, max: 100, low: x.low }, arms: x.arms, abilities: null };
    frame.speed = { v: x.speed, top: x.top, boosting: x.boosting, set: x.set ?? null, nudging: x.nudging ?? false };
    frame.kills = x.kills;
    frame.target = x.lock;
    return frame;
  };
  // (one writer and one frame a case, as a map has them; place(o) a frame)
  const setUpCluster = (draw) => {
    const root = clusterDom();
    const hud = createFlightHud({ distText, ...(draw ? { draw } : {}) });
    const overlay = mapOverlay(root);
    const frame = createFrame();
    const place = (o) => (hud.place(overlay, fv(frame, o)), hud.writes);
    return { root, hud, frame, place, overlay };
  };

  it('lights a lamp a system: out only while one is hurt, amber under 0.6, red under 0.25, the worst one’s word beside', () => {
    const { root, frame, place } = setUpCluster();
    const lamps = root.many['.fc-lamp'];
    const row = root.querySelector('.fc-lamps');
    const word = root.querySelector('.fc-lamps-word');
    const read = () => [row.hasAttribute('data-on'), lamps.map((l) => (l.hasAttribute('data-red') ? 'red' : l.hasAttribute('data-amber') ? 'amber' : 'sound')).join(' '), word.textContent];
    frame.damage = { engines: 1, wings: 1, guns: 1, shields: 1 };
    place();
    expect(read()).toEqual([false, 'sound sound sound sound', '']);
    Object.assign(frame.damage, { wings: 0.8 }); // (hurt, not yet amber: the row out, no word)
    place();
    expect(read()).toEqual([true, 'sound sound sound sound', '']);
    Object.assign(frame.damage, { engines: 0.404, guns: 0.2, shields: 0.6 });
    place();
    expect(read()).toEqual([true, 'amber sound red sound', 'Guns 20%']);
    expect(place()).toBe(0); // (the same again: nothing written)
    Object.assign(frame.damage, { guns: 0.9 });
    place();
    expect(read()).toEqual([true, 'amber sound sound sound', 'Engines 40%']);
    frame.damage = null; // (on foot: left as it was)
    expect(place()).toBe(0);
  });
  it('says how far the target is as the lock’s bracket does (frame.js’s distText)', () => {
    const { root, place } = setUpCluster();
    const said = (dist) => (place({ lock: { name: 'TIE Fighter', dist, tough: false, hp: 0 } }), root.querySelector('.fc-target-dist').textContent);
    expect([0.04, 9.26, 9.96, 14.2, 160.5, 1234.4].map(said)).toEqual(['0.0', '9.3', '10.0', '14', '161', '1234']);
    expect(said(9.96)).toBe(distText(9.96));
  });
  it('writes the ship', () => {
    const { root, place } = setUpCluster();
    place();
    expect(root.hasAttribute('data-on')).toBe(true);
    expect(root.querySelector('.hud-vitals-n').textContent).toBe('82%');
    expect(root.querySelector('.hud-vitals').style.getPropertyValue('--v')).toBe('0.82');
    expect(root.querySelector('.fc-speed').style.getPropertyValue('--v')).toBe('0.5');
    expect(root.querySelector('.fc-speed-n').textContent).toBe('SPD 60');
    expect(root.querySelector('.fc-kills-n').textContent).toBe('3');
  });
  it('marks the fight’s one state on the cluster and the overlay, written only when it changes', () => {
    let now = 0;
    const root = clusterDom();
    const hud = createFlightHud({ distText, clock: () => now });
    const overlay = mapOverlay(root);
    const frame = createFrame();
    const place = (o) => hud.place(overlay, fv(frame, o));
    place();
    expect([root.getAttribute('data-state'), overlay.getAttribute('data-state')]).toEqual(['calm', 'calm']);
    now = 16;
    place();
    expect(hud.writes).toBe(0); // (the same state, and the same of all else: nothing written this frame)
    frame.reticle.hit = true; // (a shot of yours lands)
    now = 32;
    place();
    expect([root.getAttribute('data-state'), overlay.getAttribute('data-state')]).toEqual(['fight', 'fight']);
    frame.reticle.hit = false;
    frame.incoming.on = true; // (and a missile on you)
    now = 48;
    place();
    expect(root.getAttribute('data-state')).toBe('critical');
    expect(fightState()).toBe('critical'); // (and the scenes read it: ../fightState.js)
    frame.incoming.on = false;
    frame.damage = { engines: 1, wings: 0.2, guns: 1, shields: 1 }; // (a system out: under the lamps' red line)
    now = 64;
    place();
    expect(root.getAttribute('data-state')).toBe('critical');
    frame.damage = { engines: 1, wings: 0.3, guns: 1, shields: 1 };
    now = 80;
    place();
    expect(root.getAttribute('data-state')).toBe('fight');
    now = 80 + 6000 + 2000 + 1;
    place();
    expect(root.getAttribute('data-state')).toBe('calm');
    expect(fightState()).toBe('calm');
  });

  // (the combat UI's flight screen, piece 2: the map's own root carries the state too, once a change, so parts outside
  // the cluster and the overlay (the comms, the hold, the help, the view switch) can give way by it)
  it('marks the state on the map’s own root as well, written only when it changes', () => {
    let now = 0;
    const cluster = clusterDom();
    const map = { ...clusterEl(), querySelector: (s) => cluster.querySelector(s), querySelectorAll: (s) => cluster.querySelectorAll(s) };
    let n = 0;
    const set = map.setAttribute;
    map.setAttribute = (k, v) => (k === 'data-state' && n++, set(k, v));
    const hud = createFlightHud({ distText, clock: () => now });
    const overlay = mapOverlay(map);
    const frame = createFrame();
    const place = () => hud.place(overlay, fv(frame));
    place();
    now = 16;
    place();
    expect([map.getAttribute('data-state'), n, map.getAttribute('data-away')]).toEqual(['calm', 1, '']);
    frame.reticle.hit = true;
    now = 32;
    place();
    frame.reticle.hit = false;
    now = 48;
    place();
    expect([map.getAttribute('data-state'), cluster.getAttribute('data-state'), n]).toEqual(['fight', 'fight', 2]);
    expect(map.getAttribute('data-away')).toBe(AWAY.fight); // (what gives way in it, from presence's table alone)
  });

  it('marks down while your ship is lost, and everything that gives way away', () => {
    let now = 0;
    const cluster = clusterDom();
    const map = { ...clusterEl(), querySelector: (s) => cluster.querySelector(s), querySelectorAll: (s) => cluster.querySelectorAll(s) };
    const hud = createFlightHud({ distText, clock: () => now });
    const overlay = mapOverlay(map);
    const frame = createFrame();
    frame.lost = true;
    hud.place(overlay, fv(frame));
    expect([map.getAttribute('data-state'), map.getAttribute('data-away')]).toEqual(['down', AWAY.down]);
    frame.lost = false;
    now = 16;
    hud.place(overlay, fv(frame));
    expect(map.getAttribute('data-state')).not.toBe('down');
  });

  it('lights the AUTO lamp while auto-fire is on, written only when it changes', () => {
    const { root, frame, place } = setUpCluster();
    const lamp = root.querySelector('.fc-auto');
    frame.autoFire = true;
    place();
    const btn = root.querySelector('.universe-autofire');
    expect(lamp.hasAttribute('data-on')).toBe(true);
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(place()).toBe(0);
    frame.autoFire = false;
    place();
    expect(lamp.hasAttribute('data-on')).toBe(false);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    expect(createFrame().autoFire).toBe(false);
  });

  it('flags low shields and the boost', () => {
    const { root, place } = setUpCluster();
    place({ shield: 20, low: true, boosting: true });
    expect(root.querySelector('.hud-vitals').hasAttribute('data-low')).toBe(true);
    expect(root.querySelector('.fc-speed').hasAttribute('data-boost')).toBe(true);
    place();
    expect(root.querySelector('.hud-vitals').hasAttribute('data-low')).toBe(false);
    expect(root.querySelector('.fc-speed').hasAttribute('data-boost')).toBe(false);
  });
  it('marks the throttle set, only while there is one', () => {
    const { root, place } = setUpCluster();
    const bar = () => root.querySelector('.fc-speed');
    place();
    expect(bar().hasAttribute('data-set')).toBe(false);
    place({ set: 6 });
    expect(bar().hasAttribute('data-set')).toBe(true);
    expect(bar().style.getPropertyValue('--set')).toBe('0.5');
    place({ set: 99 });
    expect(bar().style.getPropertyValue('--set')).toBe('1');
    place({ set: Number.NaN });
    expect(bar().hasAttribute('data-set')).toBe(false);
  });
  it('says the speed set while the touch stick moves it (SET), and the speed again once the thumb lifts', () => {
    const { root, place } = setUpCluster();
    const bar = () => root.querySelector('.fc-speed');
    const said = () => root.querySelector('.fc-speed-n').textContent;
    place({ set: 6.24, nudging: true });
    expect(said()).toBe('SET 62');
    expect(bar().hasAttribute('data-nudge')).toBe(true);
    place({ set: 6.24, nudging: false });
    expect(said()).toBe('SPD 60');
    expect(bar().hasAttribute('data-nudge')).toBe(false);
    // (no set, no readout: nudging means nothing without Set it)
    place({ nudging: true });
    expect(said()).toBe('SPD 60');
    expect(bar().hasAttribute('data-nudge')).toBe(false);
  });
  it('says the target’s side on its card, the law’s own as Law, and whether it’s after you', () => {
    const { root, place } = setUpCluster();
    const card = () => root.querySelector('.fc-target');
    const side = () => root.querySelector('.fc-target-side').textContent;
    const lock = (o) => ({ name: 'TIE Fighter', dist: 12, tough: false, hp: 0, side: 'foe', law: false, onYou: false, ...o });
    place({ lock: lock({ onYou: true }) });
    expect([side(), card().hasAttribute('data-on-you'), card().hasAttribute('data-friend')]).toEqual(['Foe', true, false]);
    place({ lock: lock({ side: 'friend' }) });
    expect([side(), card().hasAttribute('data-on-you'), card().hasAttribute('data-friend')]).toEqual(['Friend', false, true]);
    place({ lock: lock({ side: 'neutral' }) });
    expect([side(), card().hasAttribute('data-neutral')]).toEqual(['Neutral', true]);
    place({ lock: lock({ law: true }) });
    expect(side()).toBe('Law');
  });
  it('writes the target, and clears it', () => {
    const { root, place } = setUpCluster();
    place({ lock: { name: 'TIE Interceptor', dist: 14.2, tough: true, hp: 0.5 } });
    expect(root.querySelector('.fc-target').hasAttribute('data-on')).toBe(true);
    expect(root.querySelector('.fc-target-name').textContent).toBe('TIE Interceptor');
    expect(root.querySelector('.fc-target-dist').textContent).toBe('14');
    expect(root.querySelector('.fc-target-hp').style.getPropertyValue('--v')).toBe('0.5');
    expect(root.querySelector('.fc-target-hp').hasAttribute('data-on')).toBe(true);
    place();
    expect(root.querySelector('.fc-target').hasAttribute('data-on')).toBe(false);
  });
  // (the HUD's cost, combat UI: a part the sheet hides is not written; the quiet HUD hides the target's card, whose
  // range the lock's tag already says, and writing both set the browser's style work going twice a frame)
  it('writes nothing to the target’s card while the quiet HUD hides it, and the card whole once it shows', () => {
    const classes = new Set(['fc', 'fc-quiet']);
    const { root, place } = setUpCluster();
    root.classList = { contains: (c) => classes.has(c) };
    const card = root.querySelector('.fc-target');
    const dist = root.querySelector('.fc-target-dist');
    const lock = (d) => ({ name: 'TIE Fighter', dist: d, tough: false, hp: 0, side: 'foe' });
    place({ lock: lock(14.2) });
    place({ lock: lock(12.1) });
    expect([card.hasAttribute('data-on'), dist.textContent, place({ lock: lock(12.1) })]).toEqual([false, '', 0]);
    classes.add('fc-foot'); // (on foot the card shows, quiet or not)
    place({ lock: lock(12.1) });
    expect([card.hasAttribute('data-on'), dist.textContent]).toEqual([true, '12']);
    classes.delete('fc-foot');
    place({ lock: lock(9.1) });
    classes.delete('fc-quiet');
    place({ lock: lock(9.1) });
    expect([card.hasAttribute('data-on'), dist.textContent, root.querySelector('.fc-target-name').textContent]).toEqual([true, '9.1', 'TIE Fighter']);
  });
  it('makes a range’s words once when the lock and the card say the same range', () => {
    let made = 0;
    const counted = (d) => (made++, distText(d));
    const root = clusterDom();
    const hud = createFlightHud({ distText: counted });
    const lockDist = clusterEl();
    const marks = { '.universe-lock': clusterEl(), '.universe-lock-dist': lockDist };
    const overlay = { ...clusterEl(), parentElement: root, querySelector: (c) => marks[c] ?? null, querySelectorAll: () => [] };
    const frame = Object.assign(createFrame(), { rect: { x: 0, y: 0, w: 1440, h: 900 } });
    Object.assign(frame.lock, { on: true, x: 700, y: 400, r: 40, name: 'TIE', dist: 12.3, text: null, tough: null });
    fv(frame, { lock: { name: 'TIE', dist: 12.3, tough: false, hp: 0 } });
    hud.place(overlay, frame);
    expect([made, lockDist.textContent, root.querySelector('.fc-target-dist').textContent]).toEqual([1, '12', '12']);
  });
  it('writes the primary line, with no rack under it', () => {
    const { root, place } = setUpCluster();
    place();
    expect(root.querySelector('.hud-arms').hasAttribute('data-on')).toBe(true);
    expect(root.querySelector('.hud-arms-name').textContent).toBe('Laser cannons');
    expect(root.many['.hud-arms-line'].map((l) => l.hasAttribute('data-on'))).toEqual([true, false, false]);
    expect(root.many['.hud-arms-pip'].every((p) => p.hidden)).toBe(true);
  });
  it('shows no hull bar for a one-hit fighter', () => {
    const { root, place } = setUpCluster();
    place({ lock: { name: 'TIE Fighter', dist: 9.26, tough: false, hp: 0 } });
    expect(root.querySelector('.fc-target-dist').textContent).toBe('9.3');
    expect(root.querySelector('.fc-target').hasAttribute('data-on')).toBe(true);
    expect(root.querySelector('.fc-target-hp').hasAttribute('data-on')).toBe(false);
  });
  it('hides when not flying, and writes nothing it already wrote', () => {
    const { root, place } = setUpCluster();
    place();
    const n = root.querySelector('.hud-vitals-n');
    n.textContent = 'tampered';
    place();
    expect(n.textContent).toBe('tampered'); // (unchanged value: no write)
    place({ on: false });
    expect(root.hasAttribute('data-on')).toBe(false);
  });
  it('writes the altitude and wanted parts, and leaves a null one', () => {
    const { root, frame, place } = setUpCluster();
    frame.alt = { on: true, alt: 0.25, moving: true };
    frame.wanted = { on: true, stars: 2, word: 'Wanted', search: false, bounty: 450 };
    place();
    const alt = root.querySelector('.universe-alt');
    const wanted = root.querySelector('.universe-wanted');
    expect([alt.hasAttribute('data-on'), alt.hasAttribute('data-moving'), alt.style.getPropertyValue('--alt')]).toEqual([true, true, '0.250']);
    expect([wanted.hasAttribute('data-on'), root.many['.universe-wanted-stars i'].map((i) => i.hasAttribute('data-lit')), root.querySelector('.universe-wanted-word').textContent, root.querySelector('.universe-wanted-bounty').textContent]).toEqual([true, [true, true, false, false, false], 'Wanted', '450 ¢']);
    frame.alt = null;
    frame.wanted = null;
    expect([place(), alt.style.getPropertyValue('--alt')]).toEqual([0, '0.250']);
  });
  it('finds the parts again when they come back as new ones (on foot and back in a ship)', () => {
    const root = clusterDom();
    const hud = createFlightHud({ distText });
    const overlay = mapOverlay(root);
    const frame = createFrame();
    hud.place(overlay, fv(frame));
    const old = root.querySelector('.fc-speed-n');
    // (on foot the speed's parts go; back in a ship they're new elements)
    old.isConnected = false;
    const fresh = clusterEl();
    const q = root.querySelector;
    root.querySelector = (c) => (c === '.fc-speed-n' ? fresh : q(c));
    hud.place(overlay, fv(frame, { speed: 7 }));
    expect([fresh.textContent, old.textContent]).toEqual(['SPD 70', 'SPD 60']);
  });
  it('draws the radar only when its part is there', () => {
    const calls = [];
    const { root, frame, place } = setUpCluster((...a) => calls.push(a));
    const P = [{ x: 0.1, y: 0.5, kind: 'hostile' }];
    frame.radar = { points: P, range: 40, dpr: 1 };
    place();
    expect(calls).toEqual([[root.querySelector('.fc-radar'), P, { range: 40, dpr: 1 }]]);
    frame.radar = null;
    place();
    expect(calls.length).toBe(1);
  });
});
