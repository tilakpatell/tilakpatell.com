import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createLedger } from '../../lib/npc/ledger';
import { lampOf } from './shipState';
import { PAD } from './bridgePlan';
import { BRANCHES, readBattle, reply } from './palpatineLines';
import {
  CLOSE, CONNECT, DIM, FLICKER, HOLO, KNEEL, PALPATINE_KEYS, PALPATINE_PAD, SCAN, beginTransmission, branchForKey,
  cameraPoseFor, chooseBranch, choicesOf, createTransmission, dimLamps, endTransmission, flickerOf, kneelClipTime,
  palpatineNear, readCallCount, recordCall, speakingOf, stepTransmission, toggleView, weightsOf,
} from './palpatineRules';

const run = (s, seconds, dt = 1 / 60) => {
  let out = s;
  for (let t = 0; t < seconds; t += dt) out = stepTransmission(out, dt);
  return out;
};
const battle = { who: 'vader', foesRemaining: 6, capitalsRemaining: 1, shieldsPct: 82, playerKills: 4, priorCalls: 0 };
const live = (ctx = battle) => run(beginTransmission(createTransmission(), ctx), CONNECT + 0.02);
const finish = (s) => run(s, 60);

// the port crew pit's hole in the bridge's deck, in world x, z (bridge.js's deck(), its shape turned flat)
const PIT = [[-1.2, 6.5], [-5.4, 6.5], [-5.4, -1.7], [-3.9, -3.5], [-1.2, -4.8]];
// the margin bridge.js's walkable() keeps from the pit's lip (its rail)
const RAIL = 0.28;
// Admiral Piett's post at the glass (people.js's START, ./deckPerson.js)
const PIETT_POST = [-1.6, -6.9];
const inside = ([x, z], poly) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
};
const toEdge = ([x, z], [ax, az], [bx, bz]) => {
  const dx = bx - ax;
  const dz = bz - az;
  const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - (ax + k * dx), z - (az + k * dz));
};
const fromPit = (p) => (inside(p, PIT) ? -1 : Math.min(...PIT.map((a, i) => toEdge(p, a, PIT[(i + 1) % PIT.length]))));
// within the bridge's forward round wall (bridge.js's walkable(): 7.91 m round the centre, ahead of it)
const inRoom = ([x, z]) => Math.hypot(x, Math.min(0, z)) < 7.91 - 0.2 && Math.abs(x) < 7.67 - 0.2;

