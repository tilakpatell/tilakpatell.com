import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { EVENTS } from '../director';
import { MAW } from '../maw';
import { noseOf } from '../ship';
import { SIDES } from '../sides';
import { EVENT } from '../words';
import { createSweepsPlay } from './playSweeps';
import { COMETPASS, TIDAL, stormPast } from './sweeps';
import { zonesAround } from './zones';

// The sweeps played, with fakes for the scene's set pieces (the comet), its
// rocks, its traffic and its state: the shields drained in a storm front as
// lane 4a's storms drain them, the comet's pass and its ice, and the pull
// of a black hole.

const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const seeded = (seed = 21) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const DT = 0.05;
const maw = (d, dir = [0.6, 0, 0.8]) => MAW.at.map((v, k) => v + dir[k] * d);

function rig({ at = [2e5, 300, -1e5], heading = 0.7, pitch = 0, reduced = false, traffic = true } = {}) {
  const r = {};
  r.group = new THREE.Group();
  r.st = { ship: { x: at[0], y: at[1], z: at[2], heading, pitch, bank: 0, speed: 0 }, shield: 100, hitAt: -1, clock: 0, static: 0, shake: 0 };
  let going = false;
  r.comet = {
    end: vi.fn(() => (going = false)),
    get going() {
      return going;
    },
  };
  r.pieces = {
    comet: vi.fn(() => {
      going = true;
      return r.comet;
    }),
    get cometAt() {
      return going ? new THREE.Vector3(...at) : null;
    },
  };
  r.meteors = { storm: vi.fn(() => true), count: 0 };
  r.traffic = traffic ? { pulled: vi.fn(() => true) } : null;
  r.deps = { group: r.group, pieces: r.pieces, meteors: r.meteors, traffic: r.traffic, reduced, state: () => r.st, side: () => SIDES.starwars, emit: vi.fn(), note: vi.fn(), prepare: vi.fn(), solids: () => [], hurt: vi.fn() };
  r.p = createSweepsPlay(r.deps);
  r.ctx = (o = {}) => ({ side: SIDES.starwars, here: { system: null, holder: null, core: false }, zones: zonesAround(new Map(), [r.st.ship.x, r.st.ship.y, r.st.ship.z]), life: null, solids: [], force: false, rand: seeded(), budget: { events: 3 }, at: null, ...o });
  // the frames, the scene's clock with them
  r.run = (s, live = () => r.st.ship) => {
    let moving = false;
    for (let k = 0; k < Math.round(s / DT); k++) {
      r.st.clock += DT;
      if (r.p.update(DT, r.st.clock, live(), r.ctx())) moving = true;
    }
    return moving;
  };
  r.shown = () => r.group.children.filter((o) => o.visible);
  return r;
}

describe('the sweeps played', () => {
  it('plays the three, holding the director while each runs, with nothing shown before a start', () => {
    const r = rig();
    expect(r.p.kinds).toEqual(['stormfront', 'cometpass', 'tidal']);
    expect(r.shown()).toHaveLength(0);
    expect(r.p.running()).toEqual([]);
    expect(r.p.count).toBe(0);
    expect(r.p.busy).toBe(false);
    expect(r.p.pull(r.st.ship)).toBeNull();
    expect(r.p.start('remover', r.st.ship, r.ctx())).toBe(false);
    expect(r.p.start('stormfront', null, r.ctx())).toBe(false);
  });
});