describe('the Emperor’s pad', () => {
  it('is plain data, the bridge’s one plan’s (bridgePlan.js), the arch’s dais the same', () => {
    expect(PALPATINE_PAD).toBe(PAD);
    expect(PALPATINE_PAD.at).toEqual([-3.4, 0, -5.3]);
    expect(PALPATINE_PAD).toMatchObject({ radius: 0.85, reach: 2.15, mount: 0.17, stand: { x: -1.8, z: -5.6 } });
    expect(Object.isFrozen(PALPATINE_PAD) && Object.isFrozen(PALPATINE_PAD.stand)).toBe(true);
    expect(JSON.parse(JSON.stringify(PALPATINE_PAD))).toEqual({ ...PALPATINE_PAD, at: [...PALPATINE_PAD.at], stand: { ...PALPATINE_PAD.stand } });
  });
  it('kneels Vader wholly on the deck: clear of the port pit and its rail, Piett’s post and the emitter', () => {
    const { x, z } = PALPATINE_PAD.stand;
    expect(fromPit([x, z])).toBeGreaterThanOrEqual(KNEEL.reach + RAIL);
    // every point his kneel covers, round the stand
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 32) {
      const foot = [x + Math.cos(a) * KNEEL.reach, z + Math.sin(a) * KNEEL.reach];
      expect(fromPit(foot), `${foot}`).toBeGreaterThanOrEqual(RAIL);
      expect(inRoom(foot)).toBe(true);
    }
    expect(Math.hypot(PIETT_POST[0] - x, PIETT_POST[1] - z)).toBeGreaterThanOrEqual(KNEEL.reach + 0.6);
    expect(Math.hypot(PALPATINE_PAD.at[0] - x, PALPATINE_PAD.at[2] - z) - PALPATINE_PAD.radius).toBeGreaterThanOrEqual(0.5);
  });
  it('was moved off the lip it stood on: the old stand’s trailing foot was over the pit', () => {
    expect(inside([-1.96, -4.14], PIT)).toBe(true);
    expect(fromPit([-2.35, -4.45])).toBeLessThan(KNEEL.reach);
  });
  it('stands both of the kneel’s cameras in the room, off the pit and clear of Piett', () => {
    const third = cameraPoseFor(live(), 'vader').position;
    const first = cameraPoseFor(toggleView(live()), 'vader').position;
    for (const [px, , pz] of [third, first]) {
      expect(fromPit([px, pz])).toBeGreaterThanOrEqual(RAIL);
      expect(inRoom([px, pz])).toBe(true);
      expect(Math.hypot(PIETT_POST[0] - px, PIETT_POST[1] - pz)).toBeGreaterThan(0.6);
    }
    // and every place the camera passes on its way there
    for (let t = 0; t <= CONNECT; t += 0.1) {
      const [px, , pz] = cameraPoseFor(run(beginTransmission(createTransmission(), battle), t), 'vader').position;
      expect(fromPit([px, pz])).toBeGreaterThanOrEqual(RAIL);
    }
  });
  it('plays the recorded kneel by the call’s progress, settled at its end', () => {
    expect(KNEEL.clip).toBe('kneel.fix');
    expect(kneelClipTime(0)).toBe(0);
    expect(kneelClipTime(1)).toBe(KNEEL.settled);
    expect(kneelClipTime(0.5)).toBeCloseTo(KNEEL.settled / 2, 10);
    expect(kneelClipTime(NaN)).toBe(0);
  });
  it('faces its stand squarely toward the pad', () => {
    const { x, z, yaw } = PALPATINE_PAD.stand;
    const d = Math.hypot(-3.4 - x, -5.3 - z);
    expect(-Math.sin(yaw)).toBeCloseTo((-3.4 - x) / d, 10);
    expect(-Math.cos(yaw)).toBeCloseTo((-5.3 - z) / d, 10);
    expect(d).toBeLessThan(PALPATINE_PAD.reach);
  });
  it('is offered only on the bridge, within reach, to one facing it', () => {
    const { x, z, yaw } = PALPATINE_PAD.stand;
    expect(palpatineNear('bridge', x, z, yaw, true)).toBe('palpatine');
    expect(palpatineNear('corridor', x, z, yaw, true)).toBeNull();
    expect(palpatineNear('bridge', x, z, yaw + Math.PI, true)).toBeNull();
    expect(palpatineNear('bridge', 0, 5.48, 0, true)).toBeNull();
    // (2.1 m off to starboard on the deck, facing it; 2.2 m is past the reach)
    expect(palpatineNear('bridge', -3.4 + 2.1, -5.3, Math.PI / 2, true)).toBe('palpatine');
    expect(palpatineNear('bridge', -3.4 + 2.2, -5.3, Math.PI / 2, true)).toBeNull();
    // (the same 2.1 m aft is over the port pit: never offered from in it)
    expect(palpatineNear('bridge', -3.4, -5.3 + 2.1, 0, true)).toBeNull();
    expect(palpatineNear('bridge', NaN, z, yaw, true)).toBeNull();
  });
  it('is never offered without the Emperor’s figure there to answer', () => {
    const { x, z, yaw } = PALPATINE_PAD.stand;
    expect(palpatineNear('bridge', x, z, yaw)).toBeNull();
    expect(palpatineNear('bridge', x, z, yaw, false)).toBeNull();
    expect(palpatineNear('bridge', x, z, yaw, 1)).toBeNull();
  });
  it('lays its keys out as data and binds none', () => {
    expect(PALPATINE_KEYS.choices.vader.map((c) => `${c.key}/${c.alt}`)).toEqual(['G/1', 'R/2', 'F/3', 'Q/4', 'E/Esc']);
    expect(PALPATINE_KEYS.choices.piett.map((c) => c.id)).toEqual(BRANCHES.piett.map((c) => c.id));
    expect(PALPATINE_KEYS).toMatchObject({ view: 'C', end: 'Escape' });
    expect(JSON.parse(JSON.stringify(PALPATINE_KEYS))).toEqual(PALPATINE_KEYS);
    for (const f of ['palpatineRules.js', 'palpatineHolo.js', 'palpatineLines.js']) {
      expect(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8'), f).not.toMatch(/addEventListener|onkeydown|keydown/);
    }
  });
});

describe('a transmission', () => {
  it('starts idle with the bridge fully lit and nothing drawn', () => {
    const s = createTransmission();
    expect(s.phase).toBe('idle');
    expect(s.weights).toMatchObject({ beamAlpha: 0, holoScaleY: 0, lightDim: 1, kneelProgress: 0 });
  });
  it('spins up over 1.1 s, dimming the lamps to 0.35 and kneeling Vader, then holds', () => {
    let s = beginTransmission(createTransmission(), battle);
    expect(s.phase).toBe('connecting');
    s = run(s, 0.55);
    expect(s.weights.lightDim).toBeLessThan(1);
    expect(s.weights.lightDim).toBeGreaterThan(DIM);
    expect(s.weights.kneelProgress).toBeGreaterThan(0);
    expect(s.weights.kneelProgress).toBeLessThan(1);
    expect(s.weights.interference).toBeGreaterThan(0.3);
    s = run(s, 0.6);
    expect(s.phase).toBe('active');
    expect(s.weights).toMatchObject({ beamAlpha: 1, holoScaleY: 1, lightDim: DIM, kneelProgress: 1 });
  });
  it('lands the figure past full height before it settles, never further than 6%', () => {
    let s = beginTransmission(createTransmission(), battle);
    let top = 0;
    for (let t = 0; t < CONNECT; t += 1 / 120) {
      s = stepTransmission(s, 1 / 120);
      top = Math.max(top, s.weights.holoScaleY);
      expect(s.weights.holoScaleY).toBeGreaterThanOrEqual(0);
    }
    expect(top).toBeGreaterThan(1);
    expect(top).toBeLessThan(1.06);
  });
  it('keeps every weight between nought and one through a whole call', () => {
    let s = beginTransmission(createTransmission(), battle);
    const keys = ['beamAlpha', 'interference', 'lightDim', 'kneelProgress', 'attention', 'speechProgress', 'nodWeight', 'gestureWeight'];
    for (let i = 0; i < 2000 && s.phase !== 'idle'; i++) {
      if (s.phase === 'active' && i === 300) s = chooseBranch(s, 'end');
      s = stepTransmission(s, 1 / 30);
      for (const k of keys) {
        expect(s.weights[k]).toBeGreaterThanOrEqual(0);
        expect(s.weights[k]).toBeLessThanOrEqual(1);
      }
    }
    expect(s.phase).toBe('idle');
  });
  it('stands Piett to attention instead of kneeling', () => {
    const s = live({ ...battle, who: 'piett' });
    expect(s.weights.kneelProgress).toBe(0);
    expect(s.weights.attention).toBe(1);
  });
  it('plays the opening line by line, the Emperor gesturing and nodding as he speaks', () => {
    let s = live();
    expect(speakingOf(s)).toMatchObject({ index: 0, by: 'vader' });
    expect(s.exchange[0].text).toBe('What is thy bidding, my master?');
    let gestured = 0;
    let nodded = 0;
    for (let i = 0; i < 900; i++) {
      s = stepTransmission(s, 1 / 60);
      gestured = Math.max(gestured, s.weights.gestureWeight);
      nodded = Math.max(nodded, s.weights.nodWeight);
    }
    expect(gestured).toBeGreaterThan(0.5);
    expect(nodded).toBeGreaterThan(0.5);
    expect(s.weights.speechProgress).toBe(1);
  });
  it('offers each of the five choices once, the end always', () => {
    let s = live();
    expect(choicesOf(s).map((c) => `${c.key}/${c.alt}`)).toEqual(['G/1', 'R/2', 'F/3', 'Q/4', 'E/Esc']);
    s = chooseBranch(s, 'G');
    expect(s.used).toEqual(['report']);
    expect(chooseBranch(s, '1')).toBe(s);
    s = chooseBranch(s, '2');
    s = chooseBranch(s, 'flagship');
    s = chooseBranch(s, 'q');
    expect(choicesOf(s).map((c) => c.id)).toEqual(['end']);
    expect(s.turn).toBe(4);
  });
  it('reads keys as the bridge sends them', () => {
    expect(branchForKey('vader', 'Escape').id).toBe('end');
    expect(branchForKey('piett', 'f').id).toBe('vader');
    expect(branchForKey('vader', 'Z')).toBeNull();
  });
  it('says goodbye on E and only then collapses, restoring the lamps', () => {
    let s = chooseBranch(live(), 'E');
    expect(s.leaving).toBe(true);
    expect(s.exchange.at(-1).by).toBe('emperor');
    expect(choicesOf(s)).toEqual([]);
    s = run(s, 1);
    expect(s.phase).toBe('active');
    s = finish(s);
    expect(s.phase).toBe('idle');
    expect(s.weights.lightDim).toBe(1);
  });
  it('collapses at once when ended, over 0.8 s, from wherever the beam stood', () => {
    let s = endTransmission(live());
    expect(s.phase).toBe('closing');
    s = run(s, CLOSE / 2);
    expect(s.weights.holoScaleY).toBeLessThan(1);
    expect(s.weights.lightDim).toBeGreaterThan(DIM);
    s = run(s, CLOSE / 2 + 0.05);
    expect(s.phase).toBe('idle');
    const early = endTransmission(run(beginTransmission(createTransmission(), battle), 0.1));
    expect(early.t).toBeGreaterThan(CLOSE * 0.8);
    expect(endTransmission(createTransmission()).phase).toBe('idle');
  });
  it('ignores a second call while one is open, and choices while none is', () => {
    const s = live();
    expect(beginTransmission(s, battle)).toBe(s);
    const idle = createTransmission();
    expect(chooseBranch(idle, 'G')).toBe(idle);
  });
});