describe('an ion storm front, played', () => {
  it('drains the shields inside it by lane 4a’s rule, the regen waiting, the HUD scrambled, with no hit', () => {
    const r = rig();
    expect(r.p.start('stormfront', r.st.ship, r.ctx())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'stormfront', name: EVENT.name.stormfront, big: true });
    expect(run.from).toEqual([r.st.ship.x, r.st.ship.y, r.st.ship.z]);
    expect(r.p.busy).toBe(EVENTS.stormfront.holds);
    expect(r.shown()).toHaveLength(1);
    expect(r.deps.prepare).toHaveBeenCalledTimes(1);
    expect(r.p.start('stormfront', r.st.ship, r.ctx())).toBe(false); // (one at a time)
    // (in its middle: inside it a second, as it moves on)
    const mid = r.p.running()[0].at;
    r.st.ship = { ...r.st.ship, x: mid[0], y: mid[1], z: mid[2] };
    expect(r.run(1)).toBe(true);
    expect(r.st.shield).toBeCloseTo(96, 6);
    expect(r.st.hitAt).toBe(r.st.clock);
    expect(r.st.static).toBeGreaterThan(0);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.storm);
    expect(r.deps.note).toHaveBeenCalledTimes(1); // (said once, the first time you're in it)
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'stormfront' });
    // (never down past lane 4a's floor)
    r.st.shield = 11;
    r.run(1);
    expect(r.st.shield).toBe(10);
    expect(r.deps.hurt).not.toHaveBeenCalled();
    expect(r.deps.emit.mock.calls.some(([e]) => e.type === 'laser')).toBe(false);
  });

  it('holds the HUD still for a visitor who asks for less motion, but drains all the same', () => {
    const r = rig({ reduced: true });
    r.p.start('stormfront', r.st.ship, r.ctx());
    const mid = r.p.running()[0].at;
    r.st.ship = { ...r.st.ship, x: mid[0], y: mid[1], z: mid[2] };
    r.run(1);
    expect(r.st.static).toBe(0);
    expect(r.st.shield).toBeCloseTo(96, 6);
  });

  it('comes into sight before reaching the ship and dims as its trailing edge recedes', () => {
    const r = rig();
    r.p.start('stormfront', r.st.ship, r.ctx());
    const opacity = r.shown()[0].material.uniforms.uPresence;
    expect(opacity.value).toBe(0);
    r.run(1);
    expect(opacity.value).toBeGreaterThan(0);
    expect(opacity.value).toBeLessThan(1);
    const front = r.p.front();
    let end = 0;
    while (!stormPast(front, end, [r.st.ship.x, r.st.ship.y, r.st.ship.z])) end += DT;
    r.run(end - 2);
    expect(opacity.value).toBeGreaterThan(0);
    expect(opacity.value).toBeLessThan(1);
  });

  it('is let go once it’s swept past you, its look hidden', () => {
    const r = rig();
    r.p.start('stormfront', r.st.ship, r.ctx());
    let s = 0;
    const front = r.p.front();
    while (!stormPast(front, s, [r.st.ship.x, r.st.ship.y, r.st.ship.z]) && s < 120) s += DT;
    r.run(s + DT * 4);
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
    expect(r.st.shield).toBeLessThan(100); // (it went over the ship on its way)
  });

  it('is let go after the most its row lasts, gone past or not, and hidden by a clear or a drop', () => {
    const r = rig();
    r.p.start('stormfront', r.st.ship, r.ctx());
    r.run(EVENTS.stormfront.lasts[1] + 1, () => null);
    expect(r.p.running()).toEqual([]);
    r.p.start('stormfront', r.st.ship, r.ctx());
    r.p.clear();
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
    r.p.start('stormfront', r.st.ship, r.ctx());
    r.p.drop(r.p.running()[0].id);
    expect(r.p.running()).toEqual([]);
    expect(r.shown()).toHaveLength(0);
  });
});

describe('a comet’s close pass, played', () => {
  it('is the set pieces’ comet on its close pass, then a shower of ice along its way', () => {
    const r = rig();
    expect(r.p.start('cometpass', r.st.ship, r.ctx())).toBe(true);
    expect(r.pieces.comet).toHaveBeenCalledTimes(1);
    const [ship, o] = r.pieces.comet.mock.calls[0];
    expect(ship).toBe(r.st.ship);
    const { pass } = o;
    expect(pass.life).toBe(COMETPASS.life);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'cometpass', big: false });
    expect(run.at).toEqual(pass.closest);
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'cometpass' });
    // (the ice comes off it a few seconds short of its closest)
    r.run(pass.at - COMETPASS.shed - 0.5);
    expect(r.meteors.storm).not.toHaveBeenCalled();
    r.run(1);
    expect(r.meteors.storm).toHaveBeenCalledTimes(1);
    const [, , solids, ice] = r.meteors.storm.mock.calls[0];
    expect(solids).toEqual([]);
    expect(ice).toMatchObject({ look: 'ice', damage: COMETPASS.damage, n: COMETPASS.shards });
    const [from, to] = ice.lane;
    expect(len(from, pass.from.map((v, k) => v + pass.vel[k] * (pass.at - COMETPASS.shed)))).toBeLessThan(1e-6);
    expect(len(from.map((v, k) => (v + to[k]) / 2), pass.closest)).toBeLessThan(1);
    r.run(5);
    expect(r.meteors.storm).toHaveBeenCalledTimes(1); // (once)
    // (over when the comet's gone)
    r.comet.end();
    r.run(DT);
    expect(r.p.running()).toEqual([]);
  });

  it('won’t take a comet that’s already going, nor go with no room, and ends its own comet on a clear', () => {
    const r = rig();
    r.pieces.comet(r.st.ship);
    expect(r.p.start('cometpass', r.st.ship, r.ctx())).toBe(false);
    r.comet.end();
    expect(r.p.start('cometpass', r.st.ship, r.ctx({ solids: [{ id: 'wall', at: [r.st.ship.x, r.st.ship.y, r.st.ship.z], r: 5000 }] }))).toBe(false);
    expect(r.p.running()).toEqual([]);
    expect(r.p.start('cometpass', r.st.ship, r.ctx())).toBe(true);
    r.comet.end.mockClear();
    r.p.clear();
    expect(r.comet.end).toHaveBeenCalledTimes(1);
    expect(r.p.running()).toEqual([]);
  });
});