describe('the Emperor reads the battle', () => {
  it('authorises a broadside when the shields hold, and only says no when they fail', () => {
    expect(chooseBranch(live(), 'R').orders.broadside).toBe(true);
    expect(chooseBranch(live({ ...battle, shieldsPct: 20 }), 'R').orders).toEqual({});
  });
  it('grants Vader his TIE once their capital ships fall, and never locks it while they stand', () => {
    const wait = chooseBranch(live({ ...battle, capitalsRemaining: 3 }), 'Q');
    expect(wait.orders).toEqual({});
    expect(wait.exchange.some((l) => l.by === 'emperor' && /go, if you must/.test(l.text))).toBe(true);
    expect(chooseBranch(live({ ...battle, capitalsRemaining: 1 }), 'Q').orders.launch).toBe(true);
  });
  it('only ever adds an order: no answer, in any battle, takes anything away', () => {
    const phases = ['calm', 'engaged', 'pressed', 'won'];
    for (const who of ['vader', 'piett']) {
      for (const battlePhase of phases) {
        for (const capitalsRemaining of [0, 1, 3]) {
          const b = readBattle({ battlePhase, capitalsRemaining, foesRemaining: battlePhase === 'won' ? 0 : 5, shieldsPct: battlePhase === 'pressed' ? 20 : 90, playerKills: 2 });
          for (const c of BRANCHES[who].filter((x) => x.id !== 'end')) {
            for (const v of Object.values(reply(who, c.id, b).orders)) expect(v === true || (typeof v === 'string' && v.length > 0), `${who} ${c.id} ${battlePhase}`).toBe(true);
          }
        }
      }
    }
    // a grant kept through the rest of the call
    let s = chooseBranch(live({ ...battle, capitalsRemaining: 1 }), 'Q');
    s = chooseBranch(s, 'R', { ...battle, shieldsPct: 10 });
    expect(s.orders).toEqual({ launch: true });
  });
  it('reads the battle afresh when the bridge hands it a new one', () => {
    const s = chooseBranch(live(), 'G', { ...battle, foesRemaining: 0, playerKills: 9 });
    expect(s.battle.phase).toBe('won');
    expect(s.exchange[0].text).toContain('Nine');
  });
  it('warns Piett not to fail Lord Vader', () => {
    const s = chooseBranch(live({ ...battle, who: 'piett' }), 'F');
    expect(s.exchange.some((l) => l.by === 'emperor' && /Do not fail him/.test(l.text))).toBe(true);
  });
  it('remarks on how often he has been called, in a line that can be recorded once', () => {
    const s = live({ ...battle, priorCalls: 4 });
    expect(s.exchange.some((l) => l.id === 'emp.vader.often')).toBe(true);
  });
});

describe('the camera', () => {
  it('frames Vader’s kneel from over his shoulder, the hologram towering ahead', () => {
    const pose = cameraPoseFor(live(), 'vader');
    expect(pose.mode).toBe('third-person-kneel');
    expect(pose.fov).toBe(42);
    const { stand } = PALPATINE_PAD;
    const toPad = Math.hypot(PALPATINE_PAD.at[0] - stand.x, PALPATINE_PAD.at[2] - stand.z);
    const back = Math.hypot(PALPATINE_PAD.at[0] - pose.position[0], PALPATINE_PAD.at[2] - pose.position[2]);
    expect(back).toBeGreaterThan(toPad + 1);
    expect(pose.target[1]).toBeGreaterThan(pose.position[1]);
    expect(pose.target[1]).toBeLessThan(HOLO.base + HOLO.height);
  });
  it('kneels through his own eyes on C, and stands Piett to attention', () => {
    const first = cameraPoseFor(toggleView(live()), 'vader');
    expect(first.mode).toBe('first-person-kneel');
    expect(first.position[1]).toBeLessThan(1.3);
    expect(toggleView(toggleView(live())).view).toBe('third');
    const piett = cameraPoseFor(live({ ...battle, who: 'piett' }), 'piett');
    expect(piett).toMatchObject({ mode: 'attention', fov: 50 });
    expect(piett.position[1]).toBeCloseTo(1.62, 2);
  });
  it('starts from where Vader stood, so the cut is a move and not a jump', () => {
    const pose = cameraPoseFor(createTransmission(), 'vader');
    expect(pose.position).toEqual([PALPATINE_PAD.stand.x, 1.89, PALPATINE_PAD.stand.z]);
    expect(weightsOf(createTransmission()).kneelProgress).toBe(0);
  });
});