describe('a black hole’s tidal pull, played', () => {
  it('pulls by the hole’s tide while it lasts, shakes the ship by it, and drags debris and a ship in', () => {
    const p = maw(3 * MAW.reach);
    const r = rig({ at: p });
    expect(r.p.start('tidal', r.st.ship, r.ctx())).toBe(true);
    const [run] = r.p.running();
    expect(run).toMatchObject({ kind: 'tidal', big: true, at: MAW.at });
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.tidal);
    expect(r.deps.emit).toHaveBeenCalledWith({ type: 'event', id: 'tidal' });
    const g = r.p.pull(r.st.ship);
    expect(g.k).toBeGreaterThan(0);
    expect(g.k).toBeLessThanOrEqual(1);
    expect(r.p.pull({ ...r.st.ship, x: maw(0.8 * MAW.reach)[0], y: maw(0.8 * MAW.reach)[1], z: maw(0.8 * MAW.reach)[2] })).toBeNull();
    // (the debris along a lane that ends in it; a ship of the side's on another, shrinking at its end)
    const [, , , drag] = r.meteors.storm.mock.calls[0];
    expect(drag.lane[1]).toEqual(MAW.at);
    expect(drag.n).toBe(TIDAL.debris);
    expect(drag.look).toBeUndefined();
    const [lane, speed, side] = r.traffic.pulled.mock.calls[0];
    expect(lane).toHaveLength(3);
    expect(speed).toBe(TIDAL.speed);
    expect(side).toBe(SIDES.starwars);
    r.run(0.5);
    expect(r.st.shake).toBeCloseTo(0.3 * g.k, 2);
  });

  it('lets go after the most it lasts, or once you’re out of its reach', () => {
    const r = rig({ at: maw(3 * MAW.reach) });
    r.p.start('tidal', r.st.ship, r.ctx());
    r.run(EVENTS.tidal.lasts[1] + DT);
    expect(r.p.running()).toEqual([]);
    expect(r.p.pull(r.st.ship)).toBeNull();
    r.p.start('tidal', r.st.ship, r.ctx());
    const out = maw(6.5 * MAW.reach);
    r.st.ship = { ...r.st.ship, x: out[0], y: out[1], z: out[2] };
    r.run(DT);
    expect(r.p.running()).toEqual([]);
  });

  it('forced far from any black hole: a note, and nothing', () => {
    const r = rig({ at: [MAW.at[0] + 1e5, 0, MAW.at[2]] });
    expect(r.p.start('tidal', r.st.ship, r.ctx({ force: true }))).toBe(false);
    expect(r.deps.note).toHaveBeenCalledWith(EVENT.noHole);
    expect(r.p.running()).toEqual([]);
    expect(r.meteors.storm).not.toHaveBeenCalled();
    // (unforced, no word: the director never brings it there)
    r.deps.note.mockClear();
    expect(r.p.start('tidal', r.st.ship, r.ctx())).toBe(false);
    expect(r.deps.note).not.toHaveBeenCalled();
  });

  it('pulls with no traffic to drag in, and is still for a visitor who asks for less motion', () => {
    const r = rig({ at: maw(2 * MAW.reach), traffic: false, reduced: true });
    expect(r.p.start('tidal', r.st.ship, r.ctx())).toBe(true);
    r.run(0.5);
    expect(r.st.shake).toBe(0);
    expect(r.p.pull(r.st.ship).k).toBeGreaterThan(0);
    r.p.clear();
    expect(r.p.pull(r.st.ship)).toBeNull();
  });

  it('pulls a pitched ship the same', () => {
    const p = maw(2.5 * MAW.reach, [0, 0.6, 0.8]);
    const r = rig({ at: p, pitch: 0.9 });
    expect(noseOf(r.st.ship)[1]).toBeGreaterThan(0.5);
    expect(r.p.start('tidal', r.st.ship, r.ctx())).toBe(true);
    expect(r.p.pull(r.st.ship).k).toBeCloseTo(((1.5 / 2.5) ** 2), 6);
  });
});