describe('the living cast remembers each call', () => {
  const memory = () => {
    const kept = new Map();
    return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  };
  it('counts calls on the Emperor’s record, and keeps them across a save', () => {
    const storage = memory();
    const ledger = createLedger({ storage, universe: 'tilakverse', now: () => 1000 });
    expect(readCallCount(ledger)).toBe(0);
    recordCall(ledger, live());
    recordCall(ledger, live({ ...battle, who: 'piett' }));
    expect(readCallCount(ledger)).toBe(2);
    ledger.flush();
    expect(readCallCount(createLedger({ storage, universe: 'tilakverse', now: () => 2000 }))).toBe(2);
  });
  it('survives having no ledger', () => {
    expect(recordCall(null, live())).toBeNull();
    expect(readCallCount(undefined)).toBe(0);
  });
});

describe('the flicker, the scan lines and less motion', () => {
  it('flickers slower than three flashes a second, by no more than a tenth and a bit of the light', () => {
    expect(FLICKER.hz).toBeLessThanOrEqual(2);
    expect(FLICKER.depth).toBeLessThanOrEqual(0.12);
    expect(SCAN.hz).toBeLessThan(3);
    let lo = 1;
    let hi = 0;
    const peaks = [];
    const dt = 1 / 240;
    for (let t = dt; t < 60; t += dt) {
      const f = flickerOf(t);
      lo = Math.min(lo, f);
      hi = Math.max(hi, f);
      if (f > flickerOf(t - dt) && f >= flickerOf(t + dt)) peaks.push(t);
    }
    expect(hi - lo).toBeLessThanOrEqual(FLICKER.depth + 1e-9);
    expect(hi).toBeLessThanOrEqual(1);
    // never three bright peaks in any one second
    for (let i = 0; i + 2 < peaks.length; i++) expect(peaks[i + 2] - peaks[i]).toBeGreaterThan(1);
  });
  it('is the one flicker the drawing reads, through a whole call', () => {
    let s = beginTransmission(createTransmission(), battle);
    for (let i = 0; i < 300; i++) {
      s = stepTransmission(s, 1 / 30);
      expect(s.weights.flicker).toBeGreaterThanOrEqual(1 - FLICKER.depth - 1e-9);
      expect(s.weights.flicker).toBeLessThanOrEqual(1);
    }
    expect(weightsOf(createTransmission()).flicker).toBe(1);
  });
  it('holds the beam, the figure and the lamp steady for a visitor who asks for less motion', () => {
    let s = beginTransmission(createTransmission({ still: true }), battle);
    expect(s.still).toBe(true);
    expect(beginTransmission(createTransmission(), { ...battle, still: true }).still).toBe(true);
    for (let i = 0; i < 600; i++) {
      s = stepTransmission(s, 1 / 30);
      expect(s.weights).toMatchObject({ flicker: 1, jitter: 0, scanRate: 0 });
    }
    expect(s.phase).toBe('active');
    s = run(endTransmission(s), CLOSE + 0.1);
    expect(s.still).toBe(true);
  });
});

describe('the bridge’s lamps under a call', () => {
  it('multiplies whatever the lamps stand at, so red alert keeps its pulse', () => {
    expect(dimLamps(lampOf('none'), DIM)).toEqual({ white: DIM, red: 0 });
    const a = dimLamps(lampOf('red', 0), DIM);
    const b = dimLamps(lampOf('red', 0.5), DIM);
    expect(a.red).toBeCloseTo(lampOf('red', 0).red * DIM, 10);
    expect(a.red).not.toBeCloseTo(b.red, 3);
    expect(dimLamps(lampOf('red', 0.25), 1)).toEqual(lampOf('red', 0.25));
  });
});
